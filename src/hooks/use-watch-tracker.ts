"use client";

import { useCallback, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

type ProgressResponse = { justCompleted: boolean; courseCompleted: boolean; certificateCode: string | null };
const HEARTBEAT_MS = 10_000;

/**
 * Counts only seconds that were actually played in sequence (seeking ahead
 * doesn't count) and reports them to /api/progress in batches. Used by both
 * the Mux and the YouTube players.
 */
export function useWatchTracker(lessonId: string, trackProgress: boolean, startTime = 0) {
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
            action: data.certificateCode ? { label: "View", onClick: () => router.push(`/verify/${data.certificateCode}`) } : undefined,
          });
          router.refresh();
        } else if (data.justCompleted) {
          toast.success("Lesson complete");
          router.refresh();
        }
      } catch {
        // Network hiccup: the next heartbeat catches up.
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

  const onTime = useCallback((t: number) => {
    position.current = t;
    const prev = lastTime.current;
    lastTime.current = t;
    if (prev === null || t < prev || t - prev > 2) return; // a seek, not playback
    for (let s = Math.floor(prev); s < Math.floor(t); s++) {
      if (!seen.current.has(s)) {
        seen.current.add(s);
        pending.current += 1;
      }
    }
  }, []);

  const onSeek = useCallback((t: number) => {
    lastTime.current = t;
    position.current = t;
  }, []);

  return { onTime, onSeek, flush };
}
