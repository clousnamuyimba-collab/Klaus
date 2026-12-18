"use client";

import { useCallback, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import MuxPlayer from "@mux/mux-player-react";
import { toast } from "sonner";

type Props = {
  lessonId: string;
  playbackId: string;
  tokens?: { playback?: string; thumbnail?: string; storyboard?: string };
  title: string;
  startTime: number;
  trackProgress: boolean;
  viewerId: string;
};

type ProgressResponse = { justCompleted: boolean; courseCompleted: boolean; certificateCode: string | null };

const HEARTBEAT_MS = 10_000;

/**
 * Mux player with watch-time tracking. Only seconds actually played in
 * sequence count as "watched", so skipping to the end does not complete a
 * lesson. Newly watched seconds are sent to /api/progress in batches.
 */
export function VideoPlayer({ lessonId, playbackId, tokens, title, startTime, trackProgress, viewerId }: Props) {
  const router = useRouter();
  const seen = useRef(new Set<number>());
  const pending = useRef(0);
  const lastTime = useRef<number | null>(null);
  const position = useRef(startTime);

  const flush = useCallback(
    async (useBeacon = false) => {
      if (!trackProgress) return;
      const body = JSON.stringify({ lessonId, positionSeconds: Math.floor(position.current), watchedDelta: pending.current });
      pending.current = 0;

      if (useBeacon && navigator.sendBeacon) {
        navigator.sendBeacon("/api/progress", new Blob([body], { type: "application/json" }));
        return;
      }
      try {
        const res = await fetch("/api/progress", { method: "POST", headers: { "Content-Type": "application/json" }, body });
        if (!res.ok) return;
        const data = (await res.json()) as ProgressResponse;
        if (data.courseCompleted) {
          toast.success("Course complete! Your certificate is ready.", {
            action: data.certificateCode
              ? { label: "View", onClick: () => router.push(`/verify/${data.certificateCode}`) }
              : undefined,
          });
          router.refresh();
        } else if (data.justCompleted) {
          toast.success("Lesson complete");
          router.refresh();
        }
      } catch {
        // Network hiccup: the next heartbeat will catch up.
      }
    },
    [lessonId, trackProgress, router],
  );

  useEffect(() => {
    if (!trackProgress) return;
    const interval = setInterval(() => {
      if (pending.current > 0) void flush();
    }, HEARTBEAT_MS);
    const onHide = () => {
      if (document.visibilityState === "hidden" && pending.current > 0) void flush(true);
    };
    document.addEventListener("visibilitychange", onHide);
    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", onHide);
      if (pending.current > 0) void flush(true);
    };
  }, [flush, trackProgress]);

  return (
    <MuxPlayer
      playbackId={playbackId}
      tokens={tokens}
      startTime={startTime}
      accentColor="#2563eb"
      metadata={{ video_id: lessonId, video_title: title, viewer_user_id: viewerId }}
      className="aspect-video w-full"
      onTimeUpdate={(e) => {
        const t = (e.target as HTMLMediaElement).currentTime;
        position.current = t;
        const prev = lastTime.current;
        lastTime.current = t;
        // Count only continuous playback (not seeks).
        if (prev === null || t < prev || t - prev > 2) return;
        for (let s = Math.floor(prev); s < Math.floor(t); s++) {
          if (!seen.current.has(s)) {
            seen.current.add(s);
            pending.current += 1;
          }
        }
      }}
      onSeeked={(e) => {
        lastTime.current = (e.target as HTMLMediaElement).currentTime;
      }}
      onPause={() => void flush()}
      onEnded={() => void flush()}
    />
  );
}
