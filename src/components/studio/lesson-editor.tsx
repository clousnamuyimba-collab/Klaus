"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import MuxUploader from "@mux/mux-uploader-react";
import MuxPlayer from "@mux/mux-player-react";
import { FileDown, FileText, Loader2, MonitorPlay, Trash2, Upload } from "lucide-react";
import { parseYouTubeId, youTubeEmbedUrl } from "@/lib/youtube";
import { detectYouTubeDuration } from "@/lib/youtube-client";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { cn, formatTimestamp } from "@/lib/utils";
import { createVideoUpload, deleteAttachment, updateLesson } from "@/server/actions/studio";
import { UploadButton } from "./uploads";

type LessonFields = {
  id: string;
  title: string;
  description: string;
  type: "VIDEO" | "ARTICLE" | "RESOURCE" | "YOUTUBE";
  youtubeUrl: string;
  content: string;
  readingMinutes: number;
  isFreePreview: boolean;
  isPublished: boolean;
};
type Video = { status: string; playbackId: string | null; durationSeconds: number | null } | null;
type Attachment = { id: string; name: string; url: string; sizeBytes: number };

export function LessonEditor({ lesson, video, attachments }: { lesson: LessonFields; video: Video; attachments: Attachment[] }) {
  const router = useRouter();
  const [values, setValues] = useState(lesson);
  const [ytDuration, setYtDuration] = useState<number | null>(null);
  const [isPending, startTransition] = useTransition();
  const set = <K extends keyof LessonFields>(k: K, v: LessonFields[K]) => setValues((s) => ({ ...s, [k]: v }));

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const { id: _id, ...data } = values;
      void _id;
      if (data.type === "YOUTUBE") {
        const id = parseYouTubeId(data.youtubeUrl);
        if (!id) return void toast.error("Paste a valid YouTube link first.");
        const seconds = ytDuration ?? (await detectYouTubeDuration(id));
        Object.assign(data, { youtubeDurationSeconds: seconds || undefined });
      }
      const res = await updateLesson(lesson.id, data);
      if (!res.ok) return void toast.error(res.message);
      toast.success("Lesson saved");
      router.refresh();
    });
  };

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_320px]">
      <form onSubmit={save} className="space-y-6">
        <div className="space-y-2">
          <Label htmlFor="title">Lesson title</Label>
          <Input id="title" value={values.title} onChange={(e) => set("title", e.target.value)} required maxLength={150} />
        </div>

        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">Lesson type</legend>
          <div className="grid gap-2 sm:grid-cols-3">
            {(
              [
                { t: "VIDEO", label: "Upload a video", icon: Upload },
                { t: "YOUTUBE", label: "YouTube link", icon: MonitorPlay },
                { t: "ARTICLE", label: "Reading", icon: FileText },
              ] as const
            ).map(({ t, label, icon: Icon }) => (
              <button
                key={t}
                type="button"
                onClick={() => set("type", t)}
                aria-pressed={values.type === t}
                className={cn("flex items-center justify-center gap-2 rounded-lg border px-4 py-3 text-sm", values.type === t && "border-primary bg-primary/10 font-medium")}
              >
                <Icon className="size-4" /> {label}
              </button>
            ))}
          </div>
        </fieldset>

        {values.type === "VIDEO" ? (
          <VideoSection lessonId={lesson.id} video={video} />
        ) : values.type === "YOUTUBE" ? (
          <YouTubeSection
            url={values.youtubeUrl}
            onChange={(url) => {
              set("youtubeUrl", url);
              setYtDuration(null);
              const id = parseYouTubeId(url);
              if (id) void detectYouTubeDuration(id).then((d) => setYtDuration(d || null));
            }}
            duration={ytDuration}
          />
        ) : (
          <div className="space-y-2">
            <Label htmlFor="minutes">Estimated reading time (minutes)</Label>
            <Input
              id="minutes"
              type="number"
              min={0}
              max={600}
              className="w-32"
              value={values.readingMinutes}
              onChange={(e) => set("readingMinutes", Number(e.target.value))}
            />
          </div>
        )}

        <div className="space-y-2">
          <Label htmlFor="description">Short description</Label>
          <Textarea id="description" rows={3} value={values.description} onChange={(e) => set("description", e.target.value)} />
        </div>

        <div className="space-y-2">
          <Label htmlFor="content">{values.type === "VIDEO" ? "Notes below the video (Markdown)" : "Lesson content (Markdown)"}</Label>
          <Textarea
            id="content"
            rows={values.type === "VIDEO" ? 6 : 16}
            className="font-mono text-sm"
            value={values.content}
            onChange={(e) => set("content", e.target.value)}
            placeholder={"## Heading\n\nWrite your lesson here. **Bold**, _italic_, lists and links all work."}
          />
        </div>

        <div className="flex flex-wrap gap-6">
          <label className="flex items-center gap-2 text-sm">
            <Switch checked={values.isPublished} onCheckedChange={(v) => set("isPublished", v)} /> Published
          </label>
          <label className="flex items-center gap-2 text-sm">
            <Switch checked={values.isFreePreview} onCheckedChange={(v) => set("isFreePreview", v)} /> Free preview (anyone signed in can watch)
          </label>
        </div>

        <Button type="submit" disabled={isPending}>
          {isPending && <Loader2 className="animate-spin" />} Save lesson
        </Button>
      </form>

      <aside className="space-y-3 rounded-xl border p-5">
        <h2 className="font-semibold">Downloadable resources</h2>
        <p className="text-xs text-muted-foreground">Slides, worksheets or code (PDF, images or other files).</p>
        <ul className="space-y-2">
          {attachments.map((a) => (
            <AttachmentRow key={a.id} attachment={a} />
          ))}
        </ul>
        <UploadButton
          endpoint="lessonAttachment"
          input={{ lessonId: lesson.id }}
          onClientUploadComplete={() => {
            toast.success("File uploaded");
            router.refresh();
          }}
          onUploadError={(e) => {
            toast.error(e.message);
          }}
        />
      </aside>
    </div>
  );
}

function YouTubeSection({ url, onChange, duration }: { url: string; onChange: (url: string) => void; duration: number | null }) {
  const id = parseYouTubeId(url);
  return (
    <div className="space-y-3 rounded-xl border p-4">
      <Label htmlFor="yt">Paste a YouTube link</Label>
      <Input id="yt" value={url} onChange={(e) => onChange(e.target.value)} placeholder="https://youtu.be/…  or  https://www.youtube.com/watch?v=…" />
      {url && !id && <p className="text-sm text-destructive">That doesn&apos;t look like a YouTube link.</p>}
      {id && (
        <>
          <iframe
            src={youTubeEmbedUrl(id)}
            title="YouTube preview"
            className="aspect-video w-full rounded-lg"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
          />
          <p className="text-xs text-muted-foreground">
            {duration ? `Length detected: ${formatTimestamp(duration)}. ` : "Detecting length… "}
            Learners complete the lesson by watching 90% of it, just like an uploaded video.
          </p>
        </>
      )}
    </div>
  );
}

function VideoSection({ lessonId, video }: { lessonId: string; video: Video }) {
  const router = useRouter();
  const [replacing, setReplacing] = useState(!video?.playbackId);

  const getUploadUrl = async () => {
    const res = await createVideoUpload(lessonId);
    if (!res.ok) {
      toast.error(res.message);
      throw new Error(res.message);
    }
    return res.data.uploadUrl;
  };

  return (
    <div className="space-y-3 rounded-xl border p-4">
      <div className="flex items-center justify-between">
        <h3 className="font-medium">Video</h3>
        {video?.status === "READY" && video.durationSeconds && (
          <span className="text-sm text-muted-foreground">{formatTimestamp(video.durationSeconds)}</span>
        )}
      </div>

      {video?.status === "READY" && video.playbackId && !replacing && (
        <>
          <MuxPlayer playbackId={video.playbackId} className="aspect-video w-full overflow-hidden rounded-lg" />
          <Button type="button" variant="outline" size="sm" onClick={() => setReplacing(true)}>
            Replace video
          </Button>
        </>
      )}
      {(video?.status === "PROCESSING" || video?.status === "WAITING_UPLOAD") && !replacing && (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" /> Mux is processing your video. This usually takes a minute or two.
          <Button type="button" variant="link" size="sm" onClick={() => router.refresh()}>
            Refresh
          </Button>
        </p>
      )}
      {video?.status === "ERRORED" && <p className="text-sm text-destructive">Mux couldn&apos;t process the last upload. Try another file.</p>}
      {(replacing || !video || video.status === "ERRORED") && (
        <MuxUploader
          endpoint={getUploadUrl}
          onSuccess={() => {
            toast.success("Upload complete. Processing your video…");
            setReplacing(false);
            setTimeout(() => router.refresh(), 1500);
          }}
          onUploadError={() => {
            toast.error("Upload failed. Please try again.");
          }}
          className="w-full"
        />
      )}
    </div>
  );
}

function AttachmentRow({ attachment: a }: { attachment: Attachment }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  return (
    <li className="flex items-center gap-2 text-sm">
      <FileDown className="size-4 shrink-0 text-muted-foreground" />
      <a href={a.url} target="_blank" rel="noopener" className="min-w-0 flex-1 truncate hover:underline">
        {a.name}
      </a>
      <span className="text-xs text-muted-foreground">{(a.sizeBytes / 1_048_576).toFixed(1)} MB</span>
      <Button
        variant="ghost"
        size="icon"
        className="size-7"
        aria-label={`Delete ${a.name}`}
        disabled={isPending}
        onClick={() =>
          startTransition(async () => {
            const res = await deleteAttachment(a.id);
            if (!res.ok) return void toast.error(res.message);
            router.refresh();
          })
        }
      >
        <Trash2 className="size-3.5 text-destructive" />
      </Button>
    </li>
  );
}
