import "server-only";
import { db } from "@/lib/db";
import type { CurrentUser } from "@/lib/auth/rbac";
import { countByDay, dropOffCurve } from "@/lib/analytics";

/** Courses an analytics view may cover: your own (instructor) or any (admin, when a course is picked). */
async function scopeCourseIds(user: CurrentUser, courseId?: string) {
  if (courseId) {
    const course = await db.course.findUnique({ where: { id: courseId }, select: { id: true, instructorId: true } });
    if (course && (course.instructorId === user.id || user.role === "ADMIN")) return [course.id];
    return [];
  }
  const own = await db.course.findMany({ where: { instructorId: user.id }, select: { id: true } });
  return own.map((c) => c.id);
}

export async function getAnalyticsOverview(user: CurrentUser, courseId?: string) {
  const ids = await scopeCourseIds(user, courseId);
  const since = new Date(Date.now() - 30 * 86_400_000);

  const [enrollments, completions, recent, revenue, quizAgg, quizPassed, courses] = await Promise.all([
    db.enrollment.count({ where: { courseId: { in: ids } } }),
    db.enrollment.count({ where: { courseId: { in: ids }, status: "COMPLETED" } }),
    db.enrollment.findMany({ where: { courseId: { in: ids }, enrolledAt: { gte: since } }, select: { enrolledAt: true } }),
    db.payment.groupBy({
      by: ["currency"],
      where: { courseId: { in: ids }, status: "SUCCEEDED" },
      _sum: { instructorEarning: true, amount: true },
    }),
    db.quizAttempt.aggregate({
      where: { submittedAt: { not: null }, quiz: { module: { courseId: { in: ids } } } },
      _avg: { score: true },
      _count: { _all: true },
    }),
    db.quizAttempt.count({ where: { submittedAt: { not: null }, passed: true, quiz: { module: { courseId: { in: ids } } } } }),
    db.course.findMany({
      where: { id: { in: ids } },
      orderBy: { enrollmentCount: "desc" },
      select: { id: true, title: true, status: true, enrollmentCount: true, completionCount: true, avgRating: true, ratingCount: true },
    }),
  ]);

  return {
    enrollments,
    completionRate: enrollments ? Math.round((completions / enrollments) * 100) : null,
    revenue: revenue.map((r) => ({ currency: r.currency, earnings: r._sum.instructorEarning ?? 0, gross: r._sum.amount ?? 0 })),
    quizAverage: quizAgg._avg.score === null ? null : Math.round(quizAgg._avg.score),
    quizPassRate: quizAgg._count._all ? Math.round((quizPassed / quizAgg._count._all) * 100) : null,
    quizAttempts: quizAgg._count._all,
    enrollmentsByDay: countByDay(recent.map((e) => e.enrolledAt), 30),
    courses: courses.map((c) => ({ ...c, avgRating: Number(c.avgRating) })),
  };
}

/** Per-lesson engagement, video drop-off and quiz difficulty for one course. */
export async function getCourseDeepDive(courseId: string, selectedLessonId?: string) {
  const enrolled = await db.enrollment.count({ where: { courseId } });
  const modules = await db.module.findMany({
    where: { courseId },
    orderBy: { position: "asc" },
    select: {
      title: true,
      lessons: {
        orderBy: { position: "asc" },
        select: {
          id: true,
          title: true,
          type: true,
          durationSeconds: true,
          _count: { select: { progress: true } },
          progress: { where: { isCompleted: true }, select: { id: true } },
        },
      },
      quiz: {
        select: {
          id: true,
          title: true,
          passingScore: true,
          attempts: { where: { submittedAt: { not: null } }, select: { score: true, passed: true } },
          questions: {
            orderBy: { position: "asc" },
            select: { id: true, prompt: true, answers: { select: { isCorrect: true } } },
          },
        },
      },
    },
  });

  const lessons = modules.flatMap((m) =>
    m.lessons.map((l) => ({
      id: l.id,
      title: l.title,
      module: m.title,
      type: l.type,
      durationSeconds: l.durationSeconds,
      started: l._count.progress,
      completed: l.progress.length,
      completionRate: enrolled ? Math.round((l.progress.length / enrolled) * 100) : 0,
    })),
  );

  const videoLessons = lessons.filter((l) => (l.type === "VIDEO" || l.type === "YOUTUBE") && l.durationSeconds > 0);
  const selected = videoLessons.find((l) => l.id === selectedLessonId) ?? videoLessons[0];
  let dropOff: { percent: number; viewers: number }[] = [];
  if (selected) {
    const rows = await db.lessonProgress.findMany({ where: { lessonId: selected.id }, select: { furthestPositionSeconds: true } });
    dropOff = dropOffCurve(rows.map((r) => r.furthestPositionSeconds), selected.durationSeconds);
  }

  const quizzes = modules
    .filter((m) => m.quiz)
    .map((m) => {
      const q = m.quiz!;
      const attempts = q.attempts.length;
      const questions = q.questions.map((qq) => ({
        prompt: qq.prompt,
        correctRate: qq.answers.length ? Math.round((qq.answers.filter((a) => a.isCorrect).length / qq.answers.length) * 100) : null,
      }));
      const answered = questions.filter((x) => x.correctRate !== null);
      return {
        id: q.id,
        title: q.title,
        module: m.title,
        attempts,
        averageScore: attempts ? Math.round(q.attempts.reduce((s, a) => s + a.score, 0) / attempts) : null,
        passRate: attempts ? Math.round((q.attempts.filter((a) => a.passed).length / attempts) * 100) : null,
        hardest: answered.length ? answered.reduce((a, b) => (b.correctRate! < a.correctRate! ? b : a)) : null,
      };
    });

  return { enrolled, lessons, videoLessons: videoLessons.map((l) => ({ id: l.id, title: l.title })), selectedLessonId: selected?.id ?? null, dropOff, quizzes };
}
