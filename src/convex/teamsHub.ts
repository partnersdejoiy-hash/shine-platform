// Teams and their channels, the way Microsoft Teams shows them: a team has members and channels,
// every team starts with a General channel, and a team's standard channels are open to all its members.
import { mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import { v, ConvexError } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { getCurrentUser, inOrg, isSuperAdmin, logAudit } from "./users";

type Me = Doc<"users">;

async function teamRole(ctx: QueryCtx, teamId: Id<"teams">, userId: Id<"users">) {
  const row = await ctx.db
    .query("teamMembers")
    .withIndex("by_team", (q) => q.eq("teamId", teamId))
    .filter((q) => q.eq(q.field("userId"), userId))
    .unique();
  return row?.role ?? null;
}

async function teamChannels(ctx: QueryCtx, team: Doc<"teams">) {
  return ctx.db
    .query("conversations")
    .withIndex("by_org", (q) => q.eq("orgId", team.orgId))
    .filter((q) => q.and(q.eq(q.field("teamId"), team._id), q.eq(q.field("kind"), "channel")))
    .collect();
}

/** Adds someone to a channel if they are not in it yet. */
async function joinConv(ctx: MutationCtx, conversationId: Id<"conversations">, userId: Id<"users">, role: "owner" | "member" = "member") {
  const has = await ctx.db
    .query("conversationMembers")
    .withIndex("by_user_conv", (q) => q.eq("userId", userId).eq("conversationId", conversationId))
    .unique();
  if (!has) await ctx.db.insert("conversationMembers", { conversationId, userId, role, joinedAt: Date.now(), lastReadAt: Date.now() });
}

async function newChannel(ctx: MutationCtx, me: Me, team: Doc<"teams">, name: string, description: string | undefined, isPrivate: boolean) {
  const now = Date.now();
  const id = await ctx.db.insert("conversations", {
    kind: "channel",
    channelKind: "channel",
    name,
    description,
    orgId: team.orgId,
    teamId: team._id,
    createdBy: me._id,
    isPrivate,
    createdAt: now,
    lastMessageAt: now,
  });
  await joinConv(ctx, id, me._id, "owner");
  // standard channels: every team member is in them (private ones only the creator, who adds people)
  if (!isPrivate) {
    const members = await ctx.db.query("teamMembers").withIndex("by_team", (q) => q.eq("teamId", team._id)).collect();
    for (const m of members) if (m.userId !== me._id) await joinConv(ctx, id, m.userId);
  }
  await ctx.db.insert("messages", {
    conversationId: id,
    senderId: me._id,
    kind: "system",
    body: `${me.name ?? "Someone"} created the channel ${name}`,
    createdAt: now,
  });
  return id;
}

const cleanName = (s: string, what: string) => {
  const n = s.replace(/\s+/g, " ").trim();
  if (n.length < 2 || n.length > 60) throw new ConvexError(`${what} names are 2 to 60 characters.`);
  return n;
};

/** My teams with the channels I can open, each with whether it has unread messages. */
export const mine = query({
  args: {},
  handler: async (ctx) => {
    const me = await getCurrentUser(ctx);
    if (!me) return [];
    const rows = await ctx.db.query("teamMembers").withIndex("by_user", (q) => q.eq("userId", me._id)).collect();
    const out = [];
    for (const r of rows) {
      const team = await ctx.db.get(r.teamId);
      if (!team) continue;
      const memberCount = (await ctx.db.query("teamMembers").withIndex("by_team", (q) => q.eq("teamId", team._id)).collect()).length;
      const channels = [];
      for (const c of await teamChannels(ctx, team)) {
        const mem = await ctx.db
          .query("conversationMembers")
          .withIndex("by_user_conv", (q) => q.eq("userId", me._id).eq("conversationId", c._id))
          .unique();
        if (c.isPrivate && !mem) continue;
        const newest = await ctx.db
          .query("messages")
          .withIndex("by_conversation", (q) => q.eq("conversationId", c._id))
          .order("desc")
          .first();
        channels.push({
          _id: c._id,
          name: c.name,
          description: c.description,
          isPrivate: !!c.isPrivate,
          joined: !!mem,
          createdAt: c.createdAt,
          unread: !!(mem && newest && newest.senderId !== me._id && newest.kind !== "system" && newest.createdAt > (mem.lastReadAt ?? 0)),
        });
      }
      // General first, then the order they were made in
      channels.sort((a, b) => (a.name === "General" ? -1 : b.name === "General" ? 1 : a.createdAt - b.createdAt));
      out.push({ team, role: r.role, memberCount, channels });
    }
    return out.sort((a, b) => a.team.name.localeCompare(b.team.name));
  },
});

/** A team's members, for the team's Members tab. Only for people on the team. */
export const members = query({
  args: { teamId: v.id("teams") },
  handler: async (ctx, { teamId }) => {
    const me = await getCurrentUser(ctx);
    if (!me) return null;
    const team = await ctx.db.get(teamId);
    if (!team || (!(await teamRole(ctx, teamId, me._id)) && !isSuperAdmin(me))) return null;
    const rows = await ctx.db.query("teamMembers").withIndex("by_team", (q) => q.eq("teamId", teamId)).collect();
    const people = [];
    for (const r of rows) {
      const u = await ctx.db.get(r.userId);
      if (u) people.push({ _id: u._id, name: u.name, email: u.email, image: u.image, avatarUrl: (u as any).avatarUrl, designation: (u as any).designation, role: r.role });
    }
    return people.sort((a, b) => (a.role === b.role ? (a.name ?? "").localeCompare(b.name ?? "") : a.role === "lead" ? -1 : 1));
  },
});

/** Makes a team in one of my organizations, with its General channel. I lead it. */
export const create = mutation({
  args: { name: v.string(), description: v.optional(v.string()), orgId: v.optional(v.id("organizations")) },
  handler: async (ctx, args) => {
    const me = await getCurrentUser(ctx);
    if (!me) throw new ConvexError("Sign in again to make a team.");
    const name = cleanName(args.name, "Team");
    let orgId = args.orgId;
    if (!orgId) {
      const first = await ctx.db.query("organizationMembers").withIndex("by_user", (q) => q.eq("userId", me._id)).first();
      orgId = (me as any).orgId ?? first?.orgId;
    }
    if (!orgId || !(await inOrg(ctx, me, orgId))) throw new ConvexError("You need to be in a company on Shine to make a team.");
    const taken = await ctx.db.query("teams").withIndex("by_org", (q) => q.eq("orgId", orgId!)).collect();
    if (taken.some((t) => t.name.toLowerCase() === name.toLowerCase())) throw new ConvexError(`Your company already has a team called ${name}.`);
    const now = Date.now();
    const teamId = await ctx.db.insert("teams", { orgId, name, description: args.description?.trim() || undefined, createdBy: me._id, createdAt: now });
    await ctx.db.insert("teamMembers", { teamId, userId: me._id, role: "lead", joinedAt: now });
    const team = (await ctx.db.get(teamId))!;
    const general = await newChannel(ctx, me, team, "General", "Everyone on the team", false);
    await logAudit(ctx, me._id, "team.created", "teams", String(teamId), name, String(orgId));
    return { teamId, channelId: general };
  },
});

/** Adds people from the team's company. Team leads (and Shine's super admin) only. */
export const addMembers = mutation({
  args: { teamId: v.id("teams"), userIds: v.array(v.id("users")) },
  handler: async (ctx, { teamId, userIds }) => {
    const me = await getCurrentUser(ctx);
    if (!me) throw new ConvexError("Sign in again.");
    const team = await ctx.db.get(teamId);
    if (!team) throw new ConvexError("This team no longer exists.");
    if ((await teamRole(ctx, teamId, me._id)) !== "lead" && !isSuperAdmin(me)) throw new ConvexError("Only the team's leads can add people.");
    const channels = (await teamChannels(ctx, team)).filter((c) => !c.isPrivate);
    const domain = (e?: string | null) => (e ?? "").toLowerCase().split("@")[1] ?? "";
    const iAmIn = await inOrg(ctx, me, team.orgId);
    let added = 0;
    for (const userId of userIds.slice(0, 200)) {
      const u = await ctx.db.get(userId);
      if (!u || u.isActive === false || u.isAnonymous) continue;
      // people from the team's own company: on its member list, or on the same mail domain as a lead who is
      const sameCompany = (await inOrg(ctx, u, team.orgId)) || (iAmIn && !!domain(u.email) && domain(u.email) === domain(me.email));
      if (!sameCompany) continue;
      if (await teamRole(ctx, teamId, userId)) continue;
      await ctx.db.insert("teamMembers", { teamId, userId, role: "member", joinedAt: Date.now() });
      for (const c of channels) await joinConv(ctx, c._id, userId);
      added++;
    }
    return added;
  },
});

/** Makes someone a lead or a member again. Leads only; a team always keeps one lead. */
export const setRole = mutation({
  args: { teamId: v.id("teams"), userId: v.id("users"), role: v.union(v.literal("lead"), v.literal("member")) },
  handler: async (ctx, { teamId, userId, role }) => {
    const me = await getCurrentUser(ctx);
    if (!me) throw new ConvexError("Sign in again.");
    if ((await teamRole(ctx, teamId, me._id)) !== "lead" && !isSuperAdmin(me)) throw new ConvexError("Only the team's leads can change roles.");
    const rows = await ctx.db.query("teamMembers").withIndex("by_team", (q) => q.eq("teamId", teamId)).collect();
    const row = rows.find((r) => r.userId === userId);
    if (!row) throw new ConvexError("They are not on this team.");
    if (role === "member" && row.role === "lead" && rows.filter((r) => r.role === "lead").length === 1) throw new ConvexError("A team needs at least one lead.");
    await ctx.db.patch(row._id, { role });
  },
});

/** Takes someone off the team (a lead), or leaves it yourself. They leave its channels too. */
export const removeMember = mutation({
  args: { teamId: v.id("teams"), userId: v.id("users") },
  handler: async (ctx, { teamId, userId }) => {
    const me = await getCurrentUser(ctx);
    if (!me) throw new ConvexError("Sign in again.");
    const team = await ctx.db.get(teamId);
    if (!team) return;
    if (userId !== me._id && (await teamRole(ctx, teamId, me._id)) !== "lead" && !isSuperAdmin(me)) throw new ConvexError("Only the team's leads can remove people.");
    const rows = await ctx.db.query("teamMembers").withIndex("by_team", (q) => q.eq("teamId", teamId)).collect();
    const row = rows.find((r) => r.userId === userId);
    if (!row) return;
    if (row.role === "lead" && rows.filter((r) => r.role === "lead").length === 1 && rows.length > 1) throw new ConvexError("Make someone else a lead first.");
    await ctx.db.delete(row._id);
    for (const c of await teamChannels(ctx, team)) {
      const m = await ctx.db.query("conversationMembers").withIndex("by_user_conv", (q) => q.eq("userId", userId).eq("conversationId", c._id)).unique();
      if (m) await ctx.db.delete(m._id);
    }
  },
});

/** A new channel in a team. Any team member can make one, as in Teams. */
export const addChannel = mutation({
  args: { teamId: v.id("teams"), name: v.string(), description: v.optional(v.string()), isPrivate: v.optional(v.boolean()) },
  handler: async (ctx, args) => {
    const me = await getCurrentUser(ctx);
    if (!me) throw new ConvexError("Sign in again.");
    const team = await ctx.db.get(args.teamId);
    if (!team) throw new ConvexError("This team no longer exists.");
    if (!(await teamRole(ctx, team._id, me._id)) && !isSuperAdmin(me)) throw new ConvexError("Join the team first.");
    const name = cleanName(args.name, "Channel");
    if ((await teamChannels(ctx, team)).some((c) => c.name.toLowerCase() === name.toLowerCase())) throw new ConvexError(`The team already has a channel called ${name}.`);
    const id = await newChannel(ctx, me, team, name, args.description?.trim() || undefined, !!args.isPrivate);
    await logAudit(ctx, me._id, "channel.created", "conversations", String(id), name, String(team.orgId));
    return id;
  },
});

/** Opens a team's standard channel you left or were added to the team before it existed. */
export const joinChannel = mutation({
  args: { conversationId: v.id("conversations") },
  handler: async (ctx, { conversationId }) => {
    const me = await getCurrentUser(ctx);
    if (!me) throw new ConvexError("Sign in again.");
    const c = await ctx.db.get(conversationId);
    if (!c?.teamId || c.kind !== "channel" || c.isPrivate) throw new ConvexError("This channel can't be joined.");
    if (!(await teamRole(ctx, c.teamId, me._id))) throw new ConvexError("Join the team first.");
    await joinConv(ctx, conversationId, me._id);
  },
});
