"use client";

import "@livekit/components-styles";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  LiveKitRoom,
  PreJoin,
  VideoConference,
  useDataChannel,
  useLocalParticipant,
  useParticipants,
  useRoomContext,
  type LocalUserChoices,
} from "@livekit/components-react";
import { RoomEvent, Track, VideoPresets, VideoQuality, type RemoteTrackPublication, type RoomOptions } from "livekit-client";
import { ArrowLeft, Hand, MicOff, PhoneOff, Signal, UserX, Users, WifiOff } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { CopyLinkButton } from "@/components/shared/copy-link-button";
import { cn } from "@/lib/utils";
import { endLiveClass, hostMute, hostRemove, joinLiveClass } from "@/server/actions/live";

type Props = { code: string; title: string; hostName: string; scheduledAt: string; status: string; isHost: boolean; userName: string };

/**
 * Settings that keep classes usable on weak connections:
 * - simulcast + dynacast: each viewer receives the quality their link can carry, and unused layers aren't sent;
 * - adaptiveStream: video is sized to the tile it's shown in;
 * - audio RED + DTX: redundant audio packets survive packet loss; silence costs almost nothing.
 */
const ROOM_OPTIONS: RoomOptions = {
  adaptiveStream: true,
  dynacast: true,
  videoCaptureDefaults: { resolution: VideoPresets.h540.resolution },
  publishDefaults: {
    simulcast: true,
    videoSimulcastLayers: [VideoPresets.h180, VideoPresets.h360],
    red: true,
    dtx: true,
  },
  audioCaptureDefaults: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
};

export function MeetRoom(props: Props) {
  const router = useRouter();
  const [connection, setConnection] = useState<{ token: string; serverUrl: string; isHost: boolean } | null>(null);
  const [choices, setChoices] = useState<LocalUserChoices | null>(null);
  const [joining, setJoining] = useState(false);

  if (props.status === "ENDED" || props.status === "CANCELED") {
    return (
      <CenterCard>
        <h1 className="text-2xl font-semibold">{props.title}</h1>
        <p className="text-muted-foreground">This class has {props.status === "ENDED" ? "ended" : "been cancelled"}.</p>
        <Button asChild>
          <Link href="/live">Back to live classes</Link>
        </Button>
      </CenterCard>
    );
  }

  if (!connection || !choices) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-6 bg-slate-950 p-4 text-white" data-lk-theme="default">
        <div className="text-center">
          <p className="text-sm text-slate-400">Live class · hosted by {props.hostName}</p>
          <h1 className="text-2xl font-semibold">{props.title}</h1>
          <p className="text-sm text-slate-400">
            {new Date(props.scheduledAt).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}
          </p>
        </div>
        <div className="w-full max-w-md">
          <PreJoin
            defaults={{ username: props.userName, videoEnabled: true, audioEnabled: true }}
            joinLabel={joining ? "Joining…" : props.isHost && props.status === "SCHEDULED" ? "Start class" : "Join class"}
            userLabel="Your name"
            onSubmit={async (values) => {
              setJoining(true);
              const res = await joinLiveClass(props.code);
              setJoining(false);
              if (!res.ok) return void toast.error(res.message);
              setChoices(values);
              setConnection(res.data);
            }}
          />
        </div>
        <p className="max-w-md text-center text-xs text-slate-400">
          Tip: on a slow connection, join with the camera off. You can switch to audio-only inside the class.
        </p>
        <Link href="/live" className="flex items-center gap-1 text-sm text-slate-400 hover:text-white">
          <ArrowLeft className="size-4" /> Back
        </Link>
      </div>
    );
  }

  return (
    <LiveKitRoom
      serverUrl={connection.serverUrl}
      token={connection.token}
      connect
      audio={choices.audioEnabled ? { deviceId: choices.audioDeviceId } : false}
      video={choices.videoEnabled ? { deviceId: choices.videoDeviceId } : false}
      options={ROOM_OPTIONS}
      onDisconnected={() => router.push("/live")}
      onError={(e) => toast.error(e.message)}
      data-lk-theme="default"
      className="flex h-dvh flex-col bg-slate-950"
    >
      <ClassToolbar {...props} isHost={connection.isHost} />
      <div className="relative min-h-0 flex-1">
        <VideoConference />
        <ReactionsOverlay />
      </div>
    </LiveKitRoom>
  );
}

function CenterCard({ children }: { children: React.ReactNode }) {
  return <div className="flex min-h-dvh flex-col items-center justify-center gap-4 p-6 text-center">{children}</div>;
}

const REACTIONS = ["👍", "👏", "❤️", "😂", "🎉", "🤔"];

/** Extras on top of the standard controls: hand raise, reactions, data saver, participants, invite, end. */
function ClassToolbar({ code, title, isHost }: Props) {
  const room = useRoomContext();
  const { localParticipant } = useLocalParticipant();
  const participants = useParticipants();
  const [mode, setMode] = useState<"auto" | "saver" | "audio">("auto");
  const [panel, setPanel] = useState(false);
  const handUp = localParticipant.attributes?.hand === "up";
  const hands = participants.filter((p) => p.attributes?.hand === "up");
  const { send } = useDataChannel("reactions");

  // Apply the bandwidth mode to every remote video, including people who join later.
  const applyMode = useCallback(
    (pub: RemoteTrackPublication) => {
      if (pub.kind !== Track.Kind.Video) return;
      if (mode === "audio") pub.setEnabled(pub.source === Track.Source.ScreenShare); // keep shared slides
      else {
        pub.setEnabled(true);
        pub.setVideoQuality(mode === "saver" ? VideoQuality.LOW : VideoQuality.HIGH);
      }
    },
    [mode],
  );
  useEffect(() => {
    room.remoteParticipants.forEach((p) => p.trackPublications.forEach(applyMode));
    const onPub = (pub: RemoteTrackPublication) => applyMode(pub);
    room.on(RoomEvent.TrackPublished, onPub);
    return () => {
      room.off(RoomEvent.TrackPublished, onPub);
    };
  }, [room, applyMode]);

  const setBandwidth = async (next: typeof mode) => {
    setMode(next);
    if (next === "audio") await localParticipant.setCameraEnabled(false);
    toast.message(next === "audio" ? "Audio-only: video is paused to save data (shared screens still show)." : next === "saver" ? "Data saver: lower video quality." : "Automatic quality.");
  };

  return (
    <div className="relative flex flex-wrap items-center gap-2 border-b border-white/10 px-3 py-2 text-white">
      <p className="mr-auto min-w-0 truncate text-sm font-medium">{title}</p>

      <div className="flex items-center gap-1 rounded-full bg-white/5 p-1" role="group" aria-label="Network mode">
        {(
          [
            ["auto", "Auto", Signal],
            ["saver", "Data saver", Signal],
            ["audio", "Audio only", WifiOff],
          ] as const
        ).map(([m, label, Icon]) => (
          <button
            key={m}
            onClick={() => void setBandwidth(m)}
            aria-pressed={mode === m}
            className={cn("flex items-center gap-1 rounded-full px-2.5 py-1 text-xs", mode === m ? "bg-white text-slate-900" : "text-slate-300 hover:bg-white/10")}
          >
            <Icon className="size-3.5" /> {label}
          </button>
        ))}
      </div>

      <div className="flex items-center gap-0.5">
        {REACTIONS.map((r) => (
          <button
            key={r}
            className="rounded-full px-1.5 py-1 text-lg hover:bg-white/10"
            aria-label={`React ${r}`}
            onClick={() => {
              send(new TextEncoder().encode(JSON.stringify({ emoji: r, name: localParticipant.name })), { reliable: false });
              window.dispatchEvent(new CustomEvent("ht-reaction", { detail: { emoji: r, name: "You" } }));
            }}
          >
            {r}
          </button>
        ))}
      </div>

      <Button
        size="sm"
        variant={handUp ? "default" : "secondary"}
        onClick={() => void localParticipant.setAttributes({ hand: handUp ? "" : "up" })}
        aria-pressed={handUp}
      >
        <Hand /> {handUp ? "Lower hand" : "Raise hand"}
      </Button>

      <Button size="sm" variant="secondary" onClick={() => setPanel((p) => !p)} aria-expanded={panel}>
        <Users /> {participants.length}
        {hands.length > 0 && <span className="rounded-full bg-amber-400 px-1.5 text-xs text-slate-900">✋ {hands.length}</span>}
      </Button>

      <CopyLinkButton path={`/meet/${code}`} label="Invite" title={title} />

      {isHost && (
        <Button
          size="sm"
          variant="destructive"
          onClick={async () => {
            if (!confirm("End the class for everyone?")) return;
            const res = await endLiveClass(code);
            if (!res.ok) toast.error(res.message);
          }}
        >
          <PhoneOff /> End for all
        </Button>
      )}

      {panel && (
        <div className="absolute top-full right-2 z-50 mt-2 max-h-[60vh] w-80 overflow-y-auto rounded-xl border border-white/10 bg-slate-900 p-2 shadow-2xl">
          <p className="px-2 py-1 text-xs text-slate-400 uppercase">Participants</p>
          {[...participants]
            .sort((a, b) => Number(b.attributes?.hand === "up") - Number(a.attributes?.hand === "up"))
            .map((p) => (
              <div key={p.identity} className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-white/5">
                <span className="flex-1 truncate">
                  {p.attributes?.hand === "up" && "✋ "}
                  {p.name || "Guest"} {p.isLocal && <span className="text-slate-400">(you)</span>}
                </span>
                {!p.isMicrophoneEnabled && <MicOff className="size-3.5 text-slate-400" aria-label="Muted" />}
                {isHost && !p.isLocal && (
                  <>
                    <button
                      className="rounded p-1 hover:bg-white/10"
                      aria-label={`Mute ${p.name}`}
                      onClick={async () => {
                        const res = await hostMute(code, p.identity);
                        if (!res.ok) toast.error(res.message);
                      }}
                    >
                      <MicOff className="size-4" />
                    </button>
                    <button
                      className="rounded p-1 text-red-400 hover:bg-white/10"
                      aria-label={`Remove ${p.name}`}
                      onClick={async () => {
                        if (!confirm(`Remove ${p.name} from the class?`)) return;
                        const res = await hostRemove(code, p.identity);
                        if (!res.ok) toast.error(res.message);
                      }}
                    >
                      <UserX className="size-4" />
                    </button>
                  </>
                )}
              </div>
            ))}
        </div>
      )}
    </div>
  );
}

/** Floating emoji reactions, like Zoom's. */
function ReactionsOverlay() {
  const [items, setItems] = useState<{ id: number; emoji: string; name: string; left: number }[]>([]);
  const add = useCallback((emoji: string, name: string) => {
    const id = Date.now() + Math.random();
    setItems((xs) => [...xs.slice(-20), { id, emoji, name, left: 10 + Math.random() * 30 }]);
    setTimeout(() => setItems((xs) => xs.filter((x) => x.id !== id)), 3500);
  }, []);
  useDataChannel("reactions", (msg) => {
    try {
      const { emoji, name } = JSON.parse(new TextDecoder().decode(msg.payload)) as { emoji: string; name?: string };
      if (REACTIONS.includes(emoji)) add(emoji, name ?? "");
    } catch {}
  });
  useEffect(() => {
    const onLocal = (e: Event) => add((e as CustomEvent).detail.emoji, "You");
    window.addEventListener("ht-reaction", onLocal);
    return () => window.removeEventListener("ht-reaction", onLocal);
  }, [add]);

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
      {items.map((r) => (
        <div key={r.id} className="absolute bottom-24 flex flex-col items-center animate-out fade-out slide-out-to-top-[60vh] duration-[3500ms]" style={{ left: `${r.left}%` }}>
          <span className="text-4xl">{r.emoji}</span>
          {r.name && <span className="rounded bg-black/50 px-1.5 text-xs text-white">{r.name}</span>}
        </div>
      ))}
    </div>
  );
}

