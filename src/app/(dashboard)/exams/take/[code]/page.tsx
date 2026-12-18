import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth/rbac";
import { ExamTaker } from "@/components/exams/exam-taker";

export const metadata: Metadata = { title: "Exam", robots: { index: false } };

export default async function TakeExamPage({ params, searchParams }: { params: Promise<{ code: string }>; searchParams: Promise<{ attempt?: string }> }) {
  const user = await requireUser();
  const [{ code }, { attempt }] = await Promise.all([params, searchParams]);
  const exam = await db.exam.findUnique({
    where: { accessCode: code },
    select: {
      id: true, title: true, description: true, isPublished: true, durationMinutes: true, opensAt: true, closesAt: true,
      passingScore: true, maxAttempts: true, creator: { select: { name: true } }, _count: { select: { questions: true } },
      attempts: { where: { userId: user.id }, select: { id: true, status: true } },
    },
  });
  if (!exam || !exam.isPublished) notFound();
  const inProgress = exam.attempts.some((a) => a.status === "IN_PROGRESS");

  return (
    <ExamTaker
      code={code}
      viewAttemptId={attempt && exam.attempts.some((a) => a.id === attempt) ? attempt : null}
      info={{
        title: exam.title,
        description: exam.description,
        teacher: exam.creator.name,
        questionCount: exam._count.questions,
        durationMinutes: exam.durationMinutes,
        opensAt: exam.opensAt?.toISOString() ?? null,
        closesAt: exam.closesAt?.toISOString() ?? null,
        passingScore: exam.passingScore,
        attemptsLeft: Math.max(0, exam.maxAttempts - exam.attempts.length) + (inProgress ? 1 : 0),
        inProgress,
      }}
    />
  );
}
