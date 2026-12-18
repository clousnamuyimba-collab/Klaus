import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { getCurrentUser, hasCourseAccess } from "@/lib/auth/rbac";
import { acceptWatchedDelta, isVideoComplete, lockedModuleIds } from "@/lib/learning/progress";
import { siteConfig } from "@/config/site";
import { recalculateEnrollment } from "@/server/services/progress";

const bodySchema = z.object({
  lessonId: z.cuid(),
  /** Current playback position, for "resume where you left off". */
  positionSeconds: z.number().min(0).max(86_400).default(0),
  /** Seconds of new, previously unwatched video since the last report. */
  watchedDelta: z.number().min(0).max(3_600).default(0),
  /** For reading lessons only: the learner pressed "Mark as complete". */
  markComplete: z.boolean().optional(),
});

/**
 * Video heartbeat + lesson completion. Called by the player every ~10 s and
 * when playback pauses or ends. Also accepts navigator.sendBeacon payloads.
 */
export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  const { lessonId, positionSeconds, watchedDelta, markComplete } = parsed.data;

  const lesson = await db.lesson.findFirst({
    where: { id: lessonId, isPublished: true, module: { isPublished: true } },
    select: {
      id: true,
      type: true,
      durationSeconds: true,
      module: { select: { id: true, courseId: true } },
      video: { select: { durationSeconds: true } },
    },
  });
  if (!lesson) return NextResponse.json({ error: "Lesson not found" }, { status: 404 });

  const courseId = lesson.module.courseId;
  // Progress is only recorded for enrolled learners (not free-preview viewers).
  if (!(await hasCourseAccess(user.id, courseId))) {
    return NextResponse.json({ error: "Not enrolled" }, { status: 403 });
  }

  // Lessons in a locked module (an earlier quiz not yet passed) can't be completed.
  const modules = await db.module.findMany({
    where: { courseId, isPublished: true },
    orderBy: { position: "asc" },
    select: {
      id: true,
      quiz: {
        select: {
          id: true,
          isPublished: true,
          _count: { select: { questions: true } },
          attempts: { where: { userId: user.id, passed: true }, select: { id: true }, take: 1 },
        },
      },
    },
  });
  const locked = lockedModuleIds(
    modules.map((m) => {
      const quiz = m.quiz?.isPublished && m.quiz._count.questions > 0 ? m.quiz : null;
      return { id: m.id, quizId: quiz?.id ?? null, quizPassed: (quiz?.attempts.length ?? 0) > 0 };
    }),
  );
  if (locked.has(lesson.module.id)) {
    return NextResponse.json({ error: "Pass the previous module's quiz first" }, { status: 403 });
  }

  const existing = await db.lessonProgress.findUnique({
    where: { userId_lessonId: { userId: user.id, lessonId } },
  });
  const duration = Math.round(lesson.video?.durationSeconds ?? lesson.durationSeconds);

  let watchedSeconds = existing?.watchedSeconds ?? 0;
  let completeNow = false;

  if (lesson.type === "VIDEO" || lesson.type === "YOUTUBE") {
    watchedSeconds = acceptWatchedDelta({
      reportedDelta: watchedDelta,
      secondsSinceLastReport: existing ? (Date.now() - existing.updatedAt.getTime()) / 1000 : null,
      currentWatched: watchedSeconds,
      durationSeconds: duration,
    });
    completeNow = isVideoComplete(watchedSeconds, duration, siteConfig.lessonCompletionThreshold);
  } else {
    completeNow = markComplete === true;
  }

  const wasCompleted = existing?.isCompleted ?? false;
  const position = Math.min(Math.floor(positionSeconds), duration || Math.floor(positionSeconds));

  await db.lessonProgress.upsert({
    where: { userId_lessonId: { userId: user.id, lessonId } },
    create: {
      userId: user.id,
      lessonId,
      watchedSeconds,
      lastPositionSeconds: position,
      furthestPositionSeconds: position,
      isCompleted: completeNow,
      completedAt: completeNow ? new Date() : null,
    },
    update: {
      watchedSeconds,
      lastPositionSeconds: position,
      furthestPositionSeconds: Math.max(existing?.furthestPositionSeconds ?? 0, position),
      ...(completeNow && !wasCompleted ? { isCompleted: true, completedAt: new Date() } : {}),
    },
  });

  const justCompleted = completeNow && !wasCompleted;
  const result = justCompleted
    ? await recalculateEnrollment(user.id, courseId, lessonId)
    : await db.enrollment
        .update({
          where: { userId_courseId: { userId: user.id, courseId } },
          data: { lastAccessedAt: new Date(), lastLessonId: lessonId },
          select: { progressPercent: true },
        })
        .then((e) => ({ percent: e.progressPercent, becameComplete: false, certificateCode: null }));

  return NextResponse.json({
    isCompleted: completeNow || wasCompleted,
    justCompleted,
    watchedPercent: duration > 0 ? Math.min(100, Math.round((watchedSeconds / duration) * 100)) : 0,
    courseProgress: result?.percent ?? 0,
    courseCompleted: result?.becameComplete ?? false,
    certificateCode: result?.certificateCode ?? null,
  });
}
