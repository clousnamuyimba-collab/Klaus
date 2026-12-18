"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { assertUser, AuthError, hasCourseAccess } from "@/lib/auth/rbac";
import { gradeQuiz, shuffle } from "@/lib/learning/grading";
import { lockedModuleIds } from "@/lib/learning/progress";
import { recalculateEnrollment } from "@/server/services/progress";

type ActionError = { ok: false; message: string };

async function loadQuizForUser(quizId: string, userId: string) {
  const quiz = await db.quiz.findFirst({
    where: { id: quizId, isPublished: true, module: { isPublished: true } },
    select: {
      id: true,
      title: true,
      passingScore: true,
      timeLimitMinutes: true,
      maxAttempts: true,
      shuffleQuestions: true,
      module: { select: { id: true, courseId: true, course: { select: { slug: true } } } },
    },
  });
  if (!quiz) return null;
  if (!(await hasCourseAccess(userId, quiz.module.courseId))) return null;

  // The quiz's own module must be unlocked.
  const modules = await db.module.findMany({
    where: { courseId: quiz.module.courseId, isPublished: true },
    orderBy: { position: "asc" },
    select: {
      id: true,
      quiz: { select: { id: true, isPublished: true, attempts: { where: { userId, passed: true }, select: { id: true }, take: 1 } } },
    },
  });
  const locked = lockedModuleIds(
    modules.map((m) => ({
      id: m.id,
      quizId: m.quiz?.isPublished ? m.quiz.id : null,
      quizPassed: (m.quiz?.attempts.length ?? 0) > 0,
    })),
  );
  if (locked.has(quiz.module.id)) return null;
  return quiz;
}

/** Starts (or resumes) an attempt and returns the questions WITHOUT the answers. */
export async function startQuizAttempt(rawQuizId: unknown) {
  const quizId = z.cuid().parse(rawQuizId);
  let user;
  try {
    user = await assertUser();
  } catch (e) {
    if (e instanceof AuthError) return { ok: false, message: e.message } satisfies ActionError;
    throw e;
  }

  const quiz = await loadQuizForUser(quizId, user.id);
  if (!quiz) return { ok: false, message: "This quiz isn't available." } satisfies ActionError;

  const submittedCount = await db.quizAttempt.count({ where: { quizId, userId: user.id, submittedAt: { not: null } } });
  if (quiz.maxAttempts && submittedCount >= quiz.maxAttempts) {
    return { ok: false, message: "You've used all your attempts for this quiz." } satisfies ActionError;
  }

  // Resume an unfinished attempt if it's still within its time limit.
  const open = await db.quizAttempt.findFirst({
    where: { quizId, userId: user.id, submittedAt: null },
    orderBy: { startedAt: "desc" },
  });
  const expired =
    open && quiz.timeLimitMinutes ? Date.now() - open.startedAt.getTime() > quiz.timeLimitMinutes * 60_000 : false;
  const attempt = open && !expired ? open : await db.quizAttempt.create({ data: { quizId, userId: user.id } });

  const questions = await db.question.findMany({
    where: { quizId },
    orderBy: { position: "asc" },
    select: {
      id: true,
      type: true,
      prompt: true,
      points: true,
      options: { orderBy: { position: "asc" }, select: { id: true, text: true } }, // no isCorrect!
    },
  });

  return {
    ok: true as const,
    attemptId: attempt.id,
    startedAt: attempt.startedAt.toISOString(),
    timeLimitMinutes: quiz.timeLimitMinutes,
    questions: quiz.shuffleQuestions ? shuffle(questions) : questions,
  };
}

const submitSchema = z.object({
  attemptId: z.cuid(),
  answers: z.record(z.string(), z.array(z.string()).max(20)),
});

/** Grades an attempt on the server. Correct answers are revealed only after a pass. */
export async function submitQuizAttempt(input: unknown) {
  const parsed = submitSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Invalid submission." } satisfies ActionError;
  const { attemptId, answers } = parsed.data;

  let user;
  try {
    user = await assertUser();
  } catch (e) {
    if (e instanceof AuthError) return { ok: false, message: e.message } satisfies ActionError;
    throw e;
  }

  const attempt = await db.quizAttempt.findFirst({
    where: { id: attemptId, userId: user.id },
    select: { id: true, quizId: true, startedAt: true, submittedAt: true },
  });
  if (!attempt) return { ok: false, message: "Attempt not found." } satisfies ActionError;
  if (attempt.submittedAt) return { ok: false, message: "This attempt was already submitted." } satisfies ActionError;

  const quiz = await loadQuizForUser(attempt.quizId, user.id);
  if (!quiz) return { ok: false, message: "This quiz isn't available." } satisfies ActionError;

  if (quiz.timeLimitMinutes) {
    const graceMs = 30_000;
    if (Date.now() - attempt.startedAt.getTime() > quiz.timeLimitMinutes * 60_000 + graceMs) {
      await db.quizAttempt.update({ where: { id: attempt.id }, data: { submittedAt: new Date(), score: 0, passed: false } });
      return { ok: false, message: "Time ran out for this attempt. Please start a new one." } satisfies ActionError;
    }
  }

  const questions = await db.question.findMany({
    where: { quizId: quiz.id },
    orderBy: { position: "asc" },
    select: {
      id: true,
      type: true,
      points: true,
      explanation: true,
      options: { select: { id: true, isCorrect: true } },
    },
  });

  const graded = gradeQuiz(questions, answers, quiz.passingScore);

  // Claim the attempt atomically so a double-click can't grade it twice.
  const claimed = await db.quizAttempt.updateMany({
    where: { id: attempt.id, submittedAt: null },
    data: {
      submittedAt: new Date(),
      score: graded.score,
      pointsEarned: graded.pointsEarned,
      pointsTotal: graded.pointsTotal,
      passed: graded.passed,
    },
  });
  if (claimed.count === 0) return { ok: false, message: "This attempt was already submitted." } satisfies ActionError;

  await db.attemptAnswer.createMany({
    data: graded.results.map((r) => ({
      attemptId: attempt.id,
      questionId: r.questionId,
      selectedOptionIds: r.selectedOptionIds,
      isCorrect: r.isCorrect,
    })),
  });

  const progress = graded.passed ? await recalculateEnrollment(user.id, quiz.module.courseId) : null;
  revalidatePath(`/learn/${quiz.module.course.slug}`, "layout");

  return {
    ok: true as const,
    score: graded.score,
    passed: graded.passed,
    passingScore: quiz.passingScore,
    courseCompleted: progress?.becameComplete ?? false,
    certificateCode: progress?.certificateCode ?? null,
    results: graded.results.map((r) => {
      const q = questions.find((x) => x.id === r.questionId)!;
      return {
        questionId: r.questionId,
        isCorrect: r.isCorrect,
        // Reveal the right answers and explanations only once the learner has passed.
        correctOptionIds: graded.passed ? q.options.filter((o) => o.isCorrect).map((o) => o.id) : undefined,
        explanation: graded.passed ? q.explanation : undefined,
      };
    }),
  };
}

export type StartQuizResult = Awaited<ReturnType<typeof startQuizAttempt>>;
export type SubmitQuizResult = Awaited<ReturnType<typeof submitQuizAttempt>>;
