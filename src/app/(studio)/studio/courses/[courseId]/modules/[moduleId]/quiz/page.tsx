import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { getQuizForEditing } from "@/server/queries/studio";
import { QuizEditor } from "@/components/studio/quiz-editor";
import { siteConfig } from "@/config/site";

type Props = { params: Promise<{ courseId: string; moduleId: string }> };

export default async function QuizEditorPage({ params }: Props) {
  const { courseId, moduleId } = await params;
  const mod = await getQuizForEditing(moduleId);
  if (!mod || mod.courseId !== courseId) notFound();
  const q = mod.quiz;

  return (
    <div className="space-y-6">
      <Link href={`/studio/courses/${courseId}/curriculum`} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ChevronLeft className="size-4" /> Back to curriculum
      </Link>
      <QuizEditor
        moduleId={mod.id}
        hasQuiz={!!q}
        attemptCount={q?._count.attempts ?? 0}
        initial={{
          title: q?.title ?? `${mod.title}: quiz`,
          description: q?.description ?? "",
          passingScore: q?.passingScore ?? siteConfig.defaultPassingScore,
          timeLimitMinutes: q?.timeLimitMinutes ?? null,
          maxAttempts: q?.maxAttempts ?? null,
          shuffleQuestions: q?.shuffleQuestions ?? true,
          isPublished: q?.isPublished ?? false,
          questions:
            q?.questions.map((x) => ({
              id: x.id,
              type: x.type,
              prompt: x.prompt,
              explanation: x.explanation ?? "",
              points: x.points,
              options: x.options.map((o) => ({ id: o.id, text: o.text, isCorrect: o.isCorrect })),
            })) ?? [],
        }}
      />
    </div>
  );
}
