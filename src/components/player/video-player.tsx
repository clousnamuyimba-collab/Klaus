"use client";

import MuxPlayer from "@mux/mux-player-react";
import { useWatchTracker } from "@/hooks/use-watch-tracker";

type Props = {
  lessonId: string;
  playbackId: string;
  tokens?: { playback?: string; thumbnail?: string; storyboard?: string };
  title: string;
  startTime: number;
  trackProgress: boolean;
  viewerId: string;
};

/** Mux player with watch-time tracking (see useWatchTracker). */
export function VideoPlayer({ lessonId, playbackId, tokens, title, startTime, trackProgress, viewerId }: Props) {
  const { onTime, onSeek, flush } = useWatchTracker(lessonId, trackProgress, startTime);
  return (
    <MuxPlayer
      playbackId={playbackId}
      tokens={tokens}
      startTime={startTime}
      accentColor="#2563eb"
      metadata={{ video_id: lessonId, video_title: title, viewer_user_id: viewerId }}
      className="aspect-video w-full"
      onTimeUpdate={(e) => onTime((e.target as HTMLMediaElement).currentTime)}
      onSeeked={(e) => onSeek((e.target as HTMLMediaElement).currentTime)}
      onPause={() => void flush()}
      onEnded={() => void flush()}
    />
  );
}
