"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { BarChart3, Loader2, Mic, Paperclip, Plus, Send, Square, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useUploadThing } from "@/components/studio/uploads";
import { createPoll, sendMessage } from "@/server/actions/chat";
import type { Msg } from "./types";

type Props = { groupId: string; replyTo: Msg | null; onClearReply: () => void; onSent: () => void; aiEnabled: boolean };

export function Composer({ groupId, replyTo, onClearReply, onSent, aiEnabled }: Props) {
  const [text, setText] = useState("");
  const [isPending, startTransition] = useTransition();
  const [pollOpen, setPollOpen] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const { startUpload, isUploading } = useUploadThing("chatAttachment", {
    onClientUploadComplete: () => onSent(),
    onUploadError: (e) => {
      toast.error(e.message || "Upload failed");
    },
  });

  const send = () => {
    const body = text.trim();
    if (!body) return;
    setText("");
    startTransition(async () => {
      const res = await sendMessage({ groupId, body, replyToId: replyTo?.id });
      if (!res.ok) {
        toast.error(res.message);
        setText(body);
        return;
      }
      onClearReply();
      onSent();
    });
  };

  const upload = async (files: File[], caption?: string) => {
    if (!files.length) return;
    await startUpload(files, { groupId, caption: caption || undefined, replyToId: replyTo?.id });
    onClearReply();
  };

  return (
    <div className="border-t bg-background p-2">
      {replyTo && (
        <div className="mb-2 flex items-start gap-2 rounded-lg border-l-4 border-primary bg-muted px-3 py-2 text-sm">
          <div className="min-w-0 flex-1">
            <p className="text-xs font-medium text-primary">Replying to {replyTo.mine ? "yourself" : (replyTo.senderName ?? "message")}</p>
            <p className="truncate text-muted-foreground">{replyTo.body ?? `[${replyTo.type.toLowerCase()}]`}</p>
          </div>
          <button onClick={onClearReply} aria-label="Cancel reply"><X className="size-4" /></button>
        </div>
      )}
      {pollOpen && <PollForm groupId={groupId} onDone={() => { setPollOpen(false); onSent(); }} onCancel={() => setPollOpen(false)} />}
      {isUploading && (
        <p className="mb-2 flex items-center gap-2 px-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" /> Sending file…
        </p>
      )}
      <div className="flex items-end gap-1.5">
        <input
          ref={fileInput}
          type="file"
          multiple
          hidden
          accept="image/*,video/*,audio/*,application/pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt,.zip"
          onChange={(e) => {
            const files = [...(e.target.files ?? [])];
            e.target.value = "";
            void upload(files, text.trim());
            setText("");
          }}
        />
        <Button variant="ghost" size="icon" onClick={() => fileInput.current?.click()} aria-label="Send photo, video or file" disabled={isUploading}>
          <Paperclip />
        </Button>
        <Button variant="ghost" size="icon" onClick={() => setPollOpen((p) => !p)} aria-label="Create a poll">
          <BarChart3 />
        </Button>
        <Textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !/Mobi|Android/i.test(navigator.userAgent)) {
              e.preventDefault();
              send();
            }
          }}
          onPaste={(e) => {
            const files = [...e.clipboardData.files];
            if (files.length) {
              e.preventDefault();
              void upload(files);
            }
          }}
          rows={1}
          placeholder={aiEnabled ? "Message  ·  start with @ai to ask the assistant" : "Message"}
          aria-label="Message"
          className="max-h-40 min-h-10 flex-1 resize-none rounded-2xl"
        />
        {text.trim() ? (
          <Button size="icon" className="rounded-full" onClick={send} disabled={isPending} aria-label="Send">
            {isPending ? <Loader2 className="animate-spin" /> : <Send />}
          </Button>
        ) : (
          <VoiceRecorder onRecorded={(file) => void upload([file])} disabled={isUploading} />
        )}
      </div>
    </div>
  );
}

/** Tap to start, tap to send. Records with the browser's MediaRecorder (opus where available). */
function VoiceRecorder({ onRecorded, disabled }: { onRecorded: (f: File) => void; disabled: boolean }) {
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const recorder = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const discard = useRef(false);

  useEffect(() => {
    if (!recording) return;
    const id = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [recording]);

  const start = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      const mime = ["audio/webm;codecs=opus", "audio/mp4", "audio/ogg"].find((m) => MediaRecorder.isTypeSupported(m)) ?? "";
      const r = new MediaRecorder(stream, mime ? { mimeType: mime, audioBitsPerSecond: 32_000 } : undefined);
      chunks.current = [];
      discard.current = false;
      r.ondataavailable = (e) => e.data.size && chunks.current.push(e.data);
      r.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        if (discard.current || !chunks.current.length) return;
        const type = r.mimeType || "audio/webm";
        const ext = type.includes("mp4") ? "m4a" : type.includes("ogg") ? "ogg" : "webm";
        onRecorded(new File(chunks.current, `voice-note-${Date.now()}.${ext}`, { type: type.split(";")[0] }));
      };
      r.start();
      recorder.current = r;
      setSeconds(0);
      setRecording(true);
    } catch {
      toast.error("Microphone not available. Allow microphone access in your browser.");
    }
  };

  const stop = (send: boolean) => {
    discard.current = !send;
    recorder.current?.stop();
    setRecording(false);
  };

  if (recording) {
    return (
      <div className="flex items-center gap-1.5 rounded-full bg-destructive/10 py-1 pr-1 pl-3">
        <span className="size-2 animate-pulse rounded-full bg-destructive" />
        <span className="text-sm tabular-nums">{Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}</span>
        <Button size="icon" variant="ghost" className="size-8" onClick={() => stop(false)} aria-label="Discard voice note"><Trash2 /></Button>
        <Button size="icon" className="size-8 rounded-full" onClick={() => stop(true)} aria-label="Send voice note"><Square className="fill-current" /></Button>
      </div>
    );
  }
  return (
    <Button size="icon" className="rounded-full" onClick={() => void start()} disabled={disabled} aria-label="Record a voice note">
      <Mic />
    </Button>
  );
}

function PollForm({ groupId, onDone, onCancel }: { groupId: string; onDone: () => void; onCancel: () => void }) {
  const [question, setQuestion] = useState("");
  const [options, setOptions] = useState(["", ""]);
  const [multi, setMulti] = useState(false);
  const [isPending, startTransition] = useTransition();
  return (
    <div className="mb-2 space-y-2 rounded-xl border p-3">
      <Input value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="Ask a question" aria-label="Poll question" autoFocus />
      {options.map((o, i) => (
        <div key={i} className="flex gap-1">
          <Input value={o} onChange={(e) => setOptions(options.map((x, j) => (j === i ? e.target.value : x)))} placeholder={`Option ${i + 1}`} aria-label={`Option ${i + 1}`} />
          {options.length > 2 && (
            <Button variant="ghost" size="icon" onClick={() => setOptions(options.filter((_, j) => j !== i))} aria-label="Remove option"><X /></Button>
          )}
        </div>
      ))}
      <div className="flex flex-wrap items-center gap-2">
        {options.length < 12 && (
          <Button variant="ghost" size="sm" onClick={() => setOptions([...options, ""])}><Plus /> Option</Button>
        )}
        <label className="flex items-center gap-1.5 text-sm"><input type="checkbox" checked={multi} onChange={(e) => setMulti(e.target.checked)} /> Allow several answers</label>
        <span className="flex-1" />
        <Button variant="ghost" size="sm" onClick={onCancel}>Cancel</Button>
        <Button
          size="sm"
          disabled={isPending}
          onClick={() =>
            startTransition(async () => {
              const res = await createPoll({ groupId, question, options, allowMultiple: multi });
              if (!res.ok) return void toast.error(res.message);
              onDone();
            })
          }
        >
          Send poll
        </Button>
      </div>
    </div>
  );
}
