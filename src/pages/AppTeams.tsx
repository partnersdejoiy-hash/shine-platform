import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { ChatView } from "@/components/chat/ChatView";
import { UserAvatar } from "@/components/UserAvatar";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/hooks/use-auth";
import { avatarGradient } from "@/lib/format";
import { errorMessage } from "@/lib/errors";
import { cn } from "@/lib/utils";
import { useMutation, useQuery } from "convex/react";
import { ChevronDown, Hash, Loader2, Lock, LogOut, MoreHorizontal, Plus, Search, Settings2, UserPlus, UsersRound } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router";
import { toast } from "sonner";

type TeamRow = NonNullable<ReturnType<typeof useQuery<typeof api.teamsHub.mine>>>[number];

/** A team's square tile with its first letters, coloured from its name. */
function TeamTile({ name, size = 36 }: { name: string; size?: number }) {
  const letters = name.split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();
  return (
    <span
      className="grid shrink-0 place-items-center rounded-xl border-[1.5px] border-[var(--sticker-border)] font-extrabold text-[#121212]"
      style={{ width: size, height: size, fontSize: size * 0.36, backgroundImage: avatarGradient(name) }}
      aria-hidden
    >
      {letters}
    </span>
  );
}

/** Teams, as in Microsoft Teams: your teams with their channels on the left, the open channel's posts on the right. */
export function AppTeams() {
  const { id } = useParams();
  const navigate = useNavigate();
  const teams = useQuery(api.teamsHub.mine);
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [q, setQ] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [channelFor, setChannelFor] = useState<TeamRow | null>(null);
  const [manage, setManage] = useState<TeamRow | null>(null);
  const joinChannel = useMutation(api.teamsHub.joinChannel);
  const removeMember = useMutation(api.teamsHub.removeMember);
  const { user } = useAuth();

  const filtered = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (!t) return teams ?? [];
    return (teams ?? [])
      .map((row) => ({ ...row, channels: row.team.name.toLowerCase().includes(t) ? row.channels : row.channels.filter((c) => c.name.toLowerCase().includes(t)) }))
      .filter((row) => row.team.name.toLowerCase().includes(t) || row.channels.length > 0);
  }, [teams, q]);

  // a channel of a team you're on but not in yet (made before you joined): join it on open
  const openChannel = async (row: TeamRow, c: TeamRow["channels"][number]) => {
    if (!c.joined) {
      try { await joinChannel({ conversationId: c._id }); } catch (e) { return toast(errorMessage(e)); }
    }
    navigate(`/app/teams/${c._id}`);
  };

  const current = useMemo(() => {
    for (const row of teams ?? []) for (const c of row.channels) if (c._id === id) return { row, c };
    return null;
  }, [teams, id]);

  const leave = async (row: TeamRow) => {
    if (!user) return;
    try {
      await removeMember({ teamId: row.team._id, userId: user._id as Id<"users"> });
      toast(`You left ${row.team.name}`);
      if (current?.row.team._id === row.team._id) navigate("/app/teams");
    } catch (e) {
      toast(errorMessage(e));
    }
  };

  return (
    <div className="flex h-full min-w-0">
      <section aria-label="Your teams" className={cn("w-full shrink-0 flex-col border-r border-border/70 bg-card lg:w-[300px]", id ? "hidden lg:flex" : "flex")}>
        <div className="flex items-center justify-between gap-2 px-4 pb-2 pt-4">
          <h2 className="text-xl font-extrabold tracking-[-0.03em]">Teams</h2>
          <Button size="sm" variant="outline" onClick={() => setCreateOpen(true)} className="h-8 rounded-full text-xs">
            <Plus className="size-4" /> New team
          </Button>
        </div>
        <div className="px-4 pb-3">
          <label className="flex h-9 items-center gap-2 rounded-full bg-accent px-3 text-sm text-muted-foreground focus-within:ring-2 focus-within:ring-ring">
            <Search className="size-4 shrink-0" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a team or channel" className="min-w-0 flex-1 bg-transparent text-foreground outline-none placeholder:text-muted-foreground" />
          </label>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-24 md:pb-4">
          {teams === undefined ? (
            <div className="grid place-items-center py-16"><Loader2 className="size-5 animate-spin text-muted-foreground" /></div>
          ) : (teams ?? []).length === 0 ? (
            <div className="flex flex-col items-center gap-3 px-6 py-14 text-center">
              <span className="grid size-14 place-items-center rounded-2xl border-2 border-[var(--sticker-border)] bg-primary text-primary-foreground shadow-[3px_3px_0_var(--sticker-shadow)]">
                <UsersRound className="size-6" />
              </span>
              <p className="text-sm font-semibold">No teams yet</p>
              <p className="max-w-[230px] text-xs text-muted-foreground">Make a team for a department or project. It comes with a General channel; add more channels for each topic.</p>
              <Button size="sm" onClick={() => setCreateOpen(true)}><Plus className="size-4" /> Make a team</Button>
            </div>
          ) : filtered.length === 0 ? (
            <p className="px-4 py-10 text-center text-sm text-muted-foreground">No team or channel called "{q}".</p>
          ) : (
            filtered.map((row) => {
              const isCollapsed = collapsed[row.team._id] && !q;
              return (
                <div key={row.team._id} className="mb-1">
                  <div className="group flex items-center gap-1 rounded-xl pr-1 hover:bg-accent/60">
                    <button
                      onClick={() => setCollapsed((s) => ({ ...s, [row.team._id]: !s[row.team._id] }))}
                      aria-expanded={!isCollapsed}
                      className="flex min-w-0 flex-1 items-center gap-2.5 px-2 py-2 text-left"
                    >
                      <ChevronDown className={cn("size-4 shrink-0 text-muted-foreground transition-transform", isCollapsed && "-rotate-90")} />
                      <TeamTile name={row.team.name} size={30} />
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-bold">{row.team.name}</span>
                        <span className="block text-[11px] text-muted-foreground">{row.memberCount} {row.memberCount === 1 ? "member" : "members"}</span>
                      </span>
                    </button>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <button aria-label={`${row.team.name} options`} className="grid size-8 place-items-center rounded-lg text-muted-foreground opacity-100 hover:bg-background hover:text-foreground lg:opacity-0 lg:group-hover:opacity-100 lg:focus:opacity-100 data-[state=open]:opacity-100">
                          <MoreHorizontal className="size-4" />
                        </button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-52">
                        <DropdownMenuItem className="cursor-pointer gap-2" onClick={() => setChannelFor(row)}><Hash className="size-4" /> Add channel</DropdownMenuItem>
                        <DropdownMenuItem className="cursor-pointer gap-2" onClick={() => setManage(row)}>
                          {row.role === "lead" ? <Settings2 className="size-4" /> : <UsersRound className="size-4" />} {row.role === "lead" ? "Manage team" : "Members"}
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem className="cursor-pointer gap-2 text-destructive focus:text-destructive" onClick={() => leave(row)}><LogOut className="size-4" /> Leave team</DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                  {!isCollapsed && (
                    <ul className="ml-[34px] mt-0.5 space-y-0.5 border-l border-border/70 pl-2">
                      {row.channels.map((c) => (
                        <li key={c._id}>
                          <button
                            onClick={() => openChannel(row, c)}
                            aria-current={c._id === id ? "page" : undefined}
                            className={cn(
                              "flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm transition-colors",
                              c._id === id ? "bg-primary/15 font-bold text-foreground" : "hover:bg-accent/60",
                              c.unread ? "font-bold text-foreground" : c._id !== id && "text-muted-foreground",
                            )}
                          >
                            {c.isPrivate ? <Lock className="size-3.5 shrink-0" /> : <Hash className="size-3.5 shrink-0" />}
                            <span className="truncate">{c.name}</span>
                            {c.unread && <span className="ml-auto size-2 shrink-0 rounded-full bg-primary" aria-label="New messages" />}
                          </button>
                        </li>
                      ))}
                      <li>
                        <button onClick={() => setChannelFor(row)} className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs text-muted-foreground hover:bg-accent/60 hover:text-foreground">
                          <Plus className="size-3.5" /> Add channel
                        </button>
                      </li>
                    </ul>
                  )}
                </div>
              );
            })
          )}
        </div>
      </section>

      <div className="flex min-w-0 flex-1 flex-col">
        {id ? (
          <>
            {current && (
              <div className="hidden items-center gap-2 border-b border-border/70 bg-card px-4 py-1.5 text-xs text-muted-foreground lg:flex">
                <TeamTile name={current.row.team.name} size={18} />
                <span className="font-semibold text-foreground">{current.row.team.name}</span>
                <span aria-hidden>›</span>
                <span>{current.c.name}</span>
                <button onClick={() => setManage(current.row)} className="ml-auto flex items-center gap-1 rounded-full px-2 py-0.5 hover:bg-accent hover:text-foreground">
                  <UsersRound className="size-3.5" /> {current.row.memberCount}
                </button>
              </div>
            )}
            <div className="min-h-0 flex-1">
              <ChatView conversationId={id} onBack={() => navigate("/app/teams")} />
            </div>
          </>
        ) : (
          <div className="hidden h-full flex-col items-center justify-center gap-3 px-6 text-center lg:flex">
            <span className="grid size-16 place-items-center rounded-2xl border-2 border-[var(--sticker-border)] bg-primary text-primary-foreground shadow-[4px_4px_0_var(--sticker-shadow)]">
              <UsersRound className="size-7" />
            </span>
            <h2 className="text-2xl font-extrabold tracking-[-0.04em]">Pick a channel</h2>
            <p className="max-w-xs text-sm text-muted-foreground">Post to the whole team, and reply in threads so each topic stays together.</p>
          </div>
        )}
      </div>

      <CreateTeamDialog open={createOpen} onOpenChange={setCreateOpen} onCreated={(channelId) => navigate(`/app/teams/${channelId}`)} />
      <AddChannelDialog row={channelFor} onClose={() => setChannelFor(null)} onCreated={(cid) => navigate(`/app/teams/${cid}`)} />
      <ManageTeamDialog row={manage} onClose={() => setManage(null)} />
    </div>
  );
}

function CreateTeamDialog({ open, onOpenChange, onCreated }: { open: boolean; onOpenChange: (o: boolean) => void; onCreated: (channelId: string) => void }) {
  const create = useMutation(api.teamsHub.create);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (open) { setName(""); setDescription(""); } }, [open]);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const r = await create({ name, description: description || undefined });
      onOpenChange(false);
      toast(`${name.trim()} is ready. Add people from Manage team.`);
      onCreated(r.channelId);
    } catch (err) {
      toast(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={submit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>Make a team</DialogTitle>
            <DialogDescription>For a department, a project or a client. You lead it and can add people from your company.</DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="team-name">Team name</Label>
            <Input id="team-name" autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Customer Care" maxLength={60} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="team-desc">What it's for <span className="font-normal text-muted-foreground">(optional)</span></Label>
            <Textarea id="team-desc" value={description} onChange={(e) => setDescription(e.target.value)} rows={2} maxLength={300} />
          </div>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" disabled={busy || name.trim().length < 2}>{busy && <Loader2 className="size-4 animate-spin" />} Make team</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function AddChannelDialog({ row, onClose, onCreated }: { row: TeamRow | null; onClose: () => void; onCreated: (id: string) => void }) {
  const add = useMutation(api.teamsHub.addChannel);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [isPrivate, setPrivate] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (row) { setName(""); setDescription(""); setPrivate(false); } }, [row]);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!row) return;
    setBusy(true);
    try {
      const id = await add({ teamId: row.team._id, name, description: description || undefined, isPrivate });
      onClose();
      onCreated(id);
    } catch (err) {
      toast(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog open={!!row} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={submit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>Add a channel to {row?.team.name}</DialogTitle>
            <DialogDescription>One channel per topic keeps posts easy to find.</DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="ch-name">Channel name</Label>
            <Input id="ch-name" autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Escalations" maxLength={60} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ch-desc">Description <span className="font-normal text-muted-foreground">(optional)</span></Label>
            <Input id="ch-desc" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={200} />
          </div>
          <label className="flex items-start justify-between gap-4 rounded-xl border border-border p-3">
            <span>
              <span className="flex items-center gap-1.5 text-sm font-semibold"><Lock className="size-3.5" /> Private</span>
              <span className="block text-xs text-muted-foreground">Only people you add see it. Otherwise everyone on the team is in it.</span>
            </span>
            <Switch checked={isPrivate} onCheckedChange={setPrivate} aria-label="Private channel" />
          </label>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={busy || name.trim().length < 2}>{busy && <Loader2 className="size-4 animate-spin" />} Add channel</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function ManageTeamDialog({ row, onClose }: { row: TeamRow | null; onClose: () => void }) {
  const { user } = useAuth();
  const members = useQuery(api.teamsHub.members, row ? { teamId: row.team._id } : "skip");
  const people = useQuery(api.users.directory, row?.role === "lead" ? {} : "skip");
  const addMembers = useMutation(api.teamsHub.addMembers);
  const setRole = useMutation(api.teamsHub.setRole);
  const removeMember = useMutation(api.teamsHub.removeMember);
  const [find, setFind] = useState("");
  useEffect(() => { if (row) setFind(""); }, [row]);
  const isLead = row?.role === "lead";
  const inTeam = useMemo(() => new Set((members ?? []).map((m) => m._id as string)), [members]);
  const matches = useMemo(() => {
    const t = find.trim().toLowerCase();
    if (!t || !people) return [];
    return people
      .filter((p) => !inTeam.has(p._id) && ((p.name ?? "").toLowerCase().includes(t) || (p.email ?? "").toLowerCase().includes(t)))
      .slice(0, 6);
  }, [people, find, inTeam]);
  const run = async (p: Promise<unknown>, done?: string) => {
    try { await p; if (done) toast(done); } catch (e) { toast(errorMessage(e)); }
  };
  return (
    <Dialog open={!!row} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2.5">{row && <TeamTile name={row.team.name} size={28} />} {row?.team.name}</DialogTitle>
          {row?.team.description && <DialogDescription>{row.team.description}</DialogDescription>}
        </DialogHeader>
        {isLead && (
          <div className="space-y-2">
            <Label htmlFor="add-people" className="flex items-center gap-1.5"><UserPlus className="size-4" /> Add people</Label>
            <Input id="add-people" value={find} onChange={(e) => setFind(e.target.value)} placeholder="Name or email from your company" autoComplete="off" />
            {matches.length > 0 && (
              <ul className="overflow-hidden rounded-xl border border-border">
                {matches.map((p) => (
                  <li key={p._id}>
                    <button
                      onClick={() =>
                        addMembers({ teamId: row!.team._id, userIds: [p._id] })
                          .then((n) => toast(n ? `${p.name ?? p.email} added` : `${p.name ?? p.email} isn't in this team's company, so they can't be added.`))
                          .catch((e) => toast(errorMessage(e)))
                      }
                      className="flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-accent"
                    >
                      <UserAvatar user={p as never} size="sm" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium">{p.name ?? p.email}</span>
                        <span className="block truncate text-xs text-muted-foreground">{p.email}</span>
                      </span>
                      <Plus className="size-4 text-muted-foreground" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {find.trim() && people && matches.length === 0 && <p className="text-xs text-muted-foreground">Nobody else in your company matches "{find}".</p>}
          </div>
        )}
        <div>
          <p className="mb-2 text-xs font-semibold text-muted-foreground">{members ? `${members.length} ${members.length === 1 ? "member" : "members"}` : "Members"}</p>
          {members === undefined ? (
            <Loader2 className="mx-auto my-6 size-5 animate-spin text-muted-foreground" />
          ) : (
            <ul className="space-y-1">
              {(members ?? []).map((m) => (
                <li key={m._id} className="flex items-center gap-3 rounded-xl px-2 py-1.5 hover:bg-accent/50">
                  <UserAvatar user={m as never} size="sm" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{m.name ?? m.email}{m._id === user?._id && <span className="text-muted-foreground"> (you)</span>}</span>
                    <span className="block truncate text-xs text-muted-foreground">{m.designation || m.email}</span>
                  </span>
                  <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-semibold", m.role === "lead" ? "bg-primary/15 text-foreground" : "text-muted-foreground")}>
                    {m.role === "lead" ? "Lead" : "Member"}
                  </span>
                  {isLead && m._id !== user?._id && (
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <button aria-label={`Options for ${m.name ?? m.email}`} className="grid size-7 place-items-center rounded-lg text-muted-foreground hover:bg-background hover:text-foreground">
                          <MoreHorizontal className="size-4" />
                        </button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem className="cursor-pointer" onClick={() => run(setRole({ teamId: row!.team._id, userId: m._id, role: m.role === "lead" ? "member" : "lead" }))}>
                          {m.role === "lead" ? "Make member" : "Make lead"}
                        </DropdownMenuItem>
                        <DropdownMenuItem className="cursor-pointer text-destructive focus:text-destructive" onClick={() => run(removeMember({ teamId: row!.team._id, userId: m._id }), `${m.name ?? m.email} removed`)}>
                          Remove from team
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
