/* Teams-style meeting controls: labelled toolbar buttons, View / More / React / Leave menus,
   Join info, device settings (mic, camera, speaker) and the shared countdown timer. */
import { useEffect, useState } from "react";
import { toast } from "sonner";
import {
  Check,
  ChevronDown,
  Copy,
  Expand,
  Hand,
  LayoutGrid,
  Presentation,
  Settings2,
  Timer,
  VideoOff,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { QUICK_REACTIONS } from "@/lib/emoji";
import { cn } from "@/lib/utils";

export type StageView = "gallery" | "speaker";

/** One Teams toolbar button: icon over a short label (labels hide on phones). */
export function TeamsBtn({
  icon,
  label,
  onClick,
  on,
  danger,
  title,
  className,
}: {
  icon: React.ReactNode;
  label: string;
  onClick?: () => void;
  on?: boolean;
  danger?: boolean;
  title?: string;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title ?? label}
      aria-pressed={on === undefined ? undefined : on}
      className={cn(
        "relative flex min-w-11 flex-col items-center justify-center gap-0.5 rounded-lg px-2 py-1.5 text-white/85 transition-colors hover:bg-white/10 hover:text-white sm:min-w-14",
        on && "text-primary after:absolute after:inset-x-3 after:bottom-0 after:h-0.5 after:rounded-full after:bg-primary",
        danger && "text-rose-400",
        className,
      )}
    >
      {icon}
      <span className="hidden text-[11px] leading-none sm:block">{label}</span>
    </button>
  );
}

function MenuItem({ icon, children, onClick, checked }: { icon?: React.ReactNode; children: React.ReactNode; onClick: () => void; checked?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-left text-sm text-white/90 hover:bg-white/10"
    >
      <span className="grid size-4 place-items-center text-white/70">{icon}</span>
      <span className="flex-1">{children}</span>
      {checked && <Check className="size-4 text-primary" />}
    </button>
  );
}

const menuCls = "w-64 border-white/10 bg-zinc-900 p-1 text-white";

/** React: raise hand plus quick reactions, as in Teams. */
export function ReactMenu({ handRaised, onHand, onReact }: { handRaised: boolean; onHand: () => void; onReact: (e: string) => void }) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <div>
          <TeamsBtn icon={<Hand className={cn("size-5", handRaised && "text-amber-400")} />} label="React" on={handRaised} />
        </div>
      </PopoverTrigger>
      <PopoverContent className="w-auto border-white/10 bg-zinc-900 p-2 text-white">
        <div className="flex items-center gap-1">
          {QUICK_REACTIONS.map((e) => (
            <button key={e} type="button" onClick={() => onReact(e)} className="rounded-lg p-1.5 text-xl transition-transform hover:scale-125" aria-label={`React ${e}`}>
              {e}
            </button>
          ))}
          <span className="mx-1 h-8 w-px bg-white/15" />
          <button
            type="button"
            onClick={onHand}
            className={cn("flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-sm", handRaised ? "bg-amber-400 text-black" : "hover:bg-white/10")}
          >
            <Hand className="size-4" /> {handRaised ? "Lower hand" : "Raise hand"}
          </button>
        </div>
      </PopoverContent>
    </Popover>
  );
}

/** View: gallery or speaker, full screen, incoming video on/off. */
export function ViewMenu({
  view,
  setView,
  incomingVideo,
  setIncomingVideo,
}: {
  view: StageView;
  setView: (v: StageView) => void;
  incomingVideo: boolean;
  setIncomingVideo: (on: boolean) => void;
}) {
  const [full, setFull] = useState(!!document.fullscreenElement);
  useEffect(() => {
    const f = () => setFull(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", f);
    return () => document.removeEventListener("fullscreenchange", f);
  }, []);
  const toggleFull = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void document.documentElement.requestFullscreen?.().catch(() => toast("Full screen isn't available here"));
  };
  return (
    <Popover>
      <PopoverTrigger asChild>
        <div>
          <TeamsBtn icon={<LayoutGrid className="size-5" />} label="View" />
        </div>
      </PopoverTrigger>
      <PopoverContent className={menuCls}>
        <MenuItem icon={<LayoutGrid className="size-4" />} onClick={() => setView("gallery")} checked={view === "gallery"}>Gallery</MenuItem>
        <MenuItem icon={<Presentation className="size-4" />} onClick={() => setView("speaker")} checked={view === "speaker"}>Speaker</MenuItem>
        <div className="my-1 h-px bg-white/10" />
        <MenuItem icon={<Expand className="size-4" />} onClick={toggleFull} checked={full}>Full screen</MenuItem>
        <MenuItem icon={<VideoOff className="size-4" />} onClick={() => setIncomingVideo(!incomingVideo)} checked={!incomingVideo}>
          Turn off incoming video
        </MenuItem>
      </PopoverContent>
    </Popover>
  );
}

export type MoreItem = { icon: React.ReactNode; label: string; onClick: () => void; checked?: boolean; sep?: boolean };

/** More: a tile row (Timer, Captions, …) then a list, like Teams' More menu. */
export function MoreMenu({ icon, tiles, items }: { icon: React.ReactNode; tiles: MoreItem[]; items: MoreItem[] }) {
  const [open, setOpen] = useState(false);
  const run = (f: () => void) => () => { setOpen(false); f(); };
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <div>
          <TeamsBtn icon={icon} label="More" on={open} />
        </div>
      </PopoverTrigger>
      <PopoverContent className={cn(menuCls, "w-72")}>
        <div className="grid grid-cols-3 gap-1 border-b border-white/10 pb-1">
          {tiles.map((t) => (
            <button
              key={t.label}
              type="button"
              onClick={run(t.onClick)}
              className={cn("flex flex-col items-center gap-1 rounded-md px-1 py-2.5 text-[11px] hover:bg-white/10", t.checked && "text-primary")}
            >
              {t.icon}
              {t.label}
            </button>
          ))}
        </div>
        <div className="pt-1">
          {items.map((t) => (
            <div key={t.label}>
              {t.sep && <div className="my-1 h-px bg-white/10" />}
              <MenuItem icon={t.icon} onClick={run(t.onClick)} checked={t.checked}>{t.label}</MenuItem>
            </div>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}

/** Leave, with End meeting for the host, as Teams' split button. */
export function LeaveButton({ label, onLeave, onEnd }: { label: string; onLeave: () => void; onEnd?: () => void }) {
  return (
    <div className="ml-1 flex overflow-hidden rounded-lg bg-rose-600 text-white">
      <button type="button" onClick={onLeave} className="px-3 py-2 text-sm font-semibold hover:bg-rose-500 sm:px-4">
        {label}
      </button>
      {onEnd && (
        <Popover>
          <PopoverTrigger asChild>
            <button type="button" aria-label="More ways to leave" className="border-l border-white/25 px-1.5 hover:bg-rose-500">
              <ChevronDown className="size-4" />
            </button>
          </PopoverTrigger>
          <PopoverContent align="end" className={cn(menuCls, "w-56")}>
            <MenuItem onClick={onLeave}>Leave</MenuItem>
            <MenuItem onClick={onEnd}>End meeting for everyone</MenuItem>
          </PopoverContent>
        </Popover>
      )}
    </div>
  );
}

/** Join info: the link and room code, ready to copy. */
export function JoinInfoDialog({ open, onOpenChange, link, code, title }: { open: boolean; onOpenChange: (o: boolean) => void; link: string; code: string; title: string }) {
  const copy = (text: string, what: string) =>
    navigator.clipboard.writeText(text).then(() => toast(`${what} copied`), () => toast("Couldn't copy"));
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Join info</DialogTitle>
        </DialogHeader>
        <p className="text-sm text-muted-foreground">{title}</p>
        <div className="space-y-3">
          <div className="rounded-lg border p-3">
            <div className="text-xs text-muted-foreground">Meeting link</div>
            <div className="mt-1 flex items-center gap-2">
              <code className="min-w-0 flex-1 truncate text-sm">{link}</code>
              <Button size="sm" variant="outline" onClick={() => copy(link, "Link")}><Copy className="size-4" /> Copy</Button>
            </div>
          </div>
          <div className="rounded-lg border p-3">
            <div className="text-xs text-muted-foreground">Room code</div>
            <div className="mt-1 flex items-center gap-2">
              <code className="flex-1 text-lg font-semibold tracking-wider">{code}</code>
              <Button size="sm" variant="outline" onClick={() => copy(code, "Room code")}><Copy className="size-4" /> Copy</Button>
            </div>
          </div>
        </div>
        <DialogFooter>
          <Button onClick={() => copy(`Join "${title}" on Shine: ${link}`, "Invitation")}>Copy invitation</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** The browser's cameras, microphones and speakers, kept fresh when something is plugged in. */
export function useDevices(active: boolean) {
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  useEffect(() => {
    if (!active || !navigator.mediaDevices?.enumerateDevices) return;
    const load = () => navigator.mediaDevices.enumerateDevices().then(setDevices).catch(() => {});
    load();
    navigator.mediaDevices.addEventListener?.("devicechange", load);
    return () => navigator.mediaDevices.removeEventListener?.("devicechange", load);
  }, [active]);
  return devices;
}

export const canPickSpeaker = typeof HTMLMediaElement !== "undefined" && "setSinkId" in HTMLMediaElement.prototype;

/** Mic, camera and speaker pickers: used before joining and from Device settings. */
export function DevicePickers({
  stream,
  speakerId,
  onPick,
  onSpeaker,
  dark,
}: {
  stream: MediaStream | null;
  speakerId: string;
  onPick: (kind: "audioinput" | "videoinput", deviceId: string) => void;
  onSpeaker: (deviceId: string) => void;
  dark?: boolean;
}) {
  const devices = useDevices(true);
  const current = (kind: "audio" | "video") => {
    const t = kind === "audio" ? stream?.getAudioTracks()[0] : stream?.getVideoTracks()[0];
    return t?.getSettings().deviceId ?? "";
  };
  const rows: { kind: MediaDeviceKind; label: string; value: string; set: (id: string) => void }[] = [
    { kind: "audioinput", label: "Microphone", value: current("audio"), set: (id) => onPick("audioinput", id) },
    ...(canPickSpeaker ? [{ kind: "audiooutput" as MediaDeviceKind, label: "Speaker", value: speakerId, set: onSpeaker }] : []),
    { kind: "videoinput", label: "Camera", value: current("video"), set: (id) => onPick("videoinput", id) },
  ];
  return (
    <div className="grid gap-2.5">
      {rows.map((r) => {
        const list = devices.filter((d) => d.kind === r.kind);
        return (
          <label key={r.kind} className="grid gap-1 text-xs text-muted-foreground">
            {r.label}
            <select
              value={list.some((d) => d.deviceId === r.value) ? r.value : list[0]?.deviceId ?? ""}
              onChange={(e) => r.set(e.target.value)}
              disabled={!list.length}
              className={cn(
                "h-9 w-full rounded-md border px-2 text-sm",
                dark ? "border-white/15 bg-zinc-900 text-white" : "border-border bg-background text-foreground",
              )}
            >
              {!list.length && <option value="">None found</option>}
              {list.map((d, i) => (
                <option key={d.deviceId || i} value={d.deviceId}>
                  {d.label || `${r.label} ${i + 1}`}
                </option>
              ))}
            </select>
          </label>
        );
      })}
    </div>
  );
}

export function DeviceSettingsDialog(props: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  stream: MediaStream | null;
  speakerId: string;
  onPick: (kind: "audioinput" | "videoinput", deviceId: string) => void;
  onSpeaker: (deviceId: string) => void;
}) {
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><Settings2 className="size-4" /> Device settings</DialogTitle>
        </DialogHeader>
        <DevicePickers stream={props.stream} speakerId={props.speakerId} onPick={props.onPick} onSpeaker={props.onSpeaker} />
      </DialogContent>
    </Dialog>
  );
}

/** Host sets a countdown everyone in the meeting sees. */
export function TimerDialog({
  open,
  onOpenChange,
  running,
  onStart,
  onStop,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  running: boolean;
  onStart: (minutes: number, label: string) => void;
  onStop: () => void;
}) {
  const [minutes, setMinutes] = useState(5);
  const [label, setLabel] = useState("");
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><Timer className="size-4" /> Timer</DialogTitle>
        </DialogHeader>
        <p className="text-sm text-muted-foreground">Everyone in the meeting sees the countdown.</p>
        <div className="flex flex-wrap gap-2">
          {[1, 2, 5, 10, 15, 30].map((m) => (
            <Button key={m} size="sm" variant={m === minutes ? "default" : "outline"} onClick={() => setMinutes(m)}>
              {m} min
            </Button>
          ))}
        </div>
        <label className="grid gap-1 text-xs text-muted-foreground">
          Minutes
          <input
            type="number"
            min={1}
            max={240}
            value={minutes}
            onChange={(e) => setMinutes(Math.max(1, Math.min(240, Number(e.target.value) || 1)))}
            className="h-9 rounded-md border border-border bg-background px-2 text-sm text-foreground"
          />
        </label>
        <label className="grid gap-1 text-xs text-muted-foreground">
          Label (optional)
          <input
            value={label}
            maxLength={60}
            placeholder="Break, Q&A, Brainstorm…"
            onChange={(e) => setLabel(e.target.value)}
            className="h-9 rounded-md border border-border bg-background px-2 text-sm text-foreground"
          />
        </label>
        <DialogFooter className="gap-2">
          {running && <Button variant="outline" onClick={onStop}>Stop timer</Button>}
          <Button onClick={() => onStart(minutes, label)}>{running ? "Restart" : "Start"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** The running countdown, shown to everyone; turns red in the last 30 seconds. */
export function TimerBadge({ endsAt, label }: { endsAt?: number; label?: string }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!endsAt) return;
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, [endsAt]);
  if (!endsAt) return null;
  const left = Math.max(0, Math.round((endsAt - now) / 1000));
  if (left === 0 && now - endsAt > 15000) return null;   // gone 15 s after time's up
  const mm = String(Math.floor(left / 60)).padStart(2, "0"), ss = String(left % 60).padStart(2, "0");
  return (
    <span
      className={cn(
        "flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-semibold tabular-nums",
        left === 0 ? "animate-pulse bg-rose-500 text-white" : left <= 30 ? "bg-rose-500/20 text-rose-300" : "bg-white/10 text-white",
      )}
      role="timer"
      aria-live={left <= 10 ? "polite" : "off"}
    >
      <Timer className="size-3.5" />
      {label ? `${label} · ` : ""}
      {left === 0 ? "Time's up" : `${mm}:${ss}`}
    </span>
  );
}
