import "server-only";
import { AccessToken, RoomServiceClient, TrackSource } from "livekit-server-sdk";

export function isLiveEnabled() {
  return Boolean(process.env.LIVEKIT_URL && process.env.LIVEKIT_API_KEY && process.env.LIVEKIT_API_SECRET);
}

/** The wss:// URL browsers connect to. */
export function liveServerUrl() {
  return process.env.LIVEKIT_URL!;
}

function httpUrl() {
  return process.env.LIVEKIT_URL!.replace(/^wss:/, "https:").replace(/^ws:/, "http:");
}

export async function createJoinToken(params: { roomName: string; identity: string; name: string; isHost: boolean; avatarUrl?: string | null }) {
  const at = new AccessToken(process.env.LIVEKIT_API_KEY, process.env.LIVEKIT_API_SECRET, {
    identity: params.identity,
    name: params.name,
    metadata: JSON.stringify({ avatarUrl: params.avatarUrl ?? null, isHost: params.isHost }),
    ttl: "6h",
  });
  at.addGrant({
    room: params.roomName,
    roomJoin: true,
    canPublish: true,
    canSubscribe: true,
    canPublishData: true,
    canUpdateOwnMetadata: true, // hand raise
    roomAdmin: params.isHost,
  });
  return at.toJwt();
}

export function roomService() {
  return new RoomServiceClient(httpUrl(), process.env.LIVEKIT_API_KEY, process.env.LIVEKIT_API_SECRET);
}

/** Mutes a participant's microphone (hosts only, enforced by the caller). */
export async function muteParticipantMic(roomName: string, identity: string) {
  const svc = roomService();
  const p = await svc.getParticipant(roomName, identity);
  const mic = p.tracks.find((t) => t.source === TrackSource.MICROPHONE);
  if (mic) await svc.mutePublishedTrack(roomName, identity, mic.sid, true);
}
