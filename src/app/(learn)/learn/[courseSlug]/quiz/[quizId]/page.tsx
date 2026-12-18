import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { getLearnContext } from "@/server/queries/learn";
import { getCourseOutline } from "@/server/services/progress";
import { QuizRunner } from "@/components/quiz/quiz-runner";

type Props = { params: Promise<{ courseSlug: string; quizId: string }> };

export default async function QuizPage({ params }: Props) {
  const { courseSlug, quizId } = await params;
  const ctx = await getLearnContext(courseSlug);
  if (!ctx || !ctx.isEnrolled) notFound();

  const outline = await getCourseOutline(ctx.course.id, ctx.user.id);
  const moduleIndex = outline.modules.findIndex((m) => m.quiz?.id === quizId);
  const owner = outline.modules[moduleIndex];
  if (!owner?.quiz || owner.isLocked) notFound();

  const [quiz, attempts] = await Promise.all([
    db.quiz.findUniqueOrThrow({
      where: { id: quizId },
      select: { title: true, description: true, passingScore: true, timeLimitMinutes: true, maxAttempts: true },
    }),
    db.quizAttempt.findMany({
      where: { quizId, userId: ctx.user.id, submittedAt: { not: null } },
      orderBy: { submittedAt: "desc" },
      select: { score: true, passed: true, submittedAt: true },
    }),
  ]);

  const nextModule = outline.modules[moduleIndex + 1];
  const nextLessonId = nextModule?.lessons[0]?.id;

  return (
    <div className="mx-auto max-w-3xl p-4 sm:p-8">
      <QuizRunner
        quizId={quizId}
        title={quiz.title}
        description={quiz.description}
        passingScore={quiz.passingScore}
        timeLimitMinutes={quiz.timeLimitMinutes}
        attemptsLeft={quiz.maxAttempts ? Math.max(0, quiz.maxAttempts - attempts.length) : null}
        questionCount={owner.quiz.questionCount}
        bestScore={attempts.length ? Math.max(...attempts.map((a) => a.score)) : null}
        alreadyPassed={owner.quiz.passed}
        nextHref={nextLessonId ? `/learn/${courseSlug}/${nextLessonId}` : null}
        courseSlug={courseSlug}
      />
    </div>
  );
}
