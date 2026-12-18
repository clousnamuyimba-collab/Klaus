import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireRole } from "@/lib/auth/rbac";
import { isAiEnabled } from "@/lib/ai";
import { ExamBuilder } from "@/components/exams/exam-builder";

export const metadata: Metadata = { title: "Edit exam" };

export default async function EditExamPage({ params }: { params: Promise<{ examId: string }> }) {
  const user = await requireRole("INSTRUCTOR");
  const { examId } = await params;
  const exam = await db.exam.findUnique({ where: { id: examId }, include: { questions: { orderBy: { position: "asc" } }, _count: { select: { attempts: true } } } });
  if (!exam || (exam.creatorId !== user.id && user.role !== "ADMIN")) notFound();
  const groups = await db.chatGroup.findMany({ where: { members: { some: { userId: user.id } } }, select: { id: true, name: true }, orderBy: { name: "asc" } });

  return (
    <ExamBuilder
      examId={exam.id}
      accessCode={exam.accessCode}
      attemptCount={exam._count.attempts}
      aiEnabled={isAiEnabled()}
      groups={groups}
      initial={{
        title: exam.title,
        description: exam.description ?? "",
        groupId: exam.groupId,
        opensAt: exam.opensAt?.toISOString() ?? null,
        closesAt: exam.closesAt?.toISOString() ?? null,
        durationMinutes: exam.durationMinutes,
        passingScore: exam.passingScore,
        maxAttempts: exam.maxAttempts,
        shuffleQuestions: exam.shuffleQuestions,
        showResults: exam.showResults,
        isPublished: exam.isPublished,
        questions: exam.questions.map((q) => ({
          id: q.id,
          type: q.type,
          prompt: q.prompt,
          mediaUrl: q.mediaUrl ?? "",
          options: q.options,
          correctAnswers: q.correctAnswers,
          points: q.points,
          explanation: q.explanation ?? "",
        })),
      }}
    />
  );
}
