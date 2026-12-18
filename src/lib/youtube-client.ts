"use client";

/** Minimal typing for the YouTube IFrame API (loaded on demand, once). */
export type YTPlayer = {
  getCurrentTime(): number;
  getDuration(): number;
  destroy(): void;
};
type YTNamespace = {
  Player: new (el: HTMLElement, opts: Record<string, unknown>) => YTPlayer;
  PlayerState: { PLAYING: number; PAUSED: number; ENDED: number };
};

let loading: Promise<YTNamespace> | null = null;

export function loadYouTubeApi(): Promise<YTNamespace> {
  const w = window as unknown as { YT?: YTNamespace & { loaded?: number }; onYouTubeIframeAPIReady?: () => void };
  if (w.YT?.Player) return Promise.resolve(w.YT);
  loading ??= new Promise((resolve) => {
    const prev = w.onYouTubeIframeAPIReady;
    w.onYouTubeIframeAPIReady = () => {
      prev?.();
      resolve(w.YT!);
    };
    const s = document.createElement("script");
    s.src = "https://www.youtube.com/iframe_api";
    s.async = true;
    document.head.appendChild(s);
  });
  return loading;
}

/** Reads a video's length by loading it in a hidden player (used when an instructor pastes a link). */
export async function detectYouTubeDuration(videoId: string): Promise<number> {
  const YT = await loadYouTubeApi();
  return new Promise((resolve) => {
    const el = document.createElement("div");
    el.style.cssText = "position:fixed;left:-9999px;width:200px;height:120px";
    document.body.appendChild(el);
    const done = (d: number) => {
      try {
        player.destroy();
      } catch {}
      el.remove();
      resolve(Math.round(d));
    };
    const timeout = setTimeout(() => done(0), 10_000);
    const player = new YT.Player(el, {
      videoId,
      events: {
        onReady: () => {
          clearTimeout(timeout);
          done(player.getDuration() || 0);
        },
        onError: () => {
          clearTimeout(timeout);
          done(0);
        },
      },
    });
  });
}
