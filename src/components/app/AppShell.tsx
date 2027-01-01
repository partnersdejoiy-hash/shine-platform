import { api } from "@/convex/_generated/api";
import { CallOverlay } from "@/components/app/CallOverlay";
import { CommandPalette } from "@/components/app/CommandPalette";
import { PolicyAckGate } from "@/components/chat/PolicyAckGate";
import { ShineAIDrawer } from "@/components/app/ShineAIDrawer";
import { ShineMark, ShineLogo } from "@/components/ShineLogo";
import { UserAvatar } from "@/components/UserAvatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useAuth } from "@/hooks/use-auth";
import { useSoftQuery } from "@/hooks/use-soft-query";
import { QuietBoundary } from "@/components/QuietBoundary";
import { usePresenceHeartbeat } from "@/hooks/use-presence-heartbeat";
import { StatusSheet } from "@/components/app/StatusSheet";
import { IdCard } from "@/components/IdCard";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { eventForNotificationKind, playEventSound } from "@/lib/sound";
import { cn } from "@/lib/utils";
import { presenceLabel } from "@/lib/presence";
import { isEmbedded, tellMail } from "@/lib/embed";
import { JOI_AVATAR, openJoi } from "@/lib/joi";
import { useAction, useMutation, useQuery } from "convex/react";
import { toast } from "sonner";
import {
  Bell,
  IdCard as IdCardIcon,
  Building2,
  CalendarDays,
  FileStack,
  FolderKanban,
  LayoutDashboard,
  LogOut,
  MessagesSquare,
  MoreHorizontal,
  PenSquare,
  Palette,
  Search,
  Settings,
  ShieldCheck,
  Ticket,
  Users,
  UsersRound,
  Video,
} from "lucide-react";
import { forwardRef, useEffect, useMemo, useRef, useState } from "react";
import { Outlet, useLocation, useNavigate } from "react-router";

type NavItem = { to: string; icon: React.ElementType; label: string; match: (p: string) => boolean; adminOnly?: boolean };

/** The app rail, as in Microsoft Teams: Activity, Chat, Teams, Calendar, Meet, Files, Tasks. */
const NAV: NavItem[] = [
  { to: "/app/activity", icon: Bell, label: "Activity", match: (p) => p.startsWith("/app/activity") },
  { to: "/app/chats", icon: MessagesSquare, label: "Chat", match: (p) => p.startsWith("/app/chats") },
  { to: "/app/teams", icon: UsersRound, label: "Teams", match: (p) => p.startsWith("/app/teams") },
  { to: "/app/calendar", icon: CalendarDays, label: "Calendar", match: (p) => p.startsWith("/app/calendar") },
  { to: "/app/meetings", icon: Video, label: "Meet", match: (p) => p.startsWith("/app/meetings") },
  { to: "/app/files", icon: FileStack, label: "Files", match: (p) => p.startsWith("/app/files") },
  { to: "/app/tasks", icon: FolderKanban, label: "Tasks", match: (p) => p.startsWith("/app/tasks") },
];
/** Everything else, behind "More" (the "..." apps button in Teams). */
const MORE_NAV: NavItem[] = [
  { to: "/app", icon: LayoutDashboard, label: "Home", match: (p) => p === "/app" },
  { to: "/app/contacts", icon: Users, label: "Contacts", match: (p) => p.startsWith("/app/contacts") },
  { to: "/app/organizations", icon: Building2, label: "Organizations", match: (p) => p.startsWith("/app/organizations") },
  { to: "/app/tickets", icon: Ticket, label: "Access", match: (p) => p.startsWith("/app/tickets") },
  { to: "/app/admin", icon: ShieldCheck, label: "Admin", match: (p) => p.startsWith("/app/admin"), adminOnly: true },
  { to: "/app/design", icon: Palette, label: "Design", match: (p) => p.startsWith("/app/design") },
  { to: "/app/settings", icon: Settings, label: "Settings", match: (p) => p.startsWith("/app/settings") },
];
const ALL_NAV = [...NAV, ...MORE_NAV];

/** Phones: four tabs and More, like the Teams app */
const MOBILE_NAV = NAV.slice(0, 4);
const MOBILE_MORE_NAV = [...NAV.slice(4), ...MORE_NAV];

export function AppShell() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const joiToken = useAction(api.joi.widgetToken);
  const joiGrant = useAction(api.joiRead.grant);
  // Joi, DEJOIY's AI buddy, is Shine's assistant (she took over from Shine AI)
  const askJoi = () => {
    setAiOpen(false);
    void openJoi(user ?? undefined, joiToken().catch(() => null), joiGrant().catch(() => null)).then((ok) => {
      if (!ok) toast("Joi can't be reached right now. Try again in a bit.");
    });
  };
  const [mobileMoreOpen, setMobileMoreOpen] = useState(false);
  const [statusOpen, setStatusOpen] = useState(false);
  const [cardOpen, setCardOpen] = useState(false);
  const bootstrapSuperAdmin = useMutation(api.users.bootstrapSuperAdmin);
  const bootstrapDejoiyMembership = useMutation(api.users.bootstrapDejoiyMembership);
  const autoJoinDomains = useMutation(api.orgs.autoJoinByEmailDomain);
  const presenceAll = useSoftQuery(api.users.presenceAll);

  const notifications = useSoftQuery(api.notifications.list);
  const prevNotif = useRef<string | null>(null);

  usePresenceHeartbeat();

  useEffect(() => {
    if (user?._id) {
      bootstrapSuperAdmin().catch(() => {});
      bootstrapDejoiyMembership().catch(() => {});
      autoJoinDomains().catch(() => {});
    }
  }, [user?._id, bootstrapSuperAdmin, bootstrapDejoiyMembership, autoJoinDomains]);

  const askJoiRef = useRef(askJoi);
  askJoiRef.current = askJoi;
  // keyboard: Cmd+K / Cmd+J for search & Joi
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen(true);
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "j") {
        e.preventDefault();
        askJoiRef.current();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // new notification → sound + desktop notification
  useEffect(() => {
    if (!notifications || notifications.length === 0) return;
    const first = notifications[0]?._id ?? null;
    if (prevNotif.current !== null && first !== prevNotif.current) {
      const prefs = user?.notificationPrefs;
      const soundOn = prefs?.sound !== false;
      const desktopOn = prefs?.desktop !== false;
      if (soundOn) {
        playEventSound(
          eventForNotificationKind(notifications[0]?.kind),
          user?.soundPrefs,
          user?.customSoundUrl,
        );
      }
      if (desktopOn && document.hidden && "Notification" in window && Notification.permission === "granted") {
        const n = notifications[0];
        new Notification(n.title, { body: n.body ?? "", tag: n._id });
      }
    }
    prevNotif.current = first;
  }, [notifications, user?.notificationPrefs]);

  const active = ALL_NAV.find((n) => n.match(location.pathname));
  const pageTitle = active?.label ?? "SHINE";

  const myPresence = useMemo(
    () => presenceAll?.find((p) => p.userId === user?._id) ?? null,
    [presenceAll, user?._id],
  );

  const isAdmin =
    user?.role === "super_admin" ||
    user?.role === "dejoiy_admin" ||
    user?.role === "admin" ||
    user?.role === "super_it" ||
    user?.role === "it";

  // a chat open in Chat, Teams or Activity
  const chatMatch = location.pathname.match(/^\/app\/(?:chats|teams|activity)\/(.+)/);
  const conversationId = chatMatch ? chatMatch[1] : null;
  // phones: an open chat takes the whole screen (its own header and composer), like WhatsApp
  const fullChat = Boolean(conversationId);

  const startNewChat = () => {
    if (location.pathname.startsWith("/app/chats")) window.dispatchEvent(new Event("shine:new-chat"));
    else navigate("/app/chats?compose=1");
  };

  const handleSignOut = async () => {
    await signOut();
    navigate("/");
  };

  const unread = useSoftQuery(api.conversations.totalUnread);
  const activityUnread = useSoftQuery(api.notifications.unreadCount);
  const myTeams = useSoftQuery(api.teamsHub.mine);
  const teamsUnread = useMemo(() => (myTeams ?? []).reduce((n, t) => n + t.channels.filter((c) => c.unread).length, 0), [myTeams]);
  const badgeFor = (to: string): { count: number; dot?: boolean } => {
    if (to === "/app/chats") return { count: unread ?? 0 };
    if (to === "/app/activity") return { count: activityUnread ?? 0 };
    if (to === "/app/teams") return { count: 0, dot: teamsUnread > 0 };
    return { count: 0 };
  };
  const [railMoreOpen, setRailMoreOpen] = useState(false);
  // Inside Dejoiy Mail's chat panel: no Shine navigation, and the mail page gets the unread count.
  const embed = useMemo(() => isEmbedded(), []);
  useEffect(() => {
    if (embed && unread !== undefined) tellMail({ type: "shine:unread", count: unread });
  }, [embed, unread]);

  const filteredNav = NAV;
  const filteredMore = MORE_NAV.filter((n) => !n.adminOnly || isAdmin);
  const mobileFilteredNav = MOBILE_NAV.filter((n) => !n.adminOnly || isAdmin);
  const mobileFilteredMore = MOBILE_MORE_NAV.filter((n) => !n.adminOnly || isAdmin);

  return (
    <div className="flex h-dvh overflow-hidden bg-background text-foreground">
      <PolicyAckGate />

      {/* ===== DESKTOP APP RAIL (Teams-style: icon over its name) ===== */}
      <nav aria-label="Shine" className={embed ? "hidden" : "hidden md:flex h-full w-[76px] shrink-0 flex-col items-center border-r border-border shine-rail"}>
        <div className="flex shrink-0 items-center py-2.5">
          <button onClick={() => navigate("/app/chats")} className="transition-transform hover:scale-105" aria-label="Shine">
            <ShineLogo size={38} showWordmark={false} />
          </button>
        </div>

        <div className="flex min-h-0 w-full flex-1 flex-col items-center gap-0.5 overflow-y-auto px-1.5 pb-2 no-scrollbar">
          {filteredNav.map((n) => (
            <RailButton key={n.to} item={n} active={n.match(location.pathname)} badge={badgeFor(n.to)} onClick={() => navigate(n.to)} />
          ))}
          <DropdownMenu open={railMoreOpen} onOpenChange={setRailMoreOpen}>
            <DropdownMenuTrigger asChild>
              <RailButton
                item={{ to: "", icon: MoreHorizontal, label: "More", match: () => false }}
                active={filteredMore.some((n) => n.match(location.pathname))}
                badge={{ count: 0 }}
                onClick={() => setRailMoreOpen(true)}
              />
            </DropdownMenuTrigger>
            <DropdownMenuContent side="right" align="start" className="ml-2 w-56">
              {filteredMore.map((n) => (
                <DropdownMenuItem key={n.to} onClick={() => navigate(n.to)} className={cn("cursor-pointer gap-3 py-2", n.match(location.pathname) && "font-semibold text-primary")}>
                  <n.icon className="size-4" /> {n.label}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        {/* Fixed bottom section: Joi + you */}
        <div className="flex shrink-0 flex-col items-center gap-2 border-t border-border/50 py-2.5">
          <Tooltip>
            <TooltipTrigger asChild>
              <button onClick={askJoi} className="rounded-full transition-transform hover:scale-105 active:scale-95" aria-label="Ask Joi">
                <img src={JOI_AVATAR} alt="" className="size-9 rounded-full border-2 border-[var(--sticker-border)] bg-primary object-cover" />
              </button>
            </TooltipTrigger>
            <TooltipContent side="right">Ask Joi (⌘J)</TooltipContent>
          </Tooltip>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button className="relative">
                <UserAvatar user={user} presence={myPresence} size="sm" showStatus />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" side="right" className="w-64">
              <DropdownMenuLabel className="flex items-center gap-3 p-3">
                <UserAvatar user={user} presence={myPresence} size="md" showStatus />
                <div className="min-w-0">
                  <div className="truncate text-sm font-semibold">{user?.name ?? "You"}</div>
                  <div className="truncate text-xs text-muted-foreground">{user?.email ?? "Guest account"}</div>
                </div>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => setStatusOpen(true)} className="cursor-pointer flex-col items-start gap-0.5 py-2">
                <span className="text-sm font-semibold">{user?.customStatus || "Set a status"}</span>
                <span className="text-xs text-muted-foreground">{presenceLabel(myPresence)} · change status and presence</span>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => setCardOpen(true)} className="cursor-pointer">
                <IdCardIcon className="mr-2 size-4" /> My ID card
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => navigate("/app/settings")} className="cursor-pointer">
                <Settings className="mr-2 size-4" /> Settings
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => navigate("/app/organizations")} className="cursor-pointer">
                <Building2 className="mr-2 size-4" /> Organizations
              </DropdownMenuItem>
              {isAdmin && (
                <DropdownMenuItem onClick={() => navigate("/app/admin")} className="cursor-pointer">
                  <ShieldCheck className="mr-2 size-4" /> Admin console
                </DropdownMenuItem>
              )}
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={handleSignOut} className="cursor-pointer text-destructive focus:text-destructive">
                <LogOut className="mr-2 size-4" /> Sign out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </nav>

      {/* MAIN — pb-14 on mobile for bottom nav, pb-0 on desktop */}
      <div className={cn("flex min-w-0 flex-1 flex-col", !embed && !fullChat && "pb-[calc(5rem+env(safe-area-inset-bottom))] md:pb-0")}>
        {/* TOPBAR */}
        <header className={cn("flex h-16 shrink-0 items-center justify-between gap-3 border-b border-border bg-card px-4 md:h-14 max-md:border-b-0", embed && "hidden", fullChat && "max-md:hidden")}>
          <div className="flex items-center gap-3">
            {/* Phones: your picture opens your status and profile sheet (like Zoho Cliq, WhatsApp) */}
            <button
              onClick={() => setStatusOpen(true)}
              className="md:hidden rounded-full transition-transform active:scale-95"
              aria-label="Your status and profile"
            >
              <UserAvatar user={user} presence={myPresence} size="sm" showStatus />
            </button>
            <span className="text-[26px] font-extrabold leading-none tracking-[-0.04em] md:text-lg md:tracking-[-0.03em]">{pageTitle}</span>
            <Badge
              variant="outline"
              className="hidden gap-1.5 rounded-full border-[1.5px] px-2.5 py-1 text-[11px] font-semibold text-muted-foreground sm:inline-flex"
            >
              <span className="size-1.5 rounded-full bg-emerald-400" /> Realtime
            </Badge>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setPaletteOpen(true)}
              className="hidden h-11 w-[min(520px,40vw)] items-center gap-2 rounded-full border-[1.5px] border-border bg-card pl-5 pr-1 text-sm text-muted-foreground transition-colors hover:border-[var(--sticker-border)] sm:flex"
            >
              <span className="flex-1 text-left">Find chats, people, files or messages</span>
              <kbd className="rounded-md border border-border bg-muted px-1.5 py-0.5 font-mono text-[10px]">⌘K</kbd>
              {/* the pink search key, like Dejoiy Mail's */}
              <span className="grid h-9 w-12 place-items-center rounded-full bg-primary text-primary-foreground">
                <Search className="size-4" />
              </span>
            </button>
            <Button
              variant="ghost"
              size="icon"
              className="size-9 text-muted-foreground sm:hidden"
              onClick={() => setPaletteOpen(true)}
            >
              <Search className="size-[18px]" />
            </Button>
            {/* Joi: chat with her; on a chat page, her tools for that chat */}
            <button
              onClick={() => (conversationId ? setAiOpen(true) : askJoi())}
              title={conversationId ? "Joi: tools for this chat (⌘J to chat with her)" : "Ask Joi (⌘J)"}
              className="flex h-9 items-center gap-1.5 rounded-full border-[1.5px] border-[var(--sticker-border)] bg-primary py-0.5 pl-0.5 pr-3 text-[13px] font-extrabold text-primary-foreground transition-transform active:scale-95"
            >
              <img src={JOI_AVATAR} alt="" className="size-7 rounded-full border-[1.5px] border-[var(--sticker-border)] bg-card object-cover" />
              Joi
            </button>
          </div>
        </header>

        <main className="min-h-0 flex-1 overflow-hidden">
          <Outlet />
        </main>
      </div>

      {/* ===== MOBILE BOTTOM NAV (visible only on mobile/tablet) ===== */}
      {/* docked like a phone app's tab bar (Zoho Cliq, WhatsApp): the active tab gets a pill behind its icon */}
      <nav
        className={cn(
          "md:hidden fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+8px)] z-50 rounded-[28px] border border-border/70 bg-card/85 shadow-[0_10px_30px_-10px_rgb(0_0_0/0.35)] backdrop-blur-xl supports-[backdrop-filter]:bg-card/70",
          (embed || fullChat) && "hidden",
        )}
        aria-label="Shine"
      >
        <div className="flex h-16 items-stretch justify-around px-1.5 py-1.5">
          {mobileFilteredNav.map((n) => (
            <button
              key={n.to}
              onClick={() => navigate(n.to)}
              aria-current={n.match(location.pathname) ? "page" : undefined}
              className={cn(
                "group relative flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-[22px] transition-colors active:scale-95",
                n.match(location.pathname) ? "bg-primary/15 font-bold text-foreground [&_svg]:text-primary" : "text-muted-foreground",
              )}
            >
              <span className="relative grid h-7 w-10 place-items-center">
                <n.icon className="size-[22px]" strokeWidth={n.match(location.pathname) ? 2.4 : 1.9} />
                {badgeFor(n.to).count > 0 ? (
                  <span className="absolute -top-1 left-[calc(50%+6px)] grid h-[18px] min-w-[18px] place-items-center rounded-full border-2 border-card bg-primary px-1 text-[10px] font-bold text-primary-foreground">
                    {badgeFor(n.to).count > 99 ? "99+" : badgeFor(n.to).count}
                  </span>
                ) : badgeFor(n.to).dot ? (
                  <span className="absolute -top-0.5 left-[calc(50%+8px)] size-2.5 rounded-full border-2 border-card bg-primary" />
                ) : null}
              </span>
              <span className="truncate text-[11px] leading-none">{n.label}</span>
            </button>
          ))}
          {mobileFilteredMore.length > 0 && (
            <DropdownMenu open={mobileMoreOpen} onOpenChange={setMobileMoreOpen}>
              <DropdownMenuTrigger asChild>
                <button
                  className={cn(
                    "group flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-[22px] transition-colors active:scale-95",
                    mobileFilteredMore.some((n) => n.match(location.pathname)) ? "bg-primary/15 font-bold text-foreground [&_svg]:text-primary" : "text-muted-foreground",
                  )}
                >
                  <span className="grid h-7 w-10 place-items-center">
                    <MoreHorizontal className="size-[22px]" />
                  </span>
                  <span className="text-[11px] leading-none">More</span>
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" side="top" className="w-56 mb-2">
                {mobileFilteredMore.map((n) => (
                  <DropdownMenuItem
                    key={n.to}
                    onClick={() => { navigate(n.to); setMobileMoreOpen(false); }}
                    className={cn(
                      "cursor-pointer gap-3",
                      n.match(location.pathname) && "text-primary font-medium",
                    )}
                  >
                    <n.icon className="size-4" />
                    {n.label}
                  </DropdownMenuItem>
                ))}
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => { askJoi(); setMobileMoreOpen(false); }} className="cursor-pointer gap-3">
                  <img src={JOI_AVATAR} alt="" className="size-5 rounded-full object-cover" /> Ask Joi
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      </nav>

      <StatusSheet
        open={statusOpen}
        onOpenChange={setStatusOpen}
        user={user as never}
        presence={myPresence}
        isAdmin={isAdmin}
        onNavigate={navigate}
        onSignOut={handleSignOut}
        onIdCard={() => setCardOpen(true)}
      />
      {/* My ID card: from your picture (profile menu on computers, profile sheet on phones) */}
      <Dialog open={cardOpen} onOpenChange={setCardOpen}>
        <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-sm">
          <DialogTitle className="sr-only">My ID card</DialogTitle>
          {user && <IdCard person={user} />}
          <p className="text-center text-xs text-muted-foreground">Your company's admins set your role, position, employee ID and department.</p>
        </DialogContent>
      </Dialog>

      {/* GLOBAL OVERLAYS */}
      <QuietBoundary name="Search"><CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} /></QuietBoundary>
      <QuietBoundary name="Joi drawer"><ShineAIDrawer open={aiOpen} onOpenChange={setAiOpen} conversationId={conversationId} onChatWithJoi={askJoi} /></QuietBoundary>
      <QuietBoundary name="Calls"><CallOverlay /></QuietBoundary>
    </div>
  );
}

/** One app on the rail: its icon over its name; the open app gets Shine's pink sticker. */
const RailButton = forwardRef<
  HTMLButtonElement,
  { item: NavItem; active: boolean; badge: { count: number; dot?: boolean }; onClick: () => void } & React.ButtonHTMLAttributes<HTMLButtonElement>
>(function RailButton({ item, active, badge, onClick, ...rest }, ref) {
  const Icon = item.icon;
  return (
    <button
      ref={ref}
      {...rest}
      onClick={onClick}
      aria-current={active ? "page" : undefined}
      className={cn(
        "group relative flex w-full shrink-0 flex-col items-center gap-[3px] rounded-xl py-1 text-[11px] leading-none transition-colors",
        active ? "font-bold text-foreground" : "text-muted-foreground hover:text-foreground",
      )}
    >
      <span
        className={cn(
          "relative grid h-8 w-12 place-items-center rounded-2xl border-2 transition-[background-color,box-shadow,transform] duration-150 group-active:translate-x-px group-active:translate-y-px",
          active
            ? "border-[var(--sticker-border)] bg-primary text-primary-foreground shadow-[2px_2px_0_var(--sticker-shadow)]"
            : "border-transparent group-hover:bg-accent",
        )}
      >
        <Icon className="size-[20px]" strokeWidth={active ? 2.3 : 1.9} />
        {badge.count > 0 ? (
          <span className="absolute -right-2 -top-1.5 grid h-[18px] min-w-[18px] place-items-center rounded-full border-2 border-sidebar bg-foreground px-1 text-[10px] font-bold text-background">
            {badge.count > 99 ? "99+" : badge.count}
          </span>
        ) : badge.dot ? (
          <span className="absolute -right-1 -top-1 size-2.5 rounded-full border-2 border-sidebar bg-primary" />
        ) : null}
      </span>
      <span className="max-w-full truncate px-0.5">{item.label}</span>
    </button>
  );
});
