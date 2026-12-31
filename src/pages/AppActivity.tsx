import { api } from "@/convex/_generated/api";
import { ChatView } from "@/components/chat/ChatView";
import { UserAvatar } from "@/components/UserAvatar";
import { Button } from "@/components/ui/button";
import { plainText, timeAgo } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useMutation, useQuery } from "convex/react";
import { AtSign, Bell, CalendarClock, CheckCheck, Hash, ListTodo, Loader2, MessageSquare, Phone, Ticket, Users } from "lucide-react";
import { useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router";

type Filter = "all" | "unread" | "mention" | "chat" | "calls";
const FILTERS: { id: Filter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "unread", label: "Unread" },
  { id: "mention", label: "@Mentions" },
  { id: "chat", label: "Chats & channels" },
  { id: "calls", label: "Calls & meetings" },
];

/** The small sign on the picture that says what kind of thing happened. */
function kindIcon(kind: string, channel: boolean) {
  if (kind === "mention") return AtSign;
  if (kind === "call") return Phone;
  if (kind.startsWith("meeting")) return CalendarClock;
  if (kind === "task") return ListTodo;
  if (kind === "ticket") return Ticket;
  if (kind === "org_invite") return Users;
  return channel ? Hash : MessageSquare;
}

const isCall = (k: string) => k === "call" || k.startsWith("meeting");

/** Activity, as in Microsoft Teams: everything that happened to you, newest first; open one to see it beside the list. */
export function AppActivity() {
  const { id } = useParams();
  const navigate = useNavigate();
  const items = useQuery(api.notifications.list);
  const markRead = useMutation(api.notifications.markRead);
  const markAllRead = useMutation(api.notifications.markAllRead);
  const [filter, setFilter] = useState<Filter>("all");

  const shown = useMemo(() => {
    const all = items ?? [];
    if (filter === "unread") return all.filter((n) => !n.read);
    if (filter === "mention") return all.filter((n) => n.kind === "mention");
    if (filter === "chat") return all.filter((n) => !!n.conversationId && !isCall(n.kind));
    if (filter === "calls") return all.filter((n) => isCall(n.kind));
    return all;
  }, [items, filter]);
  const unread = (items ?? []).filter((n) => !n.read).length;

  const open = (n: NonNullable<typeof items>[number]) => {
    if (!n.read) markRead({ notificationId: n._id }).catch(() => {});
    // chats and channels open beside the list; calls, meetings, tasks and tickets go to their own page
    if (n.conversationId && !isCall(n.kind)) navigate(`/app/activity/${n.conversationId}`);
    else if (n.link) navigate(n.link);
  };

  return (
    <div className="flex h-full min-w-0">
      <section
        aria-label="Activity"
        className={cn("w-full shrink-0 flex-col border-r border-border/70 bg-card lg:w-[360px]", id ? "hidden lg:flex" : "flex")}
      >
        <div className="flex items-center justify-between gap-2 px-4 pb-2 pt-4">
          <h2 className="text-xl font-extrabold tracking-[-0.03em]">Feed</h2>
          <Button variant="ghost" size="sm" disabled={!unread} onClick={() => markAllRead().catch(() => {})} className="text-xs">
            <CheckCheck className="size-4" /> Mark all read
          </Button>
        </div>
        <div className="flex gap-1.5 overflow-x-auto px-4 pb-3 no-scrollbar" role="tablist" aria-label="Show">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              role="tab"
              aria-selected={filter === f.id}
              onClick={() => setFilter(f.id)}
              className={cn(
                "shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors",
                filter === f.id ? "bg-foreground text-background" : "bg-accent text-muted-foreground hover:text-foreground",
              )}
            >
              {f.label}
              {f.id === "unread" && unread > 0 && <span className="ml-1 opacity-70">{unread}</span>}
            </button>
          ))}
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto pb-24 md:pb-4">
          {items === undefined ? (
            <div className="grid place-items-center py-16"><Loader2 className="size-5 animate-spin text-muted-foreground" /></div>
          ) : shown.length === 0 ? (
            <div className="flex flex-col items-center gap-3 px-8 py-16 text-center">
              <span className="grid size-14 place-items-center rounded-2xl border-2 border-[var(--sticker-border)] bg-primary text-primary-foreground shadow-[3px_3px_0_var(--sticker-shadow)]">
                <Bell className="size-6" />
              </span>
              <p className="text-sm font-semibold">{filter === "all" ? "Nothing yet" : "Nothing here"}</p>
              <p className="max-w-[240px] text-xs text-muted-foreground">
                Mentions, replies, new messages in your channels, calls and invites show up here.
              </p>
            </div>
          ) : (
            <ul>
              {shown.map((n) => {
                const Icon = kindIcon(n.kind, n.conversation?.kind === "channel");
                const selected = !!id && n.conversationId === id;
                return (
                  <li key={n._id}>
                    <button
                      onClick={() => open(n)}
                      className={cn(
                        "relative flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-accent/60",
                        selected && "bg-accent",
                      )}
                    >
                      {!n.read && <span className="absolute left-1.5 top-1/2 size-2 -translate-y-1/2 rounded-full bg-primary" aria-label="Unread" />}
                      <span className="relative">
                        <UserAvatar user={(n.actor ?? { name: n.title }) as never} size="md" />
                        <span className="absolute -bottom-1 -right-1 grid size-5 place-items-center rounded-full border-2 border-card bg-foreground text-background">
                          <Icon className="size-3" />
                        </span>
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-baseline justify-between gap-2">
                          <span className={cn("truncate text-sm", n.read ? "font-medium" : "font-bold")}>
                            {n.kind === "mention" && n.actor ? `${n.actor.name ?? "Someone"} mentioned you` : n.title}
                          </span>
                          <span className="shrink-0 text-[11px] tabular-nums text-muted-foreground">{timeAgo(n.createdAt)}</span>
                        </span>
                        {n.kind === "mention" && n.conversation && (
                          <span className="block truncate text-xs text-muted-foreground">in {n.conversation.kind === "channel" ? n.conversation.name : n.title}</span>
                        )}
                        {n.body && <span className="mt-0.5 line-clamp-2 text-[13px] text-muted-foreground">{plainText(n.body)}</span>}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </section>

      <div className="min-w-0 flex-1">
        {id ? (
          <ChatView conversationId={id} onBack={() => navigate("/app/activity")} />
        ) : (
          <div className="hidden h-full flex-col items-center justify-center gap-3 px-6 text-center lg:flex">
            <span className="grid size-16 place-items-center rounded-2xl border-2 border-[var(--sticker-border)] bg-primary text-primary-foreground shadow-[4px_4px_0_var(--sticker-shadow)]">
              <Bell className="size-7" />
            </span>
            <h2 className="text-2xl font-extrabold tracking-[-0.04em]">Your activity</h2>
            <p className="max-w-xs text-sm text-muted-foreground">Pick something from the feed to see it here and reply.</p>
          </div>
        )}
      </div>
    </div>
  );
}
