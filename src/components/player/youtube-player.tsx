"use client";

import { useEffect, useRef } from "react";
import { useWatchTracker } from "@/hooks/use-watch-tracker";
import { loadYouTubeApi, type YTPlayer } from "@/lib/youtube-client";

type Props = { lessonId: string; videoId: string; startTime: number; trackProgress: boolean };

/**
 * YouTube lesson player. Polls the playback position once a second while
 * playing, so YouTube lessons follow the same 90%-watched rule as uploads.
 */
export function YouTubePlayer({ lessonId, videoId, startTime, trackProgress }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const { onTime, onSeek, flush } = useWatchTracker(lessonId, trackProgress, startTime);

  useEffect(() => {
    let player: YTPlayer | null = null;
    let poll: ReturnType<typeof setInterval> | undefined;
    let cancelled = false;

    void loadYouTubeApi().then((YT) => {
      if (cancelled || !host.current) return;
      player = new YT.Player(host.current, {
        videoId,
        host: "https://www.youtube-nocookie.com",
        playerVars: { start: Math.floor(startTime), rel: 0, modestbranding: 1, playsinline: 1 },
        events: {
          onStateChange: (e: { data: number }) => {
            clearInterval(poll);
            if (e.data === YT.PlayerState.PLAYING) {
              onSeek(player!.getCurrentTime());
              poll = setInterval(() => onTime(player!.getCurrentTime()), 1000);
            } else if (e.data === YT.PlayerState.PAUSED || e.data === YT.PlayerState.ENDED) {
              onTime(player!.getCurrentTime());
              void flush();
            }
          },
        },
      });
    });

    return () => {
      cancelled = true;
      clearInterval(poll);
      player?.destroy();
    };
  }, [videoId, startTime, onTime, onSeek, flush]);

  return (
    <div className="aspect-video w-full bg-black">
      <div ref={host} className="size-full [&>iframe]:size-full" />
    </div>
  );
}
