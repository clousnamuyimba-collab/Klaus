import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { db } from "@/lib/db";
import { requireRole } from "@/lib/auth/rbac";
import { isAiEnabled } from "@/lib/ai";
import { EssayMarker } from "@/components/exams/essay-marker";
import { CopyLinkButton } from "@/components/shared/copy-link-button";
import type { Grades } from "@/lib/learning/exam-grading";

export const metadata: Metadata = { title: "Exam results" };

export default async function ExamResultsPage({ params, searchParams }: { params: Promise<{ examId: string }>; searchParams: Promise<{ attempt?: string }> }) {
  const user = await requireRole("INSTRUCTOR");
  const [{ examId }, { attempt: openAttempt }] = await Promise.all([params, searchParams]);
  const exam = await db.exam.findUnique({
    where: { id: examId },
    include: {
      questions: { orderBy: { position: "asc" } },
      attempts: { where: { status: { not: "IN_PROGRESS" } }, orderBy: { submittedAt: "desc" }, include: { user: { select: { name: true, email: true } } } },
    },
  });
  if (!exam || (exam.creatorId !== user.id && user.role !== "ADMIN")) notFound();

  const graded = exam.attempts.filter((a) => a.status === "GRADED");
  const avg = graded.length ? Math.round(graded.reduce((n, a) => n + (a.score ?? 0), 0) / graded.length) : null;
  const passRate = graded.length ? Math.round((graded.filter((a) => a.passed).length / graded.length) * 100) : null;
  const selected = exam.attempts.find((a) => a.id === openAttempt);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex-1">
          <h1 className="text-3xl font-bold tracking-tight">{exam.title}</h1>
          <p className="text-muted-foreground">Results</p>
        </div>
        {exam.isPublished && <CopyLinkButton path={`/exams/take/${exam.accessCode}`} label="Copy exam link" />}
        <Button variant="outline" asChild><Link href={`/exams/${exam.id}/edit`}>Edit exam</Link></Button>
      </div>

      <div className="grid gap-4 sm:grid-cols-4">
        {[
          ["Submissions", String(exam.attempts.length)],
          ["Waiting for marking", String(exam.attempts.length - graded.length)],
          ["Average score", avg === null ? "—" : `${avg}%`],
          ["Pass rate", passRate === null ? "—" : `${passRate}%`],
        ].map(([l, v]) => (
          <div key={l} className="rounded-xl border p-4">
            <p className="text-sm text-muted-foreground">{l}</p>
            <p className="text-2xl font-bold">{v}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-[340px_1fr]">
        <ul className="divide-y self-start rounded-xl border">
          {exam.attempts.length === 0 && <li className="p-4 text-sm text-muted-foreground">No submissions yet.</li>}
          {exam.attempts.map((a) => (
            <li key={a.id}>
              <Link href={`?attempt=${a.id}`} className={`flex items-center gap-2 p-3 text-sm hover:bg-accent ${a.id === openAttempt ? "bg-accent" : ""}`}>
                <span className="min-w-0 flex-1 truncate">{a.user.name ?? a.user.email}</span>
                {a.status === "SUBMITTED" ? <Badge variant="warning">To mark</Badge> : <Badge variant={a.passed ? "success" : "destructive"}>{a.score}%</Badge>}
              </Link>
            </li>
          ))}
        </ul>

        {selected ? (
          <div className="space-y-4">
            <h2 className="font-semibold">{selected.user.name ?? selected.user.email} · submitted {selected.submittedAt?.toLocaleString("en-GB")}</h2>
            {exam.questions.map((q, i) => {
              const ans = ((selected.answers as Record<string, string[]>)[q.id] ?? []);
              const g = ((selected.grades ?? {}) as Grades)[q.id];
              return (
                <div key={q.id} className="space-y-2 rounded-xl border p-4">
                  <div className="flex gap-2">
                    <p className="flex-1 font-medium whitespace-pre-line">{i + 1}. {q.prompt}</p>
                    <span className="text-sm tabular-nums">{g?.points == null ? "—" : g.points}/{q.points}</span>
                  </div>
                  {q.options.length > 0 ? (
                    <p className="text-sm">Answer: {ans.map((x) => q.options[Number(x)] ?? x).join(", ") || <em>none</em>} · Correct: {q.correctAnswers.map((x) => q.options[Number(x)]).join(", ")}</p>
                  ) : (
                    <p className="rounded-md bg-muted p-2 text-sm whitespace-pre-line">{ans[0] || <em>No answer</em>}</p>
                  )}
                  {(q.type === "ESSAY" || q.type === "SHORT_ANSWER") && ans[0] && (
                    <EssayMarker attemptId={selected.id} questionId={q.id} max={q.points} initialPoints={g?.points ?? null} initialFeedback={g?.feedback ?? ""} aiEnabled={isAiEnabled() && q.type === "ESSAY"} />
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">Choose a submission to see answers{exam.questions.some((q) => q.type === "ESSAY") ? " and mark essays" : ""}.</p>
        )}
      </div>
    </div>
  );
}
