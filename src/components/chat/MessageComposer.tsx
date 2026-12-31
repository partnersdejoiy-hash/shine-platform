import { JOI_AVATAR } from "@/lib/joi";
import { api } from "@/convex/_generated/api";
import { EmojiPicker } from "@/components/chat/EmojiPicker";
import { UserAvatar } from "@/components/UserAvatar";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Textarea } from "@/components/ui/textarea";
import { linkName } from "@/lib/format";
import { useAuth } from "@/hooks/use-auth";
import { isHigherManagement } from "@/lib/permissions";
import { STICKERS } from "@/lib/emoji";
import { uploadBlob, uploadFile } from "@/lib/upload";
import { cn } from "@/lib/utils";
import { useAction, useMutation, useQuery } from "convex/react";
import { motion } from "framer-motion";
import { useNavigate } from "react-router";
import {
  AtSign,
  AudioLines,
  Bell,
  BellOff,
  LogOut,
  Megaphone,
  MessageSquare,
  Smile,
  Bold,
  Italic,
  Strikethrough,
  Code,
  SquareCode,
  List,
  ListOrdered,
  Quote,
  Heading2,
  Link2,
  Type,
  UserPlus,
  UserRound,
  BarChart3,
  Code2,
  CornerDownLeft,
  Globe,
  Hash,
  Loader2,
  Mic,
  Paperclip,
  Send,
  Square,
  Sticker,
  Users,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { errorMessage } from "@/lib/errors";
import { namedPeople } from "@/lib/namedPeople";

export interface MentionMember {
  _id: string;
  name?: string | null;
  email?: string | null;
  image?: string | null;
  designation?: string | null;
  employeeId?: string | null;
}

interface Props {
  conversationId: string;
  onTyping: (typing: boolean) => void;
  replyTo: { id: string; body: string; senderName: string } | null;
  onCancelReply: () => void;
  editTarget: { id: string; body: string } | null;
  onCancelEdit: () => void;
  members?: (MentionMember | null)[];
}

// God commands — "@all" tags everyone in your organization and on your email domain,
// "@allS" tags everyone on Shine and Dejoiy Mail, every domain (DEJOIY's super admins and IT),
// and "@Joi" brings in Joi, DEJOIY's AI buddy (anyone, at any level, in any chat).
// Resolved server-side at send time (see convex/messages.ts and convex/joi.ts).
const GOD_COMMANDS = [
  {
    token: "@Joi",
    label: "Joi, your AI buddy",
    hint: "Ask Joi anything, right in this chat",
    icon: <img src={JOI_AVATAR} alt="" className="size-5 rounded-full object-cover" />,
  },
  {
    token: "@all",
    label: "Everyone in my organization",
    hint: "Tag everyone in your organization and on your domain",
    icon: <Users className="size-4" />,
  },
  {
    token: "@allS",
    label: "Everyone, every domain",
    hint: "Tag everyone on Shine and Dejoiy Mail (super admins and IT)",
    icon: <Globe className="size-4" />,
  },
];

const SLASH_COMMANDS = [
  {
    cmd: "/md",
    hint: "Send as formatted markdown — # headings, **bold**, - lists, > quotes",
    icon: <Hash className="size-4" />,
  },
  {
    cmd: "/code",
    hint: "Send as a code block with a one-click copy button",
    icon: <Code2 className="size-4" />,
  },
  {
    cmd: "/poll",
    hint: "Ask the chat a question with options",
    icon: <BarChart3 className="size-4" />,
  },
  // the Rocket.Chat ones people use most
  { cmd: "/me", hint: "Say what you're doing: /me is on a call", icon: <UserRound className="size-4" /> },
  { cmd: "/shrug", hint: "Add ¯\\_(ツ)_/¯ to your message", icon: <Smile className="size-4" /> },
  { cmd: "/msg", hint: "Message someone directly: /msg @Riya Sen are you free?", icon: <MessageSquare className="size-4" /> },
  { cmd: "/invite", hint: "Add people to this group: /invite @Riya Sen @Aman", icon: <UserPlus className="size-4" /> },
  { cmd: "/topic", hint: "Set this group's topic (empty clears it)", icon: <Type className="size-4" /> },
  { cmd: "/announce", hint: "Pin an announcement at the top for everyone (empty clears it)", icon: <Megaphone className="size-4" /> },
  { cmd: "/status", hint: "Set your written status: /status In a meeting till 4", icon: <Smile className="size-4" /> },
  { cmd: "/mute", hint: "Mute this chat's notifications", icon: <BellOff className="size-4" /> },
  { cmd: "/unmute", hint: "Turn this chat's notifications back on", icon: <Bell className="size-4" /> },
  { cmd: "/leave", hint: "Leave this group or channel", icon: <LogOut className="size-4" /> },
];



export function MessageComposer({
  conversationId,
  onTyping,
  replyTo,
  onCancelReply,
  editTarget,
  onCancelEdit,
  members,
}: Props) {
  const { user } = useAuth();
  const send = useMutation(api.messages.send);
  const edit = useMutation(api.messages.edit);
  const fetchTitle = useAction(api.linkTitle.title);
  // a link becomes [quick name](url) at once; the page's own title replaces the quick name when it arrives
  const nameLink = (url: string, quick: string) => {
    fetchTitle({ url }).then((t) => {
      const name = t.replace(/[[\]\n]/g, "").trim();
      if (name && name !== quick) setText((cur) => cur.replace(`[${quick}](${url})`, `[${name}](${url})`));
    }).catch(() => {});
  };
  const setTopic = useMutation(api.conversations.setTopic);
  const addMembers = useMutation(api.conversations.addMembers);
  const leave = useMutation(api.conversations.leaveConversation);
  const setMuted = useMutation(api.conversations.setMuted);
  const setStatusText = useMutation(api.users.setStatusText);
  const openDirectChat = useMutation(api.conversations.openDirectChat);
  const directory = useQuery(api.users.directory);
  const navigate = useNavigate();
  const createPoll = useMutation(api.messages.createPoll);
  const setTyping = useMutation(api.conversations.setTyping);
  const generateUploadUrl = useMutation(api.files.generateUploadUrl);

  const [text, setText] = useState("");
  const boxRef = useRef<HTMLTextAreaElement>(null);
  // Teams' Format bar: hidden until asked for, remembered on this device
  const [showFormat, setShowFormat] = useState(() => { try { return localStorage.getItem("shine-format") === "1"; } catch { return false; } });
  const toggleFormat = () => setShowFormat((v) => { try { localStorage.setItem("shine-format", v ? "0" : "1"); } catch { /* private window */ } return !v; });
  /** Puts markers around the selection (or the caret) and keeps the words selected. */
  const wrap = (before: string, after = before) => {
    const el = boxRef.current; if (!el) return;
    // read the box itself: it is always up to date, even mid-typing
    const cur = el.value, a = el.selectionStart, b = el.selectionEnd, picked = cur.slice(a, b);
    const v = cur.slice(0, a) + before + picked + after + cur.slice(b);
    el.value = v;
    el.setSelectionRange(a + before.length, b + before.length);
    setText(v);
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(a + before.length, b + before.length); });
  };
  /** Starts each selected line with a marker: "- ", "1. " (counting), "> ". */
  const lines = (marker: string) => {
    const el = boxRef.current; if (!el) return;
    const cur = el.value;
    const a = cur.lastIndexOf("\n", el.selectionStart - 1) + 1;
    const endNl = cur.indexOf("\n", el.selectionEnd);
    const b = endNl === -1 ? cur.length : endNl;
    const block = cur.slice(a, b).split("\n").map((l, i) => (marker === "1. " ? `${i + 1}. ` : marker) + l.replace(/^(\s*([-*>]|\d+\.)\s+)/, "")).join("\n");
    el.value = cur.slice(0, a) + block + cur.slice(b);
    el.setSelectionRange(a + block.length, a + block.length);
    setText(el.value);
    requestAnimationFrame(() => el.focus());
  };
  /** [words](https://) with the address part selected, ready to paste over. */
  const addLink = () => {
    const el = boxRef.current; if (!el) return;
    const cur = el.value, a = el.selectionStart, b = el.selectionEnd, label = cur.slice(a, b) || "link";
    const v = cur.slice(0, a) + `[${label}](https://)` + cur.slice(b);
    el.value = v;
    setText(v);
    const at = a + label.length + 3;
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(at, at + 8); });
  };
  const [sending, setSending] = useState(false);
  const [uploading, setUploading] = useState<{ name: string; pct: number } | null>(null);
  const [pollOpen, setPollOpen] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const typingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dragCount = useRef(0);
  const [dragging, setDragging] = useState(false);

  // @mention + slash commands
  const [mentionOpen, setMentionOpen] = useState(false);
  const [mentionQuery, setMentionQuery] = useState("");
  const [mentionIndex, setMentionIndex] = useState(0);
  const mentionKeepRef = useRef(false);
  const [slashOpen, setSlashOpen] = useState(false);
  const [slashIndex, setSlashIndex] = useState(0);

  // Search EVERY app user for @mentions — not just conversation members.
  const mentionSearch = useQuery(api.users.mentionSearch, {
    query: mentionQuery || undefined,
  });

  const filtered = useMemo(() => {
    const q = mentionQuery.toLowerCase().trim();
    const list = (members ?? []).filter(
      (m): m is MentionMember => !!m && m._id !== user?._id,
    );
    const extras = (mentionSearch ?? []).filter(
      (m) => !list.some((l) => String(l._id) === String(m._id)),
    );
    const merged = [...list, ...extras];
    if (!q) return merged;
    return merged.filter(
      (m) =>
        (m.name ?? "").toLowerCase().includes(q) ||
        (m.email ?? "").toLowerCase().includes(q) ||
        (m.employeeId ?? "").toLowerCase().includes(q),
    );
  }, [members, mentionSearch, mentionQuery, user?._id]);

  // @allS is for DEJOIY's super admins and IT — hidden for everyone else; all of them narrow as you type
  const godCommands = GOD_COMMANDS.filter(
    (c) => (c.token !== "@allS" || isHigherManagement(user)) && c.token.toLowerCase().startsWith(`@${mentionQuery.toLowerCase().trim()}`),
  );
  const mentionListLength = godCommands.length + filtered.length;

  const closePopovers = () => {
    setMentionOpen(false);
    mentionKeepRef.current = false;
    setSlashOpen(false);
  };

  const analyzeText = (value: string) => {
    const lastAt = value.lastIndexOf("@");
    const prevChar = lastAt > 0 ? value[lastAt - 1] : "";
    const atTokenStart = lastAt === 0 || prevChar === " " || prevChar === "\n";
    if (atTokenStart && lastAt >= 0 && !value.slice(lastAt).includes("\n")) {
      mentionKeepRef.current = true;
    }
    if (lastAt < 0) mentionKeepRef.current = false;
    if (mentionKeepRef.current && lastAt >= 0) {
      setMentionQuery(value.slice(lastAt + 1).toLowerCase());
      setMentionOpen(true);
      setMentionIndex(0);
    } else {
      setMentionOpen(false);
    }
    setSlashOpen(/^\/[a-z]*$/.test(value.trim()));
    setSlashIndex(0);
    if (value.trim() !== "/") setSlashIndex(0);
  };

  const insertMention = (m: MentionMember) => {
    const at = text.lastIndexOf("@");
    const label = m.name ?? m.email ?? "member";
    setText((t) => t.slice(0, Math.max(at, 0)) + "@" + label + " ");
    closePopovers();
  };

  const insertGodCommand = (token: string) => {
    const at = text.lastIndexOf("@");
    setText((t) => t.slice(0, Math.max(at, 0)) + token + " ");
    closePopovers();
  };

  const slashShown = SLASH_COMMANDS.filter((c) => c.cmd.startsWith(text.trim() || "/"));
  const insertSlash = (i: number) => {
    closePopovers();
    if (!slashShown[i]) return;
    if (slashShown[i].cmd === "/poll") {
      setText("");
      setPollOpen(true);
      return;
    }
    setText(slashShown[i].cmd + " ");
  };

  // voice recording
  const [recording, setRecording] = useState(false);
  const [recSec, setRecSec] = useState(0);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const recTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (editTarget) setText(editTarget.body);
  }, [editTarget]);

  useEffect(() => () => {
    if (typingTimer.current) clearTimeout(typingTimer.current);
  }, []);

  const fireTyping = useCallback(() => {
    setTyping({ conversationId: conversationId as any, isTyping: true }).catch(() => {});
    if (typingTimer.current) clearTimeout(typingTimer.current);
    typingTimer.current = setTimeout(() => {
      setTyping({ conversationId: conversationId as any, isTyping: false }).catch(() => {});
    }, 2500);
  }, [conversationId, setTyping]);

  /** Rocket.Chat-style commands that do something instead of sending text. True when handled. */
  const runCommand = async (content: string): Promise<boolean> => {
    const m = /^\/(me|shrug|msg|invite|topic|announce|status|mute|unmute|leave)\b\s*([\s\S]*)$/.exec(content);
    if (!m || editTarget) return false;
    const [, cmd, arg] = m;
    const id = conversationId as any;
    const people = (directory ?? []).filter((p) => p._id !== user?._id);
    const done = (msg: string) => {
      setText("");
      toast.success(msg);
    };
    if (cmd === "me" || cmd === "shrug") return false; // these send text, handled below
    if (cmd === "topic" || cmd === "announce") {
      await setTopic({ conversationId: id, field: cmd === "topic" ? "topic" : "announcement", text: arg });
      done(arg.trim() ? (cmd === "topic" ? "Topic set." : "Announcement pinned.") : "Cleared.");
    } else if (cmd === "status") {
      await setStatusText({ text: arg });
      done(arg.trim() ? "Status set." : "Status cleared.");
    } else if (cmd === "mute" || cmd === "unmute") {
      await setMuted({ conversationId: id, muted: cmd === "mute" });
      done(cmd === "mute" ? "Chat muted." : "Notifications on.");
    } else if (cmd === "leave") {
      if (!window.confirm("Leave this chat?")) return true;
      await leave({ conversationId: id });
      setText("");
      navigate("/app/chats");
    } else if (cmd === "invite") {
      const { people: who } = namedPeople(arg, people);
      if (!who.length) throw new Error("Name them with @, like /invite @Riya Sen");
      await addMembers({ conversationId: id, memberIds: who.map((p) => p._id as any) });
      done(`Added ${who.map((p) => p.name ?? p.email).join(", ")}.`);
    } else if (cmd === "msg") {
      const { people: who, rest } = namedPeople(arg, people);
      if (who.length !== 1 || !rest) throw new Error("Write it as /msg @Riya Sen your message");
      const chatId = await openDirectChat({ userId: who[0]._id as any });
      await send({ conversationId: chatId as any, body: rest, kind: "text" });
      done(`Sent to ${who[0].name ?? who[0].email}.`);
    }
    return true;
  };

  const handleSendText = async (body?: string) => {
    const raw = body ?? text;
    let content = raw.trim();
    if (!content || sending) return;
    try {
      if (await runCommand(content)) return closePopovers();
    } catch (e) {
      return void toast.error(e instanceof Error ? errorMessage(e) : "That command didn't work");
    }
    if (/^\/me\s+\S/.test(content)) content = `*${user?.name ?? "Someone"} ${content.replace(/^\/me\s+/, "")}*`;
    else if (/^\/shrug\b/.test(content)) content = (content.replace(/^\/shrug\s*/, "") + " ¯\\_(ツ)_/¯").trim();
    // /md → send as markdown, /code → send wrapped in a fenced code block
    if (/^\/md\b/.test(content)) {
      content = content.replace(/^\/md\s*/, "");
    } else if (/^\/code\b/.test(content)) {
      const rest = raw.replace(/^\/code\s*/, "").replace(/\s+$/, "");
      content = rest ? "```\n" + rest + "\n```" : "";
    }
    if (!content) return;
    closePopovers();
    if (editTarget) {
      setSending(true);
      await edit({ messageId: editTarget.id as any, body: content }).catch((e) =>
        toast(e instanceof Error ? errorMessage(e) : "Edit failed"),
      );
      setSending(false);
      setText("");
      onCancelEdit();
      return;
    }
    setSending(true);
    try {
      await send({
        conversationId: conversationId as any,
        body: content,
        kind: "text",
        ...(replyTo ? { parentId: replyTo.id as any } : {}),
      });
      setText("");
      if (replyTo) onCancelReply();
      setTyping({ conversationId: conversationId as any, isTyping: false }).catch(() => {});
    } catch (e) {
      toast(e instanceof Error ? errorMessage(e) : "Send failed");
    } finally {
      setSending(false);
    }
  };

  const handleFiles = async (files: FileList | File[]) => {
    const list = Array.from(files);
    if (list.length === 0) return;
    setUploading({ name: list[0].name, pct: 0 });
    try {
      const results = [];
      for (const f of list) {
        const res = await uploadFile(f, () => generateUploadUrl(), (pct) =>
          setUploading({ name: f.name, pct }),
        );
        results.push(res);
      }
      await send({
        conversationId: conversationId as any,
        body: results.length > 1 ? `${results.length} files shared` : "",
        kind: "file",
        attachments: results.map((r) => ({
          storageId: r.storageId,
          url: r.url,
          name: r.name,
          mimeType: r.mimeType,
          size: r.size,
          kind: r.kind,
        })),
      });
      toast(`Shared ${results.length} file${results.length > 1 ? "s" : ""}`);
    } catch (e) {
      toast(e instanceof Error ? errorMessage(e) : "Upload failed");
    } finally {
      setUploading(null);
    }
  };

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      chunksRef.current = [];
      rec.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        if (chunksRef.current.length === 0) return;
        const blob = new Blob(chunksRef.current, { type: rec.mimeType || "audio/webm" });
        setUploading({ name: "voice-note.webm", pct: 100 });
        try {
          const res = await uploadBlob(blob, "voice-note.webm", rec.mimeType || "audio/webm", () =>
            generateUploadUrl(),
          );
          await send({
            conversationId: conversationId as any,
            body: "",
            kind: "voice",
            attachments: [
              { storageId: res.storageId, url: res.url, name: "Voice message", mimeType: res.mimeType, size: res.size, kind: "audio" },
            ],
          });
        } catch {
          toast("Voice message failed to upload");
        } finally {
          setUploading(null);
        }
      };
      rec.start();
      recorderRef.current = rec;
      setRecording(true);
      setRecSec(0);
      recTimerRef.current = setInterval(() => setRecSec((s) => s + 1), 1000);
    } catch {
      toast("Microphone access denied");
    }
  };

  const stopRecording = () => {
    recorderRef.current?.stop();
    setRecording(false);
    if (recTimerRef.current) clearInterval(recTimerRef.current);
  };

  return (
    <div className="shrink-0 px-4 pb-4">
      {/* reply / edit banner */}
      {(replyTo || editTarget) && (
        <div className="mb-2 flex items-center gap-2 rounded-t-xl border border-b-0 border-border/80 bg-accent px-3 py-2">
          <span className="text-primary">
            {editTarget ? <X className="size-4" /> : <CornerUpRightIcon />}
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-[11px] font-semibold text-primary">
              {editTarget ? "Editing message" : `Replying to ${replyTo?.senderName}`}
            </div>
            <div className="truncate text-[11px] text-muted-foreground">
              {editTarget?.body ?? replyTo?.body}
            </div>
          </div>
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={() => (editTarget ? onCancelEdit() : onCancelReply())}
          >
            <X className="size-3.5" />
          </Button>
        </div>
      )}

      {/* upload progress */}
      {uploading && (
        <div className="mb-2 flex items-center gap-3 rounded-xl border border-border/80 bg-card px-3 py-2">
          <Loader2 className="size-4 animate-spin text-primary" />
          <div className="min-w-0 flex-1">
            <div className="truncate text-xs">{uploading.name}</div>
            <div className="mt-1 h-1 overflow-hidden rounded-full bg-accent">
              <div className="h-full bg-primary transition-all" style={{ width: `${uploading.pct}%` }} />
            </div>
          </div>
          <span className="text-[10px] text-muted-foreground">{uploading.pct}%</span>
        </div>
      )}

      {/* recording banner */}
      {recording && (
        <motion.div
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-2 flex items-center gap-3 rounded-xl border border-rose-400/30 bg-rose-500/10 px-4 py-2.5"
        >
          <span className="relative flex size-2.5">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-rose-400 opacity-75" />
            <span className="relative inline-flex size-2.5 rounded-full bg-rose-500" />
          </span>
          <span className="font-mono text-sm tabular-nums">{`0:${String(recSec).padStart(2, "0")}`}</span>
          <span className="flex-1 text-xs text-muted-foreground">Recording voice message…</span>
          <Button size="sm" variant="outline" className="text-rose-500" onClick={stopRecording}>
            <Square className="size-3.5" /> Stop
          </Button>
        </motion.div>
      )}

      {showFormat && (
        <div role="toolbar" aria-label="Format" className="mb-2 hidden items-center gap-0.5 overflow-x-auto rounded-xl border border-border/80 bg-card p-1 no-scrollbar sm:flex">
          {([
            ["Bold (Ctrl+B)", <Bold key="b" className="size-4" />, () => wrap("**")],
            ["Italic (Ctrl+I)", <Italic key="i" className="size-4" />, () => wrap("*")],
            ["Strikethrough", <Strikethrough key="s" className="size-4" />, () => wrap("~~")],
            ["Code", <Code key="c" className="size-4" />, () => wrap("`")],
            ["Code block", <SquareCode key="cb" className="size-4" />, () => wrap("```\n", "\n```")],
            ["Bulleted list", <List key="l" className="size-4" />, () => lines("- ")],
            ["Numbered list", <ListOrdered key="ol" className="size-4" />, () => lines("1. ")],
            ["Quote", <Quote key="q" className="size-4" />, () => lines("> ")],
            ["Heading", <Heading2 key="h" className="size-4" />, () => lines("## ")],
            ["Link (Ctrl+K)", <Link2 key="k" className="size-4" />, addLink],
          ] as const).map(([label, icon, run]) => (
            <button
              key={label}
              type="button"
              title={label}
              aria-label={label}
              onMouseDown={(e) => e.preventDefault()}
              onClick={run}
              className="grid size-8 shrink-0 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            >
              {icon}
            </button>
          ))}
        </div>
      )}

      <div
        className={cn(
          "relative flex items-end gap-0.5 rounded-[26px] border-[1.5px] bg-card p-1 transition-colors sm:gap-1.5 sm:rounded-[22px] sm:border-2 sm:p-2 sm:shadow-[3px_3px_0_var(--sticker-shadow)]",
          dragging ? "border-primary ring-2 ring-primary/25" : "border-[var(--sticker-border)]",
        )}
        onDragEnter={(e) => {
          e.preventDefault();
          dragCount.current++;
          setDragging(true);
        }}
        onDragOver={(e) => e.preventDefault()}
        onDragLeave={() => {
          dragCount.current--;
          if (dragCount.current <= 0) setDragging(false);
        }}
        onDrop={(e) => {
          e.preventDefault();
          dragCount.current = 0;
          setDragging(false);
          if (e.dataTransfer.files?.length) handleFiles(e.dataTransfer.files);
        }}
      >
        <input
          ref={fileRef}
          type="file"
          multiple
          hidden
          onChange={(e) => {
            if (e.target.files) handleFiles(e.target.files);
            e.target.value = "";
          }}
        />

        {/* slash command menu — type "/" */}
        {slashOpen && slashShown.length > 0 && (
          <div className="absolute bottom-full left-0 right-0 z-30 mb-2 max-h-80 overflow-y-auto rounded-xl border border-border/80 bg-popover p-1 shadow-2xl">
            <div className="px-2 pb-1 pt-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              Slash commands
            </div>
            {slashShown.map((c, i) => (
              <button
                key={c.cmd}
                onMouseEnter={() => setSlashIndex(i)}
                onClick={() => insertSlash(i)}
                className={cn(
                  "flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-left transition-colors",
                  slashIndex === i ? "bg-accent" : "hover:bg-accent",
                )}
              >
                <div className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary/12 text-primary">
                  {c.icon}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="font-mono text-xs font-semibold text-primary">{c.cmd}</div>
                  <div className="truncate text-[11px] text-muted-foreground">{c.hint}</div>
                </div>
                <CornerDownLeft className="size-3.5 shrink-0 text-muted-foreground" />
              </button>
            ))}
          </div>
        )}

        {/* @mention picker — type "@" */}
        {mentionOpen && (
          <div className="absolute bottom-full left-0 right-0 z-30 mb-2 overflow-hidden rounded-xl border border-border/80 bg-popover shadow-2xl">
            <div className="flex items-center justify-between px-3 py-2">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                Mention someone — or use a god command
              </span>
              <AtSign className="size-3.5 text-primary" />
            </div>
            <div className="max-h-60 overflow-y-auto p-1">
              {/* God commands — tag entire teams / the whole app */}
              {godCommands.map((c, i) => (
                <button
                  key={c.token}
                  onMouseEnter={() => setMentionIndex(i)}
                  onClick={() => insertGodCommand(c.token)}
                  className={cn(
                    "flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-left transition-colors",
                    mentionIndex === i ? "bg-accent" : "hover:bg-accent",
                  )}
                >
                  <div className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary/12 text-primary">
                    {c.icon}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="font-mono text-xs font-semibold text-primary">{c.token}</div>
                    <div className="truncate text-[11px] text-muted-foreground">{c.hint}</div>
                  </div>
                  {mentionIndex === i && <CornerDownLeft className="size-3.5 shrink-0 text-primary" />}
                </button>
              ))}
              <div className="px-2 pb-1 pt-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                People{mentionQuery ? ` matching “${mentionQuery}”` : " in SHINE"}
              </div>
              {filtered.length === 0 && (
                <div className="px-3 py-4 text-center text-xs text-muted-foreground">
                  {isHigherManagement(user)
                    ? "No people found — use @all or @allS to tag a whole team"
                    : "No people found — use @all to tag your whole team"}
                </div>
              )}
              {filtered.map((m, i) => {
                const idx = i + godCommands.length;
                return (
                  <button
                    key={m._id}
                    onMouseEnter={() => setMentionIndex(idx)}
                    onClick={() => insertMention(m)}
                    className={cn(
                      "flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-left transition-colors",
                      mentionIndex === idx ? "bg-accent" : "hover:bg-accent",
                    )}
                  >
                    <UserAvatar user={m} size="sm" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-xs font-medium">{m.name ?? "Member"}</span>
                        {m.employeeId && (
                          <span className="shrink-0 rounded border border-primary/20 bg-primary/10 px-1 py-px font-mono text-[9px] font-semibold text-primary">
                            {m.employeeId}
                          </span>
                        )}
                      </div>
                      <div className="truncate text-[11px] text-muted-foreground">
                        {m.email ?? m.designation ?? ""}
                      </div>
                    </div>
                    {mentionIndex === idx && <CornerDownLeft className="size-3.5 shrink-0 text-primary" />}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <Button
          variant="ghost"
          size="icon"
          className={cn("hidden size-9 shrink-0 hover:text-foreground sm:inline-flex", showFormat ? "bg-accent text-foreground" : "text-muted-foreground")}
          onClick={toggleFormat}
          title="Format"
          aria-label="Format"
          aria-pressed={showFormat}
        >
          <Type className="size-[18px]" />
        </Button>
        <EmojiPicker onPick={(e) => setText((t) => t + e)} />
        <Button
          variant="ghost"
          size="icon"
          className="order-2 size-9 shrink-0 text-muted-foreground hover:text-foreground sm:order-none"
          onClick={() => fileRef.current?.click()}
          title="Attach files"
          aria-label="Attach files"
        >
          <Paperclip className="size-[18px]" />
        </Button>
        <span className="order-2 sm:order-none">
          <StickerButton onPick={(e) => setText((t) => (t + e).trimStart())} />
        </span>
        {/* phones: polls live under "/" to keep the bar to one row */}
        <Button
          variant="ghost"
          size="icon"
          className="hidden size-9 shrink-0 text-muted-foreground hover:text-foreground sm:inline-flex"
          onClick={() => setPollOpen(true)}
          title="Create poll"
        >
          <BarChart3 className="size-[18px]" />
        </Button>

        <Textarea
          ref={boxRef}
          value={text}
          onChange={(e) => {
            let v = e.target.value;
            // a link typed by hand becomes a named link once a space follows it
            const at = e.target.selectionStart ?? v.length;
            const typed = v.slice(0, at).match(/(^|[\s(])(https?:\/\/[^\s<>"()[\]]+?)([.,!?;:'")\]]*)\s$/i);
            if (typed && v.length === text.length + 1 && typed[2].length > 11) {
              const url = typed[2], quick = linkName(url);
              const start = at - 1 - typed[3].length - url.length;
              v = v.slice(0, start) + `[${quick}](${url})` + v.slice(start + url.length);
              const caret = at + quick.length + 4;
              const box = e.target;
              requestAnimationFrame(() => box.setSelectionRange(caret, caret));
              nameLink(url, quick);
            }
            setText(v);
            analyzeText(v);
            onTyping(true);
            fireTyping();
          }}
          onPaste={(e) => {
            // Paste a screenshot / copied image straight into the chat (like
            // Google Chat / WhatsApp): grab image files from the clipboard and
            // upload them instead of dumping raw binary into the text box.
            let files: File[] = [];
            try {
              const items = e.clipboardData?.items ?? [];
              for (let i = 0; i < items.length; i++) {
                const item = items[i];
                if (item.kind === "file") {
                  const f = item.getAsFile();
                  if (f && f.type.startsWith("image/")) files.push(f);
                }
              }
            } catch {
              /* clipboard API unsupported */
            }
            if (files.length === 0 && e.clipboardData?.files) {
              files = Array.from(e.clipboardData.files).filter((f) => f.type.startsWith("image/"));
            }
            if (files.length > 0) {
              e.preventDefault();
              handleFiles(files);
              return;
            }
            // a pasted link becomes a named link: https://claude.ai → [Claude](https://claude.ai), shown as "Claude"
            const url = (e.clipboardData?.getData("text/plain") ?? "").trim();
            if (!/^https?:\/\/[^\s<>"()[\]]+$/i.test(url)) return;
            e.preventDefault();
            const box = e.currentTarget;
            const start = box.selectionStart ?? text.length;
            const end = box.selectionEnd ?? start;
            const picked = text.slice(start, end).trim().replace(/[[\]\n]/g, "");
            const quick = linkName(url);
            const link = `[${picked || quick}](${url})${picked ? "" : " "}`;
            if (!picked) nameLink(url, quick);
            const v = text.slice(0, start) + link + text.slice(end);
            setText(v);
            analyzeText(v);
            requestAnimationFrame(() => box.setSelectionRange(start + link.length, start + link.length));
          }}
          onKeyDown={(e) => {
            if (mentionOpen && mentionListLength > 0) {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setMentionIndex((i) => (i + 1) % mentionListLength);
                return;
              }
              if (e.key === "ArrowUp") {
                e.preventDefault();
                setMentionIndex((i) => (i - 1 + mentionListLength) % mentionListLength);
                return;
              }
              if (e.key === "Enter" || e.key === "Tab") {
                e.preventDefault();
                if (mentionIndex < godCommands.length) {
                  insertGodCommand(godCommands[mentionIndex].token);
                } else {
                  insertMention(filtered[mentionIndex - godCommands.length]);
                }
                return;
              }
              if (e.key === "Escape") {
                e.preventDefault();
                closePopovers();
                return;
              }
            }
            if (slashOpen && slashShown.length > 0) {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setSlashIndex((i) => (i + 1) % Math.max(slashShown.length, 1));
                return;
              }
              if (e.key === "ArrowUp") {
                e.preventDefault();
                setSlashIndex((i) => (i - 1 + slashShown.length) % Math.max(slashShown.length, 1));
                return;
              }
              if (e.key === "Enter" || e.key === "Tab") {
                e.preventDefault();
                insertSlash(slashIndex);
                return;
              }
              if (e.key === "Escape") {
                e.preventDefault();
                setSlashOpen(false);
                return;
              }
            }
            if ((e.ctrlKey || e.metaKey) && !e.altKey) {
              const k = e.key.toLowerCase();
              if (k === "b") { e.preventDefault(); wrap("**"); return; }
              if (k === "i") { e.preventDefault(); wrap("*"); return; }
              if (k === "k" && boxRef.current && boxRef.current.selectionStart !== boxRef.current.selectionEnd) { e.preventDefault(); e.stopPropagation(); addLink(); return; }
            }
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              handleSendText();
            }
          }}
          placeholder={
            editTarget
              ? "Edit message…"
              : "Message… @mention"
          }
          className="order-1 max-h-[120px] min-h-9 min-w-0 flex-1 resize-none border-0 bg-transparent px-1.5 py-2 text-base shadow-none focus-visible:bg-transparent focus-visible:ring-0 sm:order-none sm:max-h-32 sm:px-2.5 sm:text-sm"
          rows={1}
        />

        {text.trim() || editTarget ? (
          <Button
            size="icon"
            className="order-3 size-10 shrink-0 rounded-full sm:order-none"
            aria-label="Send"
            onClick={() => handleSendText()}
            disabled={sending || uploading !== null}
          >
            {sending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
          </Button>
        ) : recording ? (
          <Button
            size="icon"
            className="order-3 size-10 shrink-0 rounded-full bg-rose-500 text-white hover:bg-rose-500 sm:order-none"
            aria-label="Stop recording"
            onClick={stopRecording}
          >
            <Square className="size-4" />
          </Button>
        ) : (
          <Button
            size="icon"
            className="order-3 size-10 shrink-0 rounded-full bg-primary text-primary-foreground hover:bg-primary/90 sm:order-none sm:bg-transparent sm:text-muted-foreground sm:hover:bg-accent"
            aria-label="Record voice message"
            onClick={startRecording}
            title="Record voice message"
          >
            {uploading ? <Loader2 className="size-4 animate-spin" /> : <Mic className="size-4" />}
          </Button>
        )}
      </div>

      <PollDialog
        open={pollOpen}
        onOpenChange={setPollOpen}
        onSubmit={async (question, options) => {
          await createPoll({
            conversationId: conversationId as any,
            question,
            options,
          }).catch((e) => toast(e instanceof Error ? errorMessage(e) : "Poll failed"));
          setPollOpen(false);
        }}
      />
    </div>
  );
}

function CornerUpRightIcon() {
  return <AudioLines className="size-4" />;
}

function StickerButton({ onPick }: { onPick: (e: string) => void }) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="size-9 shrink-0 text-muted-foreground hover:text-foreground"
          title="Stickers"
        >
          <Sticker className="size-[18px]" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" side="top" className="w-64 p-3">
        <div className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
          Stickers
        </div>
        <div className="grid grid-cols-6 gap-1">
          {STICKERS.map((s) => (
            <button
              key={s}
              onClick={() => onPick(s)}
              className="rounded-lg p-1.5 text-xl transition-transform hover:scale-125 hover:bg-accent"
            >
              {s}
            </button>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}

function PollDialog({
  open,
  onOpenChange,
  onSubmit,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onSubmit: (question: string, options: string[]) => void;
}) {
  const [question, setQuestion] = useState("");
  const [options, setOptions] = useState(["", ""]);
  const busyRef = useRef(false);

  const submit = () => {
    const q = question.trim();
    const opts = options.map((o) => o.trim()).filter(Boolean);
    if (!q || opts.length < 2 || busyRef.current) return;
    busyRef.current = true;
    onSubmit(q, opts);
    setQuestion("");
    setOptions(["", ""]);
    busyRef.current = false;
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Create a poll</DialogTitle>
          <DialogDescription>Ask the conversation a question with up to 6 options.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <Input
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Question…"
            className="h-10"
          />
          {options.map((o, i) => (
            <div key={i} className="flex items-center gap-2">
              <Input
                value={o}
                onChange={(e) => setOptions((prev) => prev.map((v, j) => (j === i ? e.target.value : v)))}
                placeholder={`Option ${i + 1}`}
                className="h-9"
              />
              {options.length > 2 && (
                <Button
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => setOptions((prev) => prev.filter((_, j) => j !== i))}
                >
                  <X className="size-3.5" />
                </Button>
              )}
            </div>
          ))}
          {options.length < 6 && (
            <Button
              variant="outline"
              size="sm"
              className="w-full"
              onClick={() => setOptions((prev) => [...prev, ""])}
            >
              + Add option
            </Button>
          )}
        </div>
        <DialogFooter>
          <Button
            onClick={submit}
            disabled={!question.trim() || options.filter((o) => o.trim()).length < 2}
            className="bg-primary text-primary-foreground"
          >
            <BarChart3 className="size-4" /> Create poll
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
