"use client";

import { useEffect, useLayoutEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { ArrowLeft, ChevronDown, Info, Loader2, Pin, Search, Video, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { searchMessages } from "@/server/actions/chat";
import { GroupAvatar } from "./group-list";
import { MessageBubble } from "./message-bubble";
import { Composer } from "./composer";
import { GroupInfoPanel } from "./group-info";
import { useMessages } from "./use-messages";
import type { GroupInfo, Msg } from "./types";

type Props = { group: GroupInfo; me: { id: string; role: string; canHostLive: boolean }; aiEnabled: boolean };

const dayLabel = (iso: string) => {
  const d = new Date(iso);
  const today = new Date();
  const yesterday = new Date(Date.now() - 86_400_000);
  if (d.toDateString() === today.toDateString()) return "Today";
  if (d.toDateString() === yesterday.toDateString()) return "Yesterday";
  return d.toLocaleDateString([], { weekday: "long", day: "numeric", month: "long" });
};

export function Conversation({ group, me, aiEnabled }: Props) {
  const { messages, refresh, loadOlder, hasMore } = useMessages(group.id);
  const [replyTo, setReplyTo] = useState<Msg | null>(null);
  const [infoOpen, setInfoOpen] = useState(false);
  const [search, setSearch] = useState<string | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const atBottom = useRef(true);
  const lastCount = useRef(0);
  const [showJump, setShowJump] = useState(false);
  const isAdmin = me.role === "OWNER" || me.role === "ADMIN";
  const canPost = !group.onlyAdminsCanPost || isAdmin;
  const pinned = messages?.filter((m) => m.pinned && !m.deleted).at(-1);

  // Stick to the bottom when new messages arrive, unless the reader scrolled up.
  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el || !messages) return;
    const grew = messages.length > lastCount.current;
    const mineLast = messages.at(-1)?.mine;
    if (lastCount.current === 0 || (grew && (atBottom.current || mineLast))) el.scrollTop = el.scrollHeight;
    else if (grew) setShowJump(true);
    lastCount.current = messages.length;
  }, [messages]);

  return (
    <div className="flex h-full flex-col bg-[radial-gradient(circle_at_1px_1px,var(--border)_1px,transparent_0)] [background-size:22px_22px]">
      <header className="flex items-center gap-2 border-b bg-background px-2 py-2">
        <Button variant="ghost" size="icon" className="md:hidden" asChild>
          <Link href="/chat" aria-label="Back to chats"><ArrowLeft /></Link>
        </Button>
        <button className="flex min-w-0 flex-1 items-center gap-3 text-left" onClick={() => setInfoOpen(true)}>
          <GroupAvatar name={group.name} url={group.avatarUrl} className="size-10" />
          <span className="min-w-0">
            <span className="block truncate font-semibold">{group.name}</span>
            <span className="block truncate text-xs text-muted-foreground">{group.members.map((m) => m.name.split(" ")[0]).join(", ")}</span>
          </span>
        </button>
        {me.canHostLive && (
          <Button variant="ghost" size="icon" asChild>
            <Link href={`/live/new?group=${group.id}&now=1`} aria-label="Start a live class with this group" title="Start a live class"><Video /></Link>
          </Button>
        )}
        <Button variant="ghost" size="icon" onClick={() => setSearch(search === null ? "" : null)} aria-label="Search messages"><Search /></Button>
        <Button variant="ghost" size="icon" onClick={() => setInfoOpen(true)} aria-label="Group info"><Info /></Button>
      </header>

      {search !== null && <SearchBar groupId={group.id} onClose={() => setSearch(null)} />}

      {pinned && (
        <a href={`#m-${pinned.id}`} className="flex items-center gap-2 border-b bg-background/95 px-4 py-2 text-sm">
          <Pin className="size-4 text-primary" />
          <span className="truncate">{pinned.body ?? pinned.attachment?.name ?? "Pinned message"}</span>
        </a>
      )}

      <div
        ref={scroller}
        className="relative min-h-0 flex-1 overflow-y-auto px-3 py-3 sm:px-6"
        onScroll={(e) => {
          const el = e.currentTarget;
          atBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
          if (atBottom.current) setShowJump(false);
        }}
        aria-live="polite"
      >
        {messages === null ? (
          <div className="flex h-full items-center justify-center"><Loader2 className="size-6 animate-spin text-muted-foreground" /></div>
        ) : (
          <>
            {hasMore && (
              <div className="mb-3 text-center">
                <Button variant="outline" size="sm" onClick={() => void loadOlder()}>Load older messages</Button>
              </div>
            )}
            {messages.map((m, i) => {
              const prev = messages[i - 1];
              const newDay = !prev || new Date(prev.createdAt).toDateString() !== new Date(m.createdAt).toDateString();
              return (
                <div key={m.id}>
                  {newDay && (
                    <div className="my-3 flex justify-center">
                      <span className="rounded-full bg-background px-3 py-0.5 text-xs text-muted-foreground shadow-xs ring-1 ring-border">{dayLabel(m.createdAt)}</span>
                    </div>
                  )}
                  <MessageBubble
                    msg={m}
                    isAdmin={isAdmin}
                    showName={!prev || newDay || prev.senderId !== m.senderId || prev.type === "SYSTEM"}
                    onReply={setReplyTo}
                    onChanged={() => void refresh()}
                  />
                </div>
              );
            })}
          </>
        )}
      </div>
      {showJump && (
        <div className="relative">
          <Button
            size="icon"
            variant="secondary"
            className="absolute -top-14 right-4 rounded-full shadow-md"
            aria-label="Jump to newest messages"
            onClick={() => {
              scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: "smooth" });
              setShowJump(false);
            }}
          >
            <ChevronDown />
          </Button>
        </div>
      )}

      {canPost ? (
        <Composer groupId={group.id} replyTo={replyTo} onClearReply={() => setReplyTo(null)} onSent={() => void refresh()} aiEnabled={aiEnabled} />
      ) : (
        <p className="border-t bg-background p-3 text-center text-sm text-muted-foreground">Only admins can send messages in this group.</p>
      )}

      <Sheet open={infoOpen} onOpenChange={setInfoOpen}>
        <SheetContent side="right" className="w-96 gap-0 p-0">
          <SheetTitle className="sr-only">Group info</SheetTitle>
          <GroupInfoPanel group={group} me={me} />
        </SheetContent>
      </Sheet>
    </div>
  );
}

function SearchBar({ groupId, onClose }: { groupId: string; onClose: () => void }) {
  const [q, setQ] = useState("");
  const [results, setResults] = useState<{ id: string; body: string; name: string; createdAt: string }[] | null>(null);
  const [isPending, startTransition] = useTransition();
  useEffect(() => {
    if (q.trim().length < 2) return;
    const t = setTimeout(
      () =>
        startTransition(async () => {
          const res = await searchMessages(groupId, q);
          if (res.ok) setResults(res.data);
          else toast.error(res.message);
        }),
      350,
    );
    return () => clearTimeout(t);
  }, [q, groupId]);

  return (
    <div className="border-b bg-background p-2">
      <div className="flex items-center gap-2">
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search this group" autoFocus aria-label="Search messages" />
        {isPending && <Loader2 className="size-4 animate-spin" />}
        <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close search"><X /></Button>
      </div>
      {results && q.trim().length >= 2 && (
        <ul className="mt-2 max-h-60 overflow-y-auto text-sm">
          {results.length === 0 && <li className="p-2 text-muted-foreground">No messages found.</li>}
          {results.map((r) => (
            <li key={r.id}>
              <a href={`#m-${r.id}`} className="block rounded px-2 py-1.5 hover:bg-accent">
                <span className="font-medium">{r.name}</span> <span className="text-xs text-muted-foreground">{new Date(r.createdAt).toLocaleDateString()}</span>
                <span className="block truncate text-muted-foreground">{r.body}</span>
              </a>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
