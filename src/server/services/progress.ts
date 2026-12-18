import "server-only";
import { db } from "@/lib/db";
import { computeProgressPercent, lockedModuleIds } from "@/lib/learning/progress";
import { issueCertificate } from "./certificates";

/**
 * The full course structure for the classroom, with this user's progress
 * merged in and module locks applied.
 */
export async function getCourseOutline(courseId: string, userId: string) {
  const modules = await db.module.findMany({
    where: { courseId, isPublished: true },
    orderBy: { position: "asc" },
    select: {
      id: true,
      title: true,
      lessons: {
        where: { isPublished: true },
        orderBy: { position: "asc" },
        select: {
          id: true,
          title: true,
          type: true,
          durationSeconds: true,
          isFreePreview: true,
          progress: { where: { userId }, select: { isCompleted: true, lastPositionSeconds: true } },
        },
      },
      quiz: {
        select: {
          id: true,
          title: true,
          isPublished: true,
          attempts: { where: { userId, passed: true }, select: { id: true }, take: 1 },
          _count: { select: { questions: true } },
        },
      },
    },
  });

  const shaped = modules.map((m) => {
    const quiz = m.quiz?.isPublished && m.quiz._count.questions > 0 ? m.quiz : null;
    return {
      id: m.id,
      title: m.title,
      lessons: m.lessons.map((l) => ({
        id: l.id,
        title: l.title,
        type: l.type,
        durationSeconds: l.durationSeconds,
        isFreePreview: l.isFreePreview,
        isCompleted: l.progress[0]?.isCompleted ?? false,
        lastPositionSeconds: l.progress[0]?.lastPositionSeconds ?? 0,
      })),
      quiz: quiz ? { id: quiz.id, title: quiz.title, questionCount: quiz._count.questions, passed: quiz.attempts.length > 0 } : null,
    };
  });

  const locked = lockedModuleIds(shaped.map((m) => ({ id: m.id, quizId: m.quiz?.id ?? null, quizPassed: !!m.quiz?.passed })));
  const withLocks = shaped.map((m) => ({ ...m, isLocked: locked.has(m.id) }));

  const totalItems = withLocks.reduce((n, m) => n + m.lessons.length + (m.quiz ? 1 : 0), 0);
  const completedItems = withLocks.reduce(
    (n, m) => n + m.lessons.filter((l) => l.isCompleted).length + (m.quiz?.passed ? 1 : 0),
    0,
  );

  return { modules: withLocks, totalItems, completedItems, percent: computeProgressPercent(completedItems, totalItems) };
}

export type CourseOutline = Awaited<ReturnType<typeof getCourseOutline>>;

/** Lesson ids in course order, flattened — used for next/previous navigation. */
export function flattenLessons(outline: CourseOutline) {
  return outline.modules.flatMap((m) => m.lessons.map((l) => ({ ...l, moduleId: m.id, isLocked: m.isLocked })));
}

/**
 * Recomputes the cached progress on an enrollment. When it reaches 100% the
 * enrollment is marked complete, the course's completion count goes up and a
 * certificate is issued — all exactly once.
 */
export async function recalculateEnrollment(userId: string, courseId: string, lastLessonId?: string) {
  const enrollment = await db.enrollment.findUnique({
    where: { userId_courseId: { userId, courseId } },
    select: { id: true, status: true },
  });
  if (!enrollment) return null;

  const outline = await getCourseOutline(courseId, userId);
  const isComplete = outline.totalItems > 0 && outline.percent === 100;

  return db.$transaction(async (tx) => {
    await tx.enrollment.update({
      where: { id: enrollment.id },
      data: { progressPercent: outline.percent, lastAccessedAt: new Date(), ...(lastLessonId ? { lastLessonId } : {}) },
    });

    // Atomically claim the ACTIVE → COMPLETED transition. Postgres re-checks the
    // WHERE clause after a concurrent update commits, so only one request wins.
    const claimed = isComplete
      ? await tx.enrollment.updateMany({
          where: { id: enrollment.id, status: "ACTIVE" },
          data: { status: "COMPLETED", completedAt: new Date() },
        })
      : { count: 0 };
    const becameComplete = claimed.count === 1;

    let certificateCode: string | null = null;
    if (becameComplete) {
      await tx.course.update({ where: { id: courseId }, data: { completionCount: { increment: 1 } } });
      const cert = await issueCertificate(enrollment.id, tx);
      certificateCode = cert.verificationCode;
    }
    return { percent: outline.percent, becameComplete, certificateCode };
  });
}
