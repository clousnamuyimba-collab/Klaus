import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getMux } from "@/lib/mux";
import { recomputeCourseContentStats } from "@/server/services/course-stats";

/**
 * Mux → us. Tracks a lesson video from upload to "ready", and records its
 * playback ID and real duration.
 * Mux dashboard → Settings → Webhooks → https://<domain>/api/webhooks/mux
 */
export async function POST(req: Request) {
  const body = await req.text();
  let event;
  try {
    event = await getMux().webhooks.unwrap(body, req.headers);
  } catch {
    return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
  }

  const seen = await db.webhookEvent.findUnique({ where: { id: event.id } });
  if (seen) return NextResponse.json({ received: true });

  switch (event.type) {
    case "video.upload.asset_created": {
      const upload = event.data;
      if (upload.asset_id) {
        await db.videoAsset.updateMany({
          where: { muxUploadId: upload.id },
          data: { muxAssetId: upload.asset_id, status: "PROCESSING" },
        });
      }
      break;
    }
    case "video.asset.ready": {
      const asset = event.data;
      const video = await findVideo(asset.id, asset.passthrough ?? undefined);
      if (!video) break;
      const duration = asset.duration ?? 0;
      await db.$transaction(async (tx) => {
        await tx.videoAsset.update({
          where: { id: video.id },
          data: {
            muxAssetId: asset.id,
            muxPlaybackId: asset.playback_ids?.[0]?.id ?? null,
            status: "READY",
            durationSeconds: duration,
            aspectRatio: asset.aspect_ratio ?? null,
          },
        });
        await tx.lesson.update({ where: { id: video.lessonId }, data: { durationSeconds: Math.round(duration) } });
        await recomputeCourseContentStats(video.lesson.module.courseId, tx);
      });
      break;
    }
    case "video.asset.errored": {
      const asset = event.data;
      const video = await findVideo(asset.id, asset.passthrough ?? undefined);
      if (video) await db.videoAsset.update({ where: { id: video.id }, data: { status: "ERRORED" } });
      break;
    }
  }

  await db.webhookEvent.create({ data: { id: event.id, provider: "mux", type: event.type } });
  return NextResponse.json({ received: true });
}

/** Matches by asset id, falling back to the lesson id we sent as `passthrough`. */
async function findVideo(assetId: string, lessonId?: string) {
  const select = { id: true, lessonId: true, lesson: { select: { module: { select: { courseId: true } } } } } as const;
  return (
    (await db.videoAsset.findUnique({ where: { muxAssetId: assetId }, select })) ??
    (lessonId ? await db.videoAsset.findUnique({ where: { lessonId }, select }) : null)
  );
}
