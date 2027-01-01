import { useSoftQuery } from "@/hooks/use-soft-query";
import type { CSSProperties } from "react";
import { api } from "@/convex/_generated/api";
import { ConversationList, conversationTitle } from "@/components/chat/ConversationList";
import { GroupAvatar } from "@/components/chat/GroupAvatar";
import {
  MessageBubble,
  conversationName,
  type ChatMessage,
} from "@/components/chat/MessageBubble";
import { MessageComposer } from "@/components/chat/MessageComposer";
import { MentionContext } from "@/components/chat/MessageBubble";
import { UserAvatar } from "@/components/UserAvatar";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import { useAuth } from "@/hooks/use-auth";
import { displayName, formatBytes, formatDayLabel, isSameDay } from "@/lib/format";
import { effectiveStatus, isOnline, presenceDotClass, presenceLabel } from "@/lib/presence";
import { prepareAvatarImage, uploadFile } from "@/lib/upload";
import { cn } from "@/lib/utils";
import { toneFor } from "@/lib/tone";
import { CHAT_PAPERS, CHAT_THEMES, CHAT_TONES, paperClass, toneColor } from "@/lib/chatLook";
import { useMutation, useQuery } from "convex/react";
import { motion } from "framer-motion";
import {
  Mail,
  Briefcase,
  Building2,
  MapPin,
  Clock,
  IdCard,
  Copy,
  Search,
  BellOff,
  Bell,
  Link2,
  ArrowDown,
  Camera,
  Crown,
  FileText,
  Hash,
  Info,
  MoreVertical,
  Palette,
  Loader2,
  MessageSquarePlus,
  Mic,
  Pencil,
  Phone,
  Pin,
  Send,
  Shield,
  Users,
  Video,
  X,
  ArrowLeft,
  Trash2,
  Megaphone,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { toast } from "sonner";
import { errorMessage } from "@/lib/errors";

const PAGE_SIZE = 50;

export function ChatView({
  conversationId,
  onBack,
}: {
  conversationId: string;
  onBack?: () => void;
}) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const myId = user?._id ?? "";

  const detail = useQuery(api.conversations.detail, { conversationId: conversationId as any });
  const conversations = useQuery(api.conversations.list);
  const presenceAll = useSoftQuery(api.users.presenceAll);
  const typing = useQuery(api.conversations.typingIn, { conversationId: conversationId as any });
  const markRead = useMutation(api.conversations.markRead);
  const deleteChat = useMutation(api.conversations.deleteChat);
  const [deleteChatOpen, setDeleteChatOpen] = useState(false);
  const setLook = useMutation(api.conversations.setLook);
  const setMutedChat = useMutation(api.conversations.setMuted);
  const openDirect = useMutation(api.conversations.openDirectChat);
  const company = useQuery(api.users.directory);
  const [lookOpen, setLookOpen] = useState(false);
  const startCall = useMutation(api.calls.start);
  const meetNow = useMutation(api.meetings.meetNow);

  const [pages, setPages] = useState<ChatMessage[][]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const page = useQuery(api.messages.list, {
    conversationId: conversationId as any,
    cursor: cursor ?? undefined,
  });

  const [replyTo, setReplyTo] = useState<{ id: string; body: string; senderName: string } | null>(null);
  const [editTarget, setEditTarget] = useState<{ id: string; body: string } | null>(null);
  const [thread, setThread] = useState<ChatMessage | null>(null);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [preview, setPreview] = useState<{ url: string; name: string } | null>(null);
  const [forwardTarget, setForwardTarget] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; own: boolean } | null>(null);
  const [searchQ, setSearchQ] = useState("");
  const [searchHits, setSearchHits] = useState<ChatMessage[] | null>(null);

  const searchResults = useQuery(
    api.messages.searchInConversation,
    searchQ.trim().length >= 2 ? { conversationId: conversationId as any, query: searchQ } : "skip",
  );

  const scrollRef = useRef<HTMLDivElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const stickToBottom = useRef(true);

  const deleteForEveryone = useMutation(api.messages.deleteForEveryone);
  const deleteForMe = useMutation(api.messages.deleteForMe);
  const forward = useMutation(api.messages.forward);
  const send = useMutation(api.messages.send);
  const generateUploadUrl = useMutation(api.files.generateUploadUrl);
  const setConversationAvatar = useMutation(api.conversations.setConversationAvatar);
  const setMemberRole = useMutation(api.conversations.setMemberRole);
  const updateGroupPolicy = useMutation(api.conversations.updateGroupPolicy);
  const renameConversation = useMutation(api.conversations.renameConversation);

  const [avatarBusy, setAvatarBusy] = useState(false);
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const [renaming, setRenaming] = useState(false);
  const [renameValue, setRenameValue] = useState("");

  // reset on conversation change
  useEffect(() => {
    setPages([]);
    setCursor(null);
    setHasMore(true);
    setReplyTo(null);
    setEditTarget(null);
    setThread(null);
    setSearchQ("");
    setSearchHits(null);
    stickToBottom.current = true;
  }, [conversationId]);

  // accumulate pages
  useEffect(() => {
    if (!page) return;
    if (cursor === null) {
      setPages([page.messages as ChatMessage[]]);
      setHasMore(page.hasMore);
    } else {
      setPages((prev) => [page.messages as ChatMessage[], ...prev]);
      setHasMore(page.hasMore);
    }
    setLoadingMore(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page]);

  // mark read when new messages arrive
  useEffect(() => {
    if (!pages.length || !conversationId) return;
    const newest = pages[pages.length - 1];
    const last = newest[newest.length - 1];
    if (last && last.senderId !== myId) {
      markRead({ conversationId: conversationId as any }).catch(() => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pages, conversationId, myId]);

  // scroll handling
  useEffect(() => {
    const el = scrollRef.current;
    if (el && stickToBottom.current) {
      el.scrollTop = el.scrollHeight;
    }
  }, [pages, thread]);

  const onScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 150;
    if (el.scrollTop < 120 && hasMore && !loadingMore) {
      setLoadingMore(true);
      setCursor(page?.nextCursor ?? null);
    }
  };

  const messages = useMemo(() => pages.flat(), [pages]);

  // typing map for the list side
  const presenceMap = useMemo(() => {
    const map: Record<string, NonNullable<typeof presenceAll>[number]> = {};
    for (const p of presenceAll ?? []) map[p.userId] = p;
    return map;
  }, [presenceAll]);

  const typingMap = useMemo(() => {
    const map: Record<string, { _id: string; name?: string | null }[]> = {};
    if (typing && typing.length > 0) map[conversationId] = typing;
    return map;
  }, [typing, conversationId]);

  const handleReply = useCallback((msg: ChatMessage) => {
    setReplyTo({
      id: msg._id,
      body: msg.body || "📎 Attachment",
      senderName: msg.sender?.name ?? "Someone",
    });
  }, []);

  // custom events: forward & delete
  useEffect(() => {
    const onForward = (e: Event) => {
      const id = (e as CustomEvent).detail as string;
      setForwardTarget(id);
    };
    const onDelete = (e: Event) => {
      setDeleteTarget((e as CustomEvent).detail as { id: string; own: boolean });
    };
    window.addEventListener("shine-forward", onForward);
    window.addEventListener("shine-delete", onDelete);
    return () => {
      window.removeEventListener("shine-forward", onForward);
      window.removeEventListener("shine-delete", onDelete);
    };
  }, []);

  const canDeleteForEveryone = user?.role === "super_admin" || user?.role === "admin";

  const conversation = detail?.conversation;
  // your newest message: in a group it shows who has read it
  // channels, as in Teams: replies live in their post's thread, not in the channel itself
  const mainMessages = useMemo(() => (conversation?.kind === "channel" ? messages.filter((m) => !m.parentId) : messages), [messages, conversation?.kind]);
  const lastOwnId = [...mainMessages].reverse().find((m) => isOwn(m, myId) && m.kind !== "system")?._id;
  const members = detail?.members ?? [];
  const other = conversation?.kind === "chat" && conversation.chatType === "direct"
    ? members.find((m) => m._id !== myId)
    : null;
  const otherPresence = other ? presenceMap[other._id] : null;
  const isChannel = conversation?.kind === "channel";

  const myRole = detail?.myRole;
  const look = (detail as { look?: { tone?: string; paper?: string } | null } | null | undefined)?.look;
  const changeLook = (change: { tone?: string | null; paper?: string | null }) => {
    setLook({ conversationId: conversationId as any, ...change }).catch((e) => toast.error(errorMessage(e)));
  };
  const isGroupAdmin = myRole === "owner" || myRole === "admin";
  const isGroup = conversation?.kind === "chat" && conversation.chatType === "group";

  const handleAvatarPick = async (file: File | undefined) => {
    if (!file || avatarBusy) return;
    setAvatarBusy(true);
    try {
      const ready = await prepareAvatarImage(file);
      const up = await uploadFile(ready, () => generateUploadUrl());
      await setConversationAvatar({
        conversationId: conversationId as any,
        storageId: up.storageId,
        url: up.url,
      });
      toast.success("Group photo updated");
    } catch (e) {
      toast.error(e instanceof Error ? errorMessage(e) : "Photo upload failed");
    } finally {
      setAvatarBusy(false);
    }
  };

  const canEditPhoto =
    (isGroup && isGroupAdmin) ||
    (isChannel && isGroupAdmin) ||
    (conversation?.policies as any)?.whoCanEditInfo === "everyone";

  const handlePromote = async (uid: string) => {
    try {
      await setMemberRole({ conversationId: conversationId as any, userId: uid as any, role: "admin" });
      toast.success("Promoted to group admin");
    } catch (e) {
      toast.error(e instanceof Error ? errorMessage(e) : "Promotion failed");
    }
  };
  const handleDemote = async (uid: string) => {
    try {
      await setMemberRole({ conversationId: conversationId as any, userId: uid as any, role: "member" });
      toast.success("Admin rights removed");
    } catch (e) {
      toast.error(e instanceof Error ? errorMessage(e) : "Demotion failed");
    }
  };

  const handleRename = async () => {
    if (!renameValue.trim() || !conversation) return;
    try {
      await renameConversation({
        conversationId: conversationId as any,
        name: renameValue.trim(),
      });
      setRenaming(false);
      toast.success("Renamed");
    } catch (e) {
      toast.error(e instanceof Error ? errorMessage(e) : "Rename failed");
    }
  };

  const typingNames = (typing ?? []).filter((t) => t._id !== myId).map((t) => t.name ?? "Someone");
  const statusLine = typingNames.length
    ? `${typingNames.join(", ")} typing…`
    : other?.source === "joi"
      ? `AI · ${other.customStatus || "Joi is an AI. It can make mistakes."}`
      : other
      ? // like Gmail's dot plus WhatsApp's status line: "Active · 📅 In a meeting"
        [
          isOnline(otherPresence)
            ? presenceLabel(otherPresence)
            : (() => {
                // the presence row has the exact last beat; lastSeen on the profile is only kept to 10 minutes
                const at = Math.max(other?.lastSeen ?? 0, (otherPresence as { updatedAt?: number } | null)?.updatedAt ?? 0);
                return `Last seen ${at ? new Date(at).toLocaleString() : "recently"}`;
              })(),
          otherPresence?.customStatus || other.customStatus,
        ]
          .filter(Boolean)
          .join(" · ")
      : isChannel
        ? `${members.length} ${members.length === 1 ? "member" : "members"}`
        : "";

  const handleCall = (kind: "audio" | "video") => {
    if (conversation?.kind !== "chat" || conversation.chatType !== "direct") {
      // groups and channels: Meet now, as in Teams (everyone here is invited, the Join link goes in the chat)
      meetNow({ conversationId: conversationId as any, video: kind === "video" })
        .then((meetingId) => navigate(`/app/meetings/${meetingId}`))
        .catch((e) => toast(e instanceof Error ? errorMessage(e) : "Couldn't start the meeting"));
      return;
    }
    startCall({ conversationId: conversationId as any, kind })
      .then(() => toast(kind === "video" ? "Calling…" : "Calling…"))
      .catch((e) => toast(e instanceof Error ? errorMessage(e) : "Call failed"));
  };

  const handleSendThreadReply = async (body: string) => {
    if (!thread) return;
    await send({
      conversationId: conversationId as any,
      body,
      kind: "text",
      parentId: thread._id as any,
    }).catch(() => {});
  };

  const threadReplies = useMemo(
    () => messages.filter((m) => m.parentId === thread?._id && !m.deleted),
    [messages, thread],
  );

  // ---- render --------------------------------------------------------------

  // @mentions in messages: people in this chat or the company; tapping one opens (or starts) your chat with them
  const mentionValue = useMemo(() => {
    const seen = new Map<string, { _id: string; name?: string | null }>();
    for (const p of [...members, ...((company ?? []) as { _id: string; name?: string | null }[])]) if (p && !seen.has(p._id)) seen.set(p._id, p);
    return {
      people: [...seen.values()],
      myId,
      open: (userId: string) => {
        if (other && userId === other._id) return;   // already here
        openDirect({ userId: userId as any })
          .then((id) => navigate(`/app/chats/${id}`))
          .catch((e) => toast.error(errorMessage(e)));
      },
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [members, company, myId, other?._id]);

  if (!conversation) {
    return (
      <div className="grid h-full place-items-center text-sm text-muted-foreground">
        <Loader2 className="size-5 animate-spin" />
      </div>
    );
  }

  return (
    <div
      className="flex h-full min-w-0"
      style={{ "--t": toneColor(look) ?? toneFor(other?._id ?? conversation._id, conversation.kind) } as CSSProperties}
    >
      {/* MAIN THREAD */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* header: a band in the chat's colour, like an opened Dejoiy Mail card */}
        <div className="flex h-16 shrink-0 items-center justify-between gap-3 border-b-2 border-[var(--sticker-border)] bg-[color-mix(in_oklch,var(--t)_22%,var(--card))] px-4">
          <div className="flex min-w-0 items-center gap-3">
            {onBack && (
              <Button variant="ghost" size="icon-sm" onClick={onBack} className="lg:hidden" aria-label="Back to chats">
                <ArrowLeft className="size-5" />
              </Button>
            )}
            {isGroup || isChannel ? (
              <GroupAvatar
                image={conversation.image}
                name={conversation.name}
                isChannel={isChannel}
                size="md"
                editable={canEditPhoto}
                onPick={() => avatarInputRef.current?.click()}
              />
            ) : (
              // like any messenger: tap the person to see who they are
              <button type="button" onClick={() => setDetailsOpen(true)} aria-label="Contact info" className="shrink-0 rounded-full">
                <UserAvatar
                  user={other ?? undefined}
                  presence={otherPresence}
                  size="md"
                  showStatus={!!other}
                />
              </button>
            )}
            <input
              ref={avatarInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                handleAvatarPick(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                {renaming ? (
                  <form
                    onSubmit={(e) => { e.preventDefault(); handleRename(); }}
                    className="flex items-center gap-1.5"
                  >
                    <Input
                      autoFocus
                      value={renameValue}
                      onChange={(e) => setRenameValue(e.target.value)}
                      onBlur={() => { if (!renameValue.trim()) setRenaming(false); }}
                      className="h-7 w-48 text-sm font-semibold"
                      maxLength={100}
                    />
                    <Button size="sm" type="submit" className="h-7 px-2 text-xs" disabled={!renameValue.trim()}>Save</Button>
                    <Button size="sm" variant="ghost" type="button" className="h-7 px-2 text-xs" onClick={() => setRenaming(false)}>Cancel</Button>
                  </form>
                ) : (
                  <span
                    className={cn(
                      "truncate text-sm font-semibold",
                      ((isGroup || isChannel) && isGroupAdmin || other) && "cursor-pointer hover:text-primary transition-colors",
                    )}
                    onClick={() => {
                      if (other) setDetailsOpen(true);
                      else if ((isGroup || isChannel) && isGroupAdmin) {
                        setRenameValue(conversation.name);
                        setRenaming(true);
                      }
                    }}
                    title={(isGroup || isChannel) && isGroupAdmin ? "Click to rename" : undefined}
                  >
                    {conversationName(conversation, members, myId)}
                  </span>
                )}
                {conversation.channelKind && conversation.channelKind !== "channel" && (
                  <Badge className="bg-primary/10 text-primary hover:bg-primary/15">
                    {conversation.channelKind}
                  </Badge>
                )}
              </div>
              <div className="flex min-w-0 items-center gap-1 text-[12px] text-muted-foreground">
                {typingNames.length > 0 ? (
                  <span className="truncate text-primary">● {statusLine}</span>
                ) : otherPresence && isOnline(otherPresence) ? (
                  <>
                    <span className={cn("size-1.5 shrink-0 rounded-full", presenceDotClass(otherPresence))} />
                    <span className="truncate">{statusLine}</span>
                  </>
                ) : (
                  <span className="truncate">{statusLine}</span>
                )}
              </div>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <Button variant="ghost" size="icon" className="size-9 text-muted-foreground" title="Audio call" onClick={() => handleCall("audio")}>
              <Phone className="size-4" />
            </Button>
            <Button variant="ghost" size="icon" className="size-9 text-muted-foreground" title="Video call" onClick={() => handleCall("video")}>
              <Video className="size-4" />
            </Button>
            {/* everything that is not a call lives in one menu, so a slip of the thumb never lands on Delete */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" className={cn("size-9", detailsOpen ? "text-primary" : "text-muted-foreground")} title="More" aria-label="More chat options">
                  <MoreVertical className="size-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-52">
                <DropdownMenuItem onSelect={() => setDetailsOpen((v) => !v)}>
                  <Info className="size-4" /> {detailsOpen ? "Hide chat info" : "Chat info and search"}
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => setLookOpen(true)}>
                  <Palette className="size-4" /> Chat theme
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem className="text-destructive focus:text-destructive" onSelect={() => setDeleteChatOpen(true)}>
                  <Trash2 className="size-4" /> Delete chat
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>

        {/* search banner */}
        {searchQ.trim().length >= 2 && (
          <div className="flex items-center gap-2 border-b border-border/70 bg-accent px-4 py-2 text-xs">
            <span className="text-muted-foreground">
              {searchHits ? `${searchHits.length} results` : "Searching…"}
            </span>
            <Button
              variant="ghost"
              size="sm"
              className="h-6 text-xs"
              onClick={() => {
                setSearchQ("");
                setSearchHits(null);
              }}
            >
              Clear
            </Button>
          </div>
        )}

        {/* the group's topic and announcement (/topic, /announce), as in Rocket.Chat */}
        <ChatNotice key={String(conversationId)} topic={conversation?.description} announcement={conversation?.announcement} chatId={String(conversationId)} />

        {/* messages */}
        <div ref={scrollRef} onScroll={onScroll} className={cn(paperClass(look), "min-h-0 flex-1 overflow-y-auto py-4")}>
          {loadingMore && (
            <div className="flex justify-center py-2">
              <Loader2 className="size-4 animate-spin text-muted-foreground" />
            </div>
          )}
          <MentionContext.Provider value={mentionValue}>
          {mainMessages.map((msg, i) => {
            const prev = mainMessages[i - 1];
            const showDay = !prev || !isSameDay(prev.createdAt, msg.createdAt);
            // one to one, the name is already at the top of the chat: only groups and channels say who is speaking
            const showHeader =
              !other && !isOwn(msg, myId) && (showDay || !prev || prev.senderId !== msg.senderId || prev.kind === "system");
            return (
              <div key={msg._id}>
                {showDay && (
                  <div className="my-4 flex justify-center">
                    <span className="rounded-full bg-accent px-3 py-1 text-[10px] font-medium text-muted-foreground">
                      {formatDayLabel(msg.createdAt)}
                    </span>
                  </div>
                )}
                <MessageBubble
                  message={msg}
                  isOwn={isOwn(msg, myId)}
                  showHeader={showHeader}
                  conversationKind={conversation.kind}
                  onReply={handleReply}
                  onThreadOpen={setThread}
                  onEdit={(m) => setEditTarget({ id: m._id, body: m.body })}
                  onPreview={(url, name) => setPreview({ url, name })}
                />
                {!other && msg._id === lastOwnId && <SeenBy at={msg.createdAt} members={(detail?.members ?? []) as any} myId={myId} />}
              </div>
            );
          })}
          </MentionContext.Provider>
          <div ref={bottomRef} className="h-2" />
        </div>

        {/* composer */}
        <MessageComposer
          conversationId={conversationId}
          onTyping={() => {}}
          replyTo={replyTo}
          onCancelReply={() => setReplyTo(null)}
          editTarget={editTarget}
          onCancelEdit={() => {
            setEditTarget(null);
          }}
          members={members as any}
        />
      </div>

      {/* THREAD PANEL */}
      {thread && (
        <motion.aside
          initial={{ x: 320 }}
          animate={{ x: 0 }}
          transition={{ type: "spring", damping: 30, stiffness: 300 }}
          // phones: the thread covers the chat (back with the cross); computers: beside it
          className="fixed inset-0 z-50 flex w-full shrink-0 flex-col bg-card pb-[env(safe-area-inset-bottom)] md:static md:z-auto md:w-80 md:border-l md:border-border/70 md:pb-0"
        >
          <div className="flex items-center justify-between border-b border-border/70 px-4 py-3">
            <span className="text-sm font-semibold">Thread</span>
            <Button variant="ghost" size="icon-sm" onClick={() => setThread(null)} aria-label="Close thread">
              <X className="size-4" />
            </Button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto p-3">
            <MessageBubble
              message={messages.find((m) => m._id === thread._id) ?? thread}
              isOwn={isOwn(thread, myId)}
              showHeader
              conversationKind={conversation.kind}
              onReply={handleReply}
              onThreadOpen={() => {}}
              onEdit={(m) => setEditTarget({ id: m._id, body: m.body })}
              onPreview={(url, name) => setPreview({ url, name })}
            />
            <Separator className="my-3" />
            <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              {threadReplies.length} repl{threadReplies.length === 1 ? "y" : "ies"}
            </div>
            {threadReplies.map((m) => (
              <MessageBubble
                key={m._id}
                // inside the thread every reply answers the post above: no quote of it on each one
                message={{ ...m, replyTo: undefined, parentId: undefined }}
                isOwn={isOwn(m, myId)}
                showHeader
                conversationKind={conversation.kind}
                onReply={handleReply}
                onThreadOpen={() => {}}
                onEdit={(e) => setEditTarget({ id: e._id, body: e.body })}
                onPreview={(url, name) => setPreview({ url, name })}
              />
            ))}
          </div>
          <div className="border-t border-border/70 p-3">
            <ThreadComposer onSend={handleSendThreadReply} />
          </div>
        </motion.aside>
      )}

      {/* DETAILS PANEL */}
      {detailsOpen && (
        <motion.aside
          initial={{ x: 320 }}
          animate={{ x: 0 }}
          transition={{ type: "spring", damping: 30, stiffness: 300 }}
          className="fixed inset-0 z-50 flex w-full shrink-0 flex-col overflow-y-auto bg-card lg:static lg:z-auto lg:w-80 lg:border-l lg:border-border/70"
        >
          <div className="sticky top-0 z-10 flex items-center justify-between border-b border-border/70 bg-card px-4 py-3">
            <span className="text-sm font-semibold">{other ? "Contact info" : isChannel ? "Channel info" : "Group info"}</span>
            <Button variant="ghost" size="icon-sm" onClick={() => setDetailsOpen(false)} aria-label="Close">
              <X className="size-4" />
            </Button>
          </div>
          <div className="space-y-6 p-4">
            {other && (
              <ContactInfo
                person={other}
                status={statusLine}
                muted={!!members.find((m) => m._id === myId)?.isMuted}
                onCall={handleCall}
                onSearch={() => {
                  const box = document.getElementById("chat-search");
                  box?.scrollIntoView({ block: "center", behavior: "smooth" });
                  box?.focus({ preventScroll: true });
                }}
                onMute={(muted) => setMutedChat({ conversationId: conversationId as any, muted }).catch((e) => toast.error(errorMessage(e)))}
                onTheme={() => setLookOpen(true)}
                onDelete={() => setDeleteChatOpen(true)}
              />
            )}
            {(isGroup || isChannel) && (
              <>
              <section>
                <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  <Camera className="size-3.5" /> Group photo
                </div>
                <div className="flex items-center gap-3">
                  <GroupAvatar
                    image={conversation.image}
                    name={conversation.name}
                    isChannel={isChannel}
                    size="lg"
                  />
                  <div className="flex flex-col gap-1.5">
                    <button
                      className="flex items-center gap-1.5 rounded-lg bg-accent px-2.5 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-accent disabled:opacity-50"
                      disabled={avatarBusy}
                      onClick={() => avatarInputRef.current?.click()}
                    >
                      <Camera className="size-3.5" />
                      {avatarBusy ? "Uploading…" : conversation.image ? "Change photo" : "Set photo"}
                    </button>
                    {conversation.image && (
                      <button
                        className="rounded-lg px-2.5 py-1.5 text-left text-xs text-rose-400 transition-colors hover:bg-rose-500/10"
                        onClick={async () => {
                          try {
                            await setConversationAvatar({ conversationId: conversationId as any, clear: true });
                            toast.success("Photo removed");
                          } catch (e) {
                            toast.error(e instanceof Error ? errorMessage(e) : "Failed");
                          }
                        }}
                      >
                        Remove photo
                      </button>
                    )}
                    {!canEditPhoto && (
                      <span className="max-w-40 text-[10px] leading-snug text-muted-foreground">
                        Only group admins can change the photo
                      </span>
                    )}
                  </div>
                </div>
              </section>

              {isGroupAdmin && (
                <section>
                  <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    <Pencil className="size-3.5" /> Rename
                  </div>
                  {renaming ? (
                    <form onSubmit={(e) => { e.preventDefault(); handleRename(); }} className="flex items-center gap-1.5">
                      <Input
                        autoFocus
                        value={renameValue}
                        onChange={(e) => setRenameValue(e.target.value)}
                        className="h-8 text-xs"
                        maxLength={100}
                      />
                      <Button size="sm" type="submit" className="h-8 px-2 text-xs" disabled={!renameValue.trim()}>Save</Button>
                      <Button size="sm" variant="ghost" type="button" className="h-8 px-2 text-xs" onClick={() => setRenaming(false)}>Cancel</Button>
                    </form>
                  ) : (
                    <button
                      onClick={() => { setRenameValue(conversation.name); setRenaming(true); }}
                      className="w-full rounded-lg bg-accent px-2.5 py-2 text-left text-xs font-medium text-foreground transition-colors hover:bg-accent"
                    >
                      {conversation.name}
                    </button>
                  )}
                </section>
              )}
              </>
            )}

            <section>
              <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                <Users className="size-3.5" /> Members · {members.length}
              </div>
              <div className="space-y-2">
                {members.map((m) => {
                  const p = presenceMap[m._id];
                  const online = isOnline(p);
                  const mRole = (m as any).role;
                  const canManage =
                    isGroup && isGroupAdmin && m._id !== myId && mRole !== "owner";
                  const canDemote = canManage && mRole === "admin" && myRole === "owner";
                  return (
                    <div
                      key={m._id}
                      className="group flex w-full items-center gap-2.5 rounded-xl p-1.5 text-left transition-colors hover:bg-accent"
                    >
                      <button
                        className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                        onClick={() => navigate(`/app/chats?new=${m._id}`)}
                      >
                        <UserAvatar user={m} presence={p} size="sm" showStatus />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate text-sm">{displayName(m)}</span>
                            {mRole === "owner" && (
                              <Crown className="size-3 shrink-0 text-amber-400" />
                            )}
                            {mRole === "admin" && (
                              <Shield className="size-3 shrink-0 text-primary" />
                            )}
                          </div>
                          <div className="text-[11px] text-muted-foreground">
                            {mRole === "owner"
                              ? "Creator"
                              : mRole === "admin"
                                ? "Admin"
                                : m.designation || m.department || (online ? "Online" : "Offline")}
                          </div>
                        </div>
                        {m._id === myId && <Badge className="bg-accent text-muted-foreground">You</Badge>}
                      </button>
                      {canManage && mRole === "member" && (
                        <button
                          className="shrink-0 rounded-lg border border-primary/30 bg-primary/10 px-2 py-1 text-[10px] font-medium text-primary opacity-0 transition-opacity hover:bg-primary/20 group-hover:opacity-100"
                          onClick={() => handlePromote(m._id)}
                        >
                          Make admin
                        </button>
                      )}
                      {canDemote && (
                        <button
                          className="shrink-0 rounded-lg border border-border px-2 py-1 text-[10px] font-medium text-muted-foreground opacity-0 transition-opacity hover:bg-accent group-hover:opacity-100"
                          title="Only the creator can remove an admin"
                          onClick={() => handleDemote(m._id)}
                        >
                          Remove admin
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
              {isGroup && isGroupAdmin && (
                <p className="mt-2 text-[10px] text-muted-foreground">
                  Hover a member to promote them to admin. Admins can manage members and
                  group settings — only the creator can remove an admin.
                </p>
              )}
            </section>

            {isGroup && isGroupAdmin && (
              <section>
                <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  <Shield className="size-3.5" /> Group policies
                </div>
                <div className="space-y-2">
                  <PolicyRow
                    label="Who can send messages"
                    value={((conversation.policies as any)?.whoCanSend ?? "everyone") as string}
                    onChange={async (val) => {
                      await updateGroupPolicy({
                        conversationId: conversationId as any,
                        policies: { whoCanSend: val as "everyone" | "admins" },
                      }).catch((e) => toast.error(e instanceof Error ? errorMessage(e) : "Failed"));
                    }}
                  />
                  <PolicyRow
                    label="Who can manage members"
                    value={((conversation.policies as any)?.whoCanManageMembers ?? "admins") as string}
                    onChange={async (val) => {
                      await updateGroupPolicy({
                        conversationId: conversationId as any,
                        policies: { whoCanManageMembers: val as "everyone" | "admins" },
                      }).catch((e) => toast.error(e instanceof Error ? errorMessage(e) : "Failed"));
                    }}
                  />
                  <PolicyRow
                    label="Who can edit group info"
                    value={((conversation.policies as any)?.whoCanEditInfo ?? "admins") as string}
                    onChange={async (val) => {
                      await updateGroupPolicy({
                        conversationId: conversationId as any,
                        policies: { whoCanEditInfo: val as "everyone" | "admins" },
                      }).catch((e) => toast.error(e instanceof Error ? errorMessage(e) : "Failed"));
                    }}
                  />
                </div>
              </section>
            )}

            <section>
              <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                <Pin className="size-3.5" /> Pinned · {(detail?.pinnedMessages ?? []).length}
              </div>
              {(!detail?.pinnedMessages || detail.pinnedMessages.length === 0) && (
                <p className="text-xs text-muted-foreground">Nothing pinned yet. Hover a message and hit the pin icon.</p>
              )}
              <div className="space-y-2">
                {(detail?.pinnedMessages ?? [])
                  .filter((p): p is NonNullable<typeof p> => !!p)
                  .map((p) => (
                    <div key={p._id} className="rounded-xl border border-border/70 bg-card p-2.5">
                      <p className="line-clamp-2 text-xs">{p.body || "📎 Attachment"}</p>
                      <div className="mt-1 text-[10px] text-muted-foreground">
                        {p.sender ? displayName(p.sender) : "Unknown"} · pinned
                      </div>
                    </div>
                  ))}
              </div>
            </section>

            <section>
              <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                <FileText className="size-3.5" /> Shared files · {(detail?.files ?? []).length}
              </div>
              <div className="space-y-2">
                {detail?.files.map((f) => (
                  <a
                    key={f._id}
                    href={f.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-2.5 rounded-xl border border-border/70 bg-card p-2 transition-colors hover:border-primary/40"
                  >
                    <div className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary/12 text-primary">
                      <FileText className="size-3.5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-xs font-medium">{f.name}</div>
                      <div className="text-[10px] text-muted-foreground">{formatBytes(f.size)}</div>
                    </div>
                  </a>
                ))}
              </div>
            </section>

            <section>
              <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Search in conversation
              </div>
              <Input
                value={searchQ}
                onChange={(e) => {
                  setSearchQ(e.target.value);
                  setSearchHits((searchResults as unknown as ChatMessage[] | null | undefined) ?? null);
                }}
                id="chat-search"
                placeholder="Type to search…"
                className="h-9 text-sm"
              />
              {searchHits && searchHits.length > 0 && (
                <div className="mt-2 space-y-1.5">
                  {searchHits.slice(0, 6).map((h) => (
                    <button
                      key={h._id}
                      className="w-full rounded-lg bg-accent p-2 text-left text-xs transition-colors hover:bg-accent"
                      onClick={() => setSearchQ("")}
                    >
                      <span className="font-medium">{h.sender ? displayName(h.sender) : "Unknown"}: </span>
                      <span className="text-muted-foreground">{h.body}</span>
                    </button>
                  ))}
                </div>
              )}
            </section>
          </div>
        </motion.aside>
      )}

      {/* IMAGE PREVIEW */}
      <Dialog open={!!preview} onOpenChange={(v) => !v && setPreview(null)}>
        <DialogContent className="max-w-3xl border-0 bg-black/90 p-2">
          {preview && (
            <img src={preview.url} alt={preview.name} className="max-h-[80vh] w-full rounded-xl object-contain" />
          )}
        </DialogContent>
      </Dialog>

      {/* FORWARD DIALOG */}
      <Dialog open={!!forwardTarget} onOpenChange={(v) => !v && setForwardTarget(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Forward message</DialogTitle>
            <DialogDescription>Choose a conversation to forward this message to.</DialogDescription>
          </DialogHeader>
          <div className="max-h-72 space-y-1 overflow-y-auto">
            {(conversations ?? [])
              .filter((c) => c.conversation._id !== conversationId)
              .map((c) => (
                <button
                  key={c.conversation._id}
                  className="flex w-full items-center gap-3 rounded-xl p-2 text-left transition-colors hover:bg-accent"
                  onClick={async () => {
                    if (forwardTarget) {
                      await forward({
                        messageId: forwardTarget as any,
                        toConversationId: c.conversation._id as any,
                      }).catch((e) => toast(e instanceof Error ? errorMessage(e) : "Forward failed"));
                      toast("Message forwarded");
                    }
                    setForwardTarget(null);
                  }}
                >
                  {c.conversation.kind === "channel" ? (
                    <div className="grid size-9 place-items-center rounded-lg bg-primary/12 text-primary">
                      <Hash className="size-4" />
                    </div>
                  ) : (
                    <UserAvatar
                      user={c.members.find((m) => m._id !== myId) ?? undefined}
                      presence={presenceMap[(c.members.find((m) => m._id !== myId) ?? { _id: "" })._id]}
                      size="md"
                    />
                  )}
                  <span className="truncate text-sm font-medium">
                    {conversationTitle(c as any, myId)}
                  </span>
                </button>
              ))}
            {(!conversations || conversations.length <= 1) && (
              <p className="py-6 text-center text-sm text-muted-foreground">
                No other conversations yet.
              </p>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* DELETE CHAT */}
      {/* this chat's own look: only the person choosing sees it */}
      <Dialog open={lookOpen} onOpenChange={setLookOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>Chat theme</DialogTitle>
            <DialogDescription>For this chat only, and only for you. Other chats and other people keep their own.</DialogDescription>
          </DialogHeader>
          <div className="-mx-1 max-h-[60dvh] space-y-5 overflow-y-auto px-1 pb-1">
            <fieldset>
              <legend className="mb-2 text-sm font-semibold">Themes</legend>
              <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-5" role="radiogroup" aria-label="Chat theme">
                {CHAT_THEMES.map((theme) => {
                  const on = look?.tone === theme.tone && (look?.paper ?? "dots") === theme.paper;
                  const color = CHAT_TONES.find((x) => x.id === theme.tone)!.color;
                  return (
                    <button
                      key={theme.id}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      onClick={() => changeLook({ tone: theme.tone, paper: theme.paper })}
                      className={cn("overflow-hidden rounded-xl border-2 text-left transition-transform active:scale-95", on ? "border-foreground" : "border-border")}
                    >
                      <span className={cn("chat-paper chat-paper-" + theme.paper, "flex h-20 flex-col justify-center gap-1.5 bg-background px-2")} style={{ "--t": color } as CSSProperties}>
                        <span className="h-3.5 w-9 rounded-full border border-border bg-card" />
                        <span className="h-3.5 w-11 self-end rounded-full border border-[var(--sticker-border)]" style={{ background: `color-mix(in oklch, ${color} 55%, var(--card))` }} />
                      </span>
                      <span className="block truncate px-1.5 py-1 text-[11px] font-semibold">{theme.label}</span>
                    </button>
                  );
                })}
              </div>
            </fieldset>
            <fieldset>
              <legend className="mb-2 text-sm font-semibold">Bubble colour</legend>
              <div className="grid grid-cols-6 gap-2.5 sm:grid-cols-9" role="radiogroup" aria-label="Chat colour">
                {CHAT_TONES.map((tone) => (
                  <button
                    key={tone.id}
                    type="button"
                    role="radio"
                    aria-checked={look?.tone === tone.id}
                    aria-label={tone.label}
                    title={tone.label}
                    onClick={() => changeLook({ tone: tone.id })}
                    className={cn("aspect-square w-full max-w-11 justify-self-center rounded-full border-2 transition-transform active:scale-95", look?.tone === tone.id ? "border-foreground ring-2 ring-foreground ring-offset-2 ring-offset-background" : "border-[var(--sticker-border)]")}
                    style={{ background: tone.color }}
                  />
                ))}
              </div>
            </fieldset>
            <fieldset>
              <legend className="mb-2 text-sm font-semibold">Background</legend>
              <div className="grid grid-cols-4 gap-2.5" role="radiogroup" aria-label="Chat background">
                {CHAT_PAPERS.map((paper) => {
                  const on = (look?.paper ?? "dots") === paper.id;
                  return (
                    <button
                      key={paper.id}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      onClick={() => changeLook({ paper: paper.id })}
                      className={cn("overflow-hidden rounded-xl border-2 text-left transition-transform active:scale-95", on ? "border-foreground" : "border-border")}
                    >
                      <span className={cn("chat-paper chat-paper-" + paper.id, "block h-14 bg-background")} style={{ "--t": toneColor(look) ?? "var(--gold)" } as CSSProperties} />
                      <span className="block truncate px-1.5 py-1 text-[11px] font-semibold">{paper.label}</span>
                    </button>
                  );
                })}
              </div>
            </fieldset>
          </div>
          <div className="mt-2 flex justify-between gap-2">
            <Button variant="ghost" onClick={() => changeLook({ tone: null, paper: null })} disabled={!look?.tone && !look?.paper}>
              Back to default
            </Button>
            <Button onClick={() => setLookOpen(false)}>Done</Button>
          </div>
        </DialogContent>
      </Dialog>

      <AlertDialog open={deleteChatOpen} onOpenChange={setDeleteChatOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this chat?</AlertDialogTitle>
            <AlertDialogDescription>
              Its messages disappear from your view and the chat leaves your list until someone writes in it again. Other people keep their copy.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-white hover:bg-destructive/90"
              onClick={async () => {
                try {
                  await deleteChat({ conversationId: conversationId as any });
                  toast.success("Chat deleted");
                  if (onBack) onBack();
                  else navigate("/app/chats");
                } catch (e) {
                  toast.error(e instanceof Error ? errorMessage(e) : "Could not delete the chat");
                }
              }}
            >
              Delete chat
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* DELETE DIALOG */}
      <AlertDialog open={!!deleteTarget} onOpenChange={(v) => !v && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete message</AlertDialogTitle>
            <AlertDialogDescription>
              {canDeleteForEveryone
                ? "Delete for everyone, or only for you?"
                : "Enterprise chat protection: only Super Admins and Administrators can delete messages for everyone. You can delete this message for yourself — it stays on the server and remains auditable."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            {canDeleteForEveryone && (
              <AlertDialogAction
                className="bg-rose-500 text-white hover:bg-rose-500"
                onClick={() => {
                  if (deleteTarget) {
                    deleteForEveryone({ messageId: deleteTarget.id as any })
                      .then(() => toast.success("Message deleted for everyone"))
                      .catch((e) => toast.error(e instanceof Error ? errorMessage(e) : "Delete failed"));
                  }
                  setDeleteTarget(null);
                }}
              >
                Delete for everyone
              </AlertDialogAction>
            )}
            <AlertDialogAction
              className="bg-destructive text-white hover:bg-destructive/90"
              onClick={() => {
                if (deleteTarget) deleteForMe({ messageId: deleteTarget.id as any }).catch(() => {});
                setDeleteTarget(null);
              }}
            >
              {canDeleteForEveryone && deleteTarget?.own ? "Delete for me" : "Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function isOwn(msg: ChatMessage, myId: string): boolean {
  return msg.senderId === myId;
}

function PolicyRow({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (val: string) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-2 rounded-xl border border-border/70 bg-card px-3 py-2">
      <span className="text-xs text-muted-foreground">{label}</span>
      <div className="flex overflow-hidden rounded-lg border border-border/70">
        {["everyone", "admins"].map((opt) => (
          <button
            key={opt}
            onClick={() => onChange(opt)}
            className={cn(
              "px-2.5 py-1 text-[10px] font-medium capitalize transition-colors",
              value === opt
                ? "bg-primary text-primary-foreground"
                : "bg-transparent text-muted-foreground hover:bg-accent",
            )}
          >
            {opt}
          </button>
        ))}
      </div>
    </div>
  );
}

function ThreadComposer({ onSend }: { onSend: (body: string) => void }) {
  const [text, setText] = useState("");
  const send = () => {
    if (!text.trim()) return;
    onSend(text.trim());
    setText("");
  };
  return (
    <div className="flex items-end gap-2">
      <Input
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Reply in thread…"
        className="h-10 text-sm"
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            send();
          }
        }}
      />
      <Button size="icon" className="size-10 shrink-0 bg-primary text-primary-foreground" onClick={send}>
        <Send className="size-4" />
      </Button>
    </div>
  );
}

/** A one-to-one chat's info: who this person is, as they fill it in on their own Shine profile. */
function ContactInfo({ person, status, muted, onCall, onSearch, onMute, onTheme, onDelete }: {
  person: {
    _id: string; name?: string | null; email?: string | null; image?: string | null; phone?: string | null; bio?: string | null;
    designation?: string | null; department?: string | null; company?: string | null; location?: string | null; timezone?: string | null;
    employeeId?: string | null; skills?: string[] | null; socialLinks?: { platform: string; url: string }[] | null; customStatus?: string | null; source?: string | null;
  };
  status: string;
  muted: boolean;
  onCall: (kind: "audio" | "video") => void;
  onSearch: () => void;
  onMute: (muted: boolean) => void;
  onTheme: () => void;
  onDelete: () => void;
}) {
  // their own clock, when they told Shine their time zone
  let localTime = "";
  if (person.timezone) {
    try { localTime = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", timeZone: person.timezone }); } catch { localTime = ""; }
  }
  const copy = (text: string, what: string) =>
    navigator.clipboard.writeText(text).then(() => toast.success(what + " copied"), () => toast.error("Could not copy"));
  const work = [person.designation, person.department].filter(Boolean).join(" · ");
  const rows: { icon: typeof Mail; label: string; value: string; href?: string; copyAs?: string }[] = [
    ...(person.email ? [{ icon: Mail, label: "Email", value: person.email, href: "mailto:" + person.email, copyAs: "Email" }] : []),
    ...(person.phone ? [{ icon: Phone, label: "Phone", value: person.phone, href: "tel:" + person.phone.replace(/[^+\d]/g, ""), copyAs: "Phone number" }] : []),
    ...(work ? [{ icon: Briefcase, label: "Work", value: work }] : []),
    ...(person.company ? [{ icon: Building2, label: "Company", value: person.company }] : []),
    ...(person.employeeId ? [{ icon: IdCard, label: "Employee ID", value: person.employeeId, copyAs: "Employee ID" }] : []),
    ...(person.location ? [{ icon: MapPin, label: "Location", value: person.location }] : []),
    ...(localTime ? [{ icon: Clock, label: "Local time", value: localTime + " · " + person.timezone }] : []),
  ];
  // only web links: a profile link is never allowed to run script
  const links = (person.socialLinks ?? []).filter((l) => /^https?:\/\//i.test(l.url));
  const quick = [
    { icon: Phone, label: "Voice", run: () => onCall("audio") },
    { icon: Video, label: "Video", run: () => onCall("video") },
    { icon: Search, label: "Search", run: onSearch },
    ...(person.email ? [{ icon: Mail, label: "Mail", run: () => { window.location.href = "mailto:" + person.email; } }] : []),
  ];
  return (
    <section aria-label="Contact" className="space-y-4">
      <div className="flex flex-col items-center text-center">
        <UserAvatar user={person as any} size="xl" />
        <h2 className="mt-3 text-lg font-bold leading-tight">{displayName(person as any)}</h2>
        {person.email && <p className="mt-0.5 break-all text-sm text-muted-foreground">{person.email}</p>}
        {status && <p className="mt-1 text-xs text-muted-foreground">{status}</p>}
      </div>
      <div className={cn("grid gap-2", quick.length === 4 ? "grid-cols-4" : "grid-cols-3")}>
        {quick.map((q) => (
          <button
            key={q.label}
            type="button"
            onClick={q.run}
            className="flex min-h-16 flex-col items-center justify-center gap-1 rounded-2xl border border-border/70 bg-background text-xs font-semibold transition-colors hover:border-primary/50 active:scale-[0.98]"
          >
            <q.icon className="size-5 text-primary" /> {q.label}
          </button>
        ))}
      </div>
      {person.bio && (
        <div className="rounded-2xl border border-border/70 bg-background p-3">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">About</div>
          <p className="mt-1 whitespace-pre-line break-words text-sm">{person.bio}</p>
        </div>
      )}
      {rows.length > 0 && (
        <ul className="divide-y divide-border/70 overflow-hidden rounded-2xl border border-border/70 bg-background">
          {rows.map((r) => (
            <li key={r.label} className="flex items-center gap-3 px-3 py-2.5">
              <r.icon className="size-4 shrink-0 text-muted-foreground" />
              <div className="min-w-0 flex-1">
                <div className="text-[11px] text-muted-foreground">{r.label}</div>
                {r.href ? (
                  <a href={r.href} className="block break-all text-sm font-medium hover:text-primary">{r.value}</a>
                ) : (
                  <div className="break-words text-sm font-medium">{r.value}</div>
                )}
              </div>
              {r.copyAs && (
                <button type="button" onClick={() => copy(r.value, r.copyAs!)} className="grid size-9 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-accent hover:text-foreground" aria-label={"Copy " + r.copyAs.toLowerCase()}>
                  <Copy className="size-4" />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {(person.skills?.length ?? 0) > 0 && (
        <div>
          <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Skills</div>
          <div className="flex flex-wrap gap-1.5">
            {person.skills!.map((s) => <span key={s} className="rounded-full bg-accent px-2.5 py-1 text-xs font-medium">{s}</span>)}
          </div>
        </div>
      )}
      {links.length > 0 && (
        <ul className="space-y-1">
          {links.map((l) => (
            <li key={l.url}>
              <a href={l.url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 rounded-xl px-2 py-2 text-sm hover:bg-accent">
                <Link2 className="size-4 text-muted-foreground" /> <span className="font-medium">{l.platform}</span>
                <span className="min-w-0 truncate text-xs text-muted-foreground">{l.url.replace(/^https?:\/\//i, "")}</span>
              </a>
            </li>
          ))}
        </ul>
      )}
      {!person.bio && rows.length <= 1 && !(person.skills?.length) && links.length === 0 && (
        <p className="text-center text-xs text-muted-foreground">They have not added more to their profile yet.</p>
      )}
      <div className="overflow-hidden rounded-2xl border border-border/70 bg-background">
        <label className="flex cursor-pointer items-center gap-3 px-3 py-3 text-sm font-medium">
          {muted ? <BellOff className="size-4 text-muted-foreground" /> : <Bell className="size-4 text-muted-foreground" />}
          <span className="flex-1">Mute notifications</span>
          <Switch checked={muted} onCheckedChange={onMute} aria-label="Mute notifications" />
        </label>
        <button type="button" onClick={onTheme} className="flex w-full items-center gap-3 border-t border-border/70 px-3 py-3 text-left text-sm font-medium hover:bg-accent">
          <Palette className="size-4 text-muted-foreground" /> <span className="flex-1">Chat theme</span>
        </button>
        <button type="button" onClick={onDelete} className="flex w-full items-center gap-3 border-t border-border/70 px-3 py-3 text-left text-sm font-medium text-destructive hover:bg-destructive/10">
          <Trash2 className="size-4" /> Delete chat
        </button>
      </div>
    </section>
  );
}

/** Topic under the header; an announcement stays pinned until each person hides it (it comes back when it changes). */
function ChatNotice({ topic, announcement, chatId }: { topic?: string; announcement?: string; chatId: string }) {
  const key = `shine-announce-${chatId}`;
  const [hidden, setHidden] = useState<string | null>(() => {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  });
  const showAnnouncement = !!announcement && hidden !== announcement;
  if (!topic && !showAnnouncement) return null;
  return (
    <div className="space-y-1.5 border-b border-border/60 px-4 py-2">
      {topic && <p className="truncate text-xs text-muted-foreground" title={topic}>Topic: {topic}</p>}
      {showAnnouncement && (
        <div className="flex items-start gap-2 rounded-xl bg-primary/10 px-3 py-2 text-sm">
          <Megaphone className="mt-0.5 size-4 shrink-0 text-primary" />
          <p className="min-w-0 flex-1 [overflow-wrap:anywhere]">{announcement}</p>
          <button
            type="button"
            className="shrink-0 text-xs font-semibold text-primary hover:underline"
            onClick={() => {
              setHidden(announcement!);
              try {
                localStorage.setItem(key, announcement!);
              } catch {
                /* private window: hidden for now only */
              }
            }}
          >
            Hide
          </button>
        </div>
      )}
    </div>
  );
}

/** Read receipts for groups (Rocket.Chat's "read by"): who has opened the chat since your last message. */
function SeenBy({ at, members, myId }: { at: number; members: { _id: string; name?: string; lastReadAt?: number }[]; myId: string }) {
  const others = members.filter((m) => m._id !== myId);
  const seen = others.filter((m) => (m.lastReadAt ?? 0) >= at);
  if (!others.length) return null;
  const names = seen.map((m) => (m.name ?? "Someone").split(" ")[0]);
  const text = !seen.length ? "Not seen yet" : seen.length === others.length ? "Seen by everyone" : `Seen by ${names.slice(0, 3).join(", ")}${names.length > 3 ? ` +${names.length - 3}` : ""}`;
  return (
    <p className="px-4 pt-0.5 text-right text-[11px] text-muted-foreground" title={seen.map((m) => m.name).join(", ")}>
      {text}
    </p>
  );
}
