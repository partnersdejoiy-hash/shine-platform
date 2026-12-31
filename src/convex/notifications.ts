import { getAuthUserId } from "@convex-dev/auth/server";
import { mutation, query } from "./_generated/server";
import { v } from "convex/values";

export const list = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (userId === null) return [];
    const rows = await ctx.db
      .query("notifications")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .order("desc")
      .take(60);
    const items = [];
    for (const n of rows) {
      let conversation = null;
      if (n.conversationId) conversation = await ctx.db.get(n.conversationId);
      const a = n.actorId ? await ctx.db.get(n.actorId) : null;
      const actor = a ? { _id: a._id, name: a.name, email: a.email, image: a.image, avatarUrl: (a as any).avatarUrl } : null;
      items.push({ ...n, conversation, actor });
    }
    return items;
  },
});

export const unreadCount = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (userId === null) return 0;
    return await ctx.db
      .query("notifications")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .filter((q) => q.eq(q.field("read"), false))
      .collect()
      .then((rows) => rows.length);
  },
});

export const markRead = mutation({
  args: { notificationId: v.id("notifications") },
  handler: async (ctx, { notificationId }) => {
    const userId = await getAuthUserId(ctx);
    if (userId === null) return;
    const n = await ctx.db.get(notificationId);
    if (!n || n.userId !== userId) return;
    await ctx.db.patch(notificationId, { read: true });
  },
});

export const markAllRead = mutation({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (userId === null) return;
    const unread = await ctx.db
      .query("notifications")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .filter((q) => q.eq(q.field("read"), false))
      .take(100);
    for (const n of unread) await ctx.db.patch(n._id, { read: true });
  },
});
