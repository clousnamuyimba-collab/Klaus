"use client";

import { useState } from "react";
import Markdown from "react-markdown";
import { Bot, Check, Download, FileText, MoreVertical, Pencil, Pin, Play, Reply, SmilePlus, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { ALLOWED_REACTIONS } from "@/lib/chat";
import { youTubeEmbedUrl, youTubeThumbnail } from "@/lib/youtube";
import { closePoll, deleteMessage, editMessage, togglePin, toggleReaction, votePoll } from "@/server/actions/chat";
import type { Msg } from "./types";

type Props = { msg: Msg; isAdmin: boolean; showName: boolean; onReply: (m: Msg) => void; onChanged: () => void };

const time = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
const size = (b?: number | null) => (!b ? "" : b > 1_048_576 ? `${(b / 1_048_576).toFixed(1)} MB` : `${Math.ceil(b / 1024)} KB`);

async function run(p: Promise<{ ok: boolean; message?: string }>, after: () => void) {
  const res = await p;
  if (!res.ok) toast.error(res.message ?? "Something went wrong.");
  after();
}

export function MessageBubble({ msg, isAdmin, showName, onReply, onChanged }: Props) {
  const [menu, setMenu] = useState(false);
  const [picker, setPicker] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(msg.body ?? "");

  if (msg.type === "SYSTEM") {
    return (
      <div className="my-2 flex justify-center" id={`m-${msg.id}`}>
        <span className="max-w-[85%] rounded-lg bg-muted px-3 py-1 text-center text-xs break-words text-muted-foreground">{msg.body}</span>
      </div>
    );
  }

  const mine = msg.mine;
  return (
    <div id={`m-${msg.id}`} className={cn("group flex gap-2 py-0.5", mine ? "justify-end" : "justify-start")}>
      <div className={cn("relative max-w-[min(85%,560px)]", mine && "order-2")}>
        <div
          className={cn(
            "rounded-2xl px-3 py-2 text-sm shadow-xs",
            mine ? "rounded-tr-sm bg-emerald-100 text-emerald-950 dark:bg-emerald-900 dark:text-emerald-50" : "rounded-tl-sm bg-card ring-1 ring-border",
            msg.isAi && "bg-primary/10 ring-primary/30",
            msg.deleted && "italic opacity-70",
          )}
        >
          {(showName || msg.isAi) && !mine && (
            <p className={cn("mb-0.5 flex items-center gap-1 text-xs font-semibold", msg.isAi ? "text-primary" : "text-sky-700 dark:text-sky-300")}>
              {msg.isAi && <Bot className="size-3.5" />} {msg.senderName ?? "Someone"}
            </p>
          )}
          {msg.replyTo && (
            <a href={`#m-${msg.replyTo.id}`} className="mb-1 block rounded-md border-l-4 border-primary/60 bg-black/5 px-2 py-1 text-xs dark:bg-white/5">
              <span className="font-medium">{msg.replyTo.name}</span>
              <span className="line-clamp-2 text-muted-foreground">{msg.replyTo.preview}</span>
            </a>
          )}
          {msg.pinned && <p className="mb-1 flex items-center gap-1 text-[11px] text-muted-foreground"><Pin className="size-3" /> Pinned</p>}

          {msg.deleted ? (
            <p>🚫 This message was deleted</p>
          ) : (
            <>
              <Attachment msg={msg} />
              {msg.poll && <Poll poll={msg.poll} isAdmin={isAdmin || mine} onChanged={onChanged} />}
              {msg.youtubeId && <YouTubeCard id={msg.youtubeId} />}
              {editing ? (
                <div className="flex items-end gap-1">
                  <textarea value={draft} onChange={(e) => setDraft(e.target.value)} className="min-h-16 flex-1 rounded border bg-background p-1.5" aria-label="Edit message" autoFocus />
                  <button aria-label="Save" className="rounded p-1 hover:bg-black/10" onClick={() => void run(editMessage(msg.id, draft), () => { setEditing(false); onChanged(); })}><Check className="size-4" /></button>
                  <button aria-label="Cancel" className="rounded p-1 hover:bg-black/10" onClick={() => setEditing(false)}><X className="size-4" /></button>
                </div>
              ) : (
                msg.body && msg.type !== "POLL" && (
                  msg.isAi ? (
                    <div className="space-y-2 leading-6 [&_li]:ml-4 [&_ol]:list-decimal [&_ul]:list-disc"><Markdown>{msg.body}</Markdown></div>
                  ) : (
                    <p className="whitespace-pre-wrap break-words">{linkify(msg.body)}</p>
                  )
                )
              )}
            </>
          )}
          <p className="mt-0.5 text-right text-[10px] text-muted-foreground">
            {msg.edited && "edited · "}
            {time(msg.createdAt)}
          </p>
        </div>

        {msg.reactions.length > 0 && (
          <div className={cn("-mt-1.5 flex flex-wrap gap-1", mine ? "justify-end pr-2" : "pl-2")}>
            {msg.reactions.map((r) => (
              <button
                key={r.emoji}
                onClick={() => void run(toggleReaction(msg.id, r.emoji), onChanged)}
                className={cn("rounded-full border bg-background px-1.5 text-xs shadow-xs", r.mine && "border-primary")}
                aria-label={`${r.emoji} ${r.count}`}
              >
                {r.emoji} {r.count > 1 && r.count}
              </button>
            ))}
          </div>
        )}

        {!msg.deleted && (
          <div className={cn("absolute top-0 flex gap-0.5 opacity-0 transition group-hover:opacity-100 focus-within:opacity-100", mine ? "-left-20" : "-right-20")}>
            <IconBtn label="Reply" onClick={() => onReply(msg)}><Reply className="size-4" /></IconBtn>
            <IconBtn label="React" onClick={() => setPicker((p) => !p)}><SmilePlus className="size-4" /></IconBtn>
            {(mine || isAdmin) && <IconBtn label="More" onClick={() => setMenu((m) => !m)}><MoreVertical className="size-4" /></IconBtn>}
          </div>
        )}
        {picker && (
          <div className={cn("absolute z-20 -top-10 flex gap-1 rounded-full border bg-popover px-2 py-1 shadow-md", mine ? "right-0" : "left-0")}>
            {ALLOWED_REACTIONS.map((e) => (
              <button key={e} className="text-lg hover:scale-125" onClick={() => { setPicker(false); void run(toggleReaction(msg.id, e), onChanged); }} aria-label={`React ${e}`}>
                {e}
              </button>
            ))}
          </div>
        )}
        {menu && (
          <div className={cn("absolute z-20 top-6 w-40 rounded-lg border bg-popover p-1 text-sm shadow-md", mine ? "right-full mr-1" : "left-full ml-1")} onMouseLeave={() => setMenu(false)}>
            {mine && msg.type === "TEXT" && (
              <MenuItem onClick={() => { setMenu(false); setEditing(true); }}><Pencil className="size-4" /> Edit</MenuItem>
            )}
            {isAdmin && (
              <MenuItem onClick={() => { setMenu(false); void run(togglePin(msg.id), onChanged); }}><Pin className="size-4" /> {msg.pinned ? "Unpin" : "Pin"}</MenuItem>
            )}
            <MenuItem destructive onClick={() => { setMenu(false); if (confirm("Delete this message for everyone?")) void run(deleteMessage(msg.id), onChanged); }}>
              <Trash2 className="size-4" /> Delete
            </MenuItem>
          </div>
        )}
      </div>
    </div>
  );
}

function IconBtn({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button aria-label={label} onClick={onClick} className="rounded-full bg-background p-1 text-muted-foreground shadow-sm ring-1 ring-border hover:text-foreground">
      {children}
    </button>
  );
}

function MenuItem({ onClick, children, destructive }: { onClick: () => void; children: React.ReactNode; destructive?: boolean }) {
  return (
    <button onClick={onClick} className={cn("flex w-full items-center gap-2 rounded px-2 py-1.5 hover:bg-accent", destructive && "text-destructive")}>
      {children}
    </button>
  );
}

function linkify(text: string) {
  const parts = text.split(/(https?:\/\/[^\s]+)/g);
  return parts.map((p, i) =>
    /^https?:\/\//.test(p) ? (
      <a key={i} href={p} target="_blank" rel="noopener noreferrer nofollow" className="text-sky-700 underline break-all dark:text-sky-300">
        {p}
      </a>
    ) : (
      p
    ),
  );
}

function Attachment({ msg }: { msg: Msg }) {
  const a = msg.attachment;
  if (!a) return null;
  if (msg.type === "IMAGE")
    return (
      <a href={a.url} target="_blank" rel="noopener" className="mb-1 block">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={a.url} alt={a.name ?? "Photo"} loading="lazy" className="max-h-80 rounded-lg object-cover" />
      </a>
    );
  if (msg.type === "VIDEO") return <video src={a.url} controls preload="metadata" className="mb-1 max-h-80 w-full rounded-lg bg-black" />;
  if (msg.type === "AUDIO")
    return (
      <div className="mb-1 flex items-center gap-2">
        <span aria-hidden>🎤</span>
        <audio src={a.url} controls preload="none" className="h-9 max-w-64" />
      </div>
    );
  return (
    <a href={a.url} target="_blank" rel="noopener" download className="mb-1 flex items-center gap-3 rounded-lg bg-black/5 p-2 dark:bg-white/5">
      <FileText className="size-8 shrink-0 text-primary" />
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium">{a.name}</span>
        <span className="text-xs text-muted-foreground">{size(a.size)}</span>
      </span>
      <Download className="size-4 text-muted-foreground" />
    </a>
  );
}

/** Shows a thumbnail first and loads the player only when tapped — saves mobile data. */
function YouTubeCard({ id }: { id: string }) {
  const [play, setPlay] = useState(false);
  return play ? (
    <iframe
      src={`${youTubeEmbedUrl(id)}&autoplay=1`}
      title="YouTube video"
      className="mb-1 aspect-video w-full min-w-64 rounded-lg"
      allow="accelerometer; autoplay; encrypted-media; picture-in-picture"
      allowFullScreen
    />
  ) : (
    <button onClick={() => setPlay(true)} className="relative mb-1 block w-full min-w-64 overflow-hidden rounded-lg" aria-label="Play YouTube video">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={youTubeThumbnail(id)} alt="" className="aspect-video w-full object-cover" loading="lazy" />
      <span className="absolute inset-0 flex items-center justify-center">
        <span className="flex size-12 items-center justify-center rounded-full bg-red-600 text-white shadow-lg">
          <Play className="size-6 fill-white" />
        </span>
      </span>
    </button>
  );
}

function Poll({ poll, isAdmin, onChanged }: { poll: NonNullable<Msg["poll"]>; isAdmin: boolean; onChanged: () => void }) {
  const total = poll.options.reduce((n, o) => n + o.votes, 0);
  return (
    <div className="min-w-60 space-y-2">
      <p className="font-semibold">📊 {poll.question}</p>
      <p className="text-xs text-muted-foreground">{poll.closed ? "Poll closed" : poll.allowMultiple ? "Choose one or more" : "Choose one"}</p>
      {poll.options.map((o, i) => {
        const pct = total ? Math.round((o.votes / total) * 100) : 0;
        return (
          <button
            key={i}
            disabled={poll.closed}
            onClick={() => void run(votePoll(poll.id, i), onChanged)}
            className={cn("relative block w-full overflow-hidden rounded-md border px-3 py-1.5 text-left", o.mine && "border-primary")}
          >
            <span className="absolute inset-y-0 left-0 bg-primary/15" style={{ width: `${pct}%` }} aria-hidden />
            <span className="relative flex justify-between gap-2">
              <span>{o.mine && "✓ "}{o.text}</span>
              <span className="text-xs tabular-nums text-muted-foreground">{o.votes} · {pct}%</span>
            </span>
          </button>
        );
      })}
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>{poll.totalVoters} {poll.totalVoters === 1 ? "person" : "people"} voted</span>
        {isAdmin && !poll.closed && (
          <button className="underline" onClick={() => void run(closePoll(poll.id), onChanged)}>Close poll</button>
        )}
      </div>
    </div>
  );
}
