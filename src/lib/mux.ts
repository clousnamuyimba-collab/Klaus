import "server-only";
import Mux from "@mux/ts";

let client: Mux | null = null;

export function getMux() {
  if (!client) {
    client = new Mux({
      tokenId: process.env.MUX_TOKEN_ID,
      tokenSecret: process.env.MUX_TOKEN_SECRET,
      webhookSecret: process.env.MUX_WEBHOOK_SECRET,
      jwtSigningKey: process.env.MUX_SIGNING_KEY_ID,
      jwtPrivateKey: process.env.MUX_SIGNING_PRIVATE_KEY,
    });
  }
  return client;
}

/**
 * With signing keys configured, videos are uploaded with a "signed" playback
 * policy, so a paid lesson can't be watched by copying its playback ID.
 * Without them (e.g. in development) playback is public.
 */
export function isSignedPlaybackEnabled() {
  return Boolean(process.env.MUX_SIGNING_KEY_ID && process.env.MUX_SIGNING_PRIVATE_KEY);
}

export async function getPlaybackTokens(playbackId: string) {
  if (!isSignedPlaybackEnabled()) return undefined;
  const mux = getMux();
  const [playback, thumbnail, storyboard] = await Promise.all(
    (["video", "thumbnail", "storyboard"] as const).map((type) =>
      mux.jwt.signPlaybackId(playbackId, { type, expiration: "6h" }),
    ),
  );
  return { playback, thumbnail, storyboard };
}
