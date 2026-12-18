"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { CheckCircle2, ChevronLeft, ChevronRight, Clock, Flag, Loader2, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Progress } from "@/components/ui/progress";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { getMyExamResult, saveExamAnswers, startExam, submitExam } from "@/server/actions/exams";
import { QuestionMedia } from "./question-media";

type Info = {
  title: string; description: string | null; teacher: string | null; questionCount: number; durationMinutes: number | null;
  opensAt: string | null; closesAt: string | null; passingScore: number; attemptsLeft: number; inProgress: boolean;
};
type Started = Extract<Awaited<ReturnType<typeof startExam>>, { ok: true }>["data"];
type Result = Extract<Awaited<ReturnType<typeof submitExam>>, { ok: true }>["data"];
type Answers = Record<string, string[]>;

export function ExamTaker({ code, info, viewAttemptId }: { code: string; info: Info; viewAttemptId: string | null }) {
  const [exam, setExam] = useState<Started | null>(null);
  const [answers, setAnswers] = useState<Answers>({});
  const [index, setIndex] = useState(0);
  const [flags, setFlags] = useState<Set<string>>(new Set());
  const [result, setResult] = useState<Result | null>(null);
  const [isPending, startTransition] = useTransition();
  const [saveState, setSaveState] = useState<"saved" | "saving" | "offline">("saved");
  const dirty = useRef(false);

  // Refs hold the latest values so a timer firing later still submits current answers.
  const examRef = useRef<Started | null>(null);
  const answersRef = useRef<Answers>({});
  useEffect(() => {
    examRef.current = exam;
    answersRef.current = answers;
  }, [exam, answers]);

  const finish = (auto = false) =>
    startTransition(async () => {
      const current = examRef.current;
      if (!current) return;
      const res = await submitExam(current.attemptId, answersRef.current);
      if (!res.ok) return void toast.error(res.message);
      if (auto) toast.message("Time's up — your exam was submitted.");
      setResult(res.data);
      window.scrollTo({ top: 0 });
    });

  useEffect(() => {
    if (!viewAttemptId) return;
    void getMyExamResult(viewAttemptId).then((r) => (r.ok ? setResult(r.data) : toast.error(r.message)));
  }, [viewAttemptId]);

  // Autosave a second after the last change, so a dropped connection loses almost nothing.
  useEffect(() => {
    if (!exam || !dirty.current) return;
    setSaveState("saving");
    const t = setTimeout(async () => {
      const res = await saveExamAnswers(exam.attemptId, answers).catch(() => null);
      if (!res) return setSaveState("offline");
      if (!res.ok) {
        toast.error(res.message);
        if (res.message.startsWith("Time is up")) void finish(true);
        return;
      }
      dirty.current = false;
      setSaveState("saved");
    }, 1000);
    return () => clearTimeout(t);
  }, [answers, exam]);

  const setAnswer = (qid: string, value: string[]) => {
    dirty.current = true;
    setAnswers((a) => ({ ...a, [qid]: value }));
  };

  // ── Result ──────────────────────────────────────────────────────────────
  if (result) return <ResultView result={result} title={info.title} />;

  // ── Intro ───────────────────────────────────────────────────────────────
  if (!exam) {
    const notOpen = info.opensAt && new Date(info.opensAt) > new Date();
    const closed = info.closesAt && new Date(info.closesAt) < new Date();
    return (
      <div className="mx-auto max-w-2xl space-y-6 rounded-2xl border p-8">
        <div>
          <p className="text-sm font-medium text-primary">Exam{info.teacher && ` · set by ${info.teacher}`}</p>
          <h1 className="mt-1 text-3xl font-bold">{info.title}</h1>
        </div>
        {info.description && <p className="whitespace-pre-line text-muted-foreground">{info.description}</p>}
        <ul className="grid gap-2 text-sm sm:grid-cols-2">
          <li>📝 {info.questionCount} questions</li>
          <li>⏱️ {info.durationMinutes ? `${info.durationMinutes} minutes` : "No time limit"}</li>
          <li>🎯 Pass mark {info.passingScore}%</li>
          <li>🔁 {info.attemptsLeft} attempt{info.attemptsLeft === 1 ? "" : "s"} left</li>
          {info.closesAt && <li className="sm:col-span-2">📅 Closes {new Date(info.closesAt).toLocaleString()}</li>}
        </ul>
        <p className="rounded-md bg-muted p-3 text-sm text-muted-foreground">
          Your answers save automatically. If your connection drops, reopen this page to carry on.
          {info.durationMinutes && " The timer keeps running once you start."}
        </p>
        <Button
          size="lg"
          className="w-full"
          disabled={isPending || info.attemptsLeft === 0 || !!notOpen || !!closed}
          onClick={() =>
            startTransition(async () => {
              const res = await startExam(code);
              if (!res.ok) return void toast.error(res.message);
              setExam(res.data);
              setAnswers(res.data.answers ?? {});
            })
          }
        >
          {isPending && <Loader2 className="animate-spin" />}
          {notOpen ? `Opens ${new Date(info.opensAt!).toLocaleString()}` : closed ? "This exam has closed" : info.attemptsLeft === 0 ? "No attempts left" : info.inProgress ? "Continue exam" : "Start exam"}
        </Button>
      </div>
    );
  }

  // ── Taking ──────────────────────────────────────────────────────────────
  const q = exam.questions[index]!;
  const answered = exam.questions.filter((x) => (answers[x.id] ?? []).some((v) => v.trim())).length;
  const current = answers[q.id] ?? [];

  return (
    <div className="mx-auto grid max-w-5xl gap-6 lg:grid-cols-[1fr_220px]">
      <div className="space-y-5">
        <div className="sticky top-16 z-10 -mx-4 flex items-center gap-3 border-b bg-background/95 px-4 py-2 backdrop-blur">
          <p className="min-w-0 flex-1 truncate font-medium">{info.title}</p>
          <span className="text-xs text-muted-foreground">
            {saveState === "saving" ? "Saving…" : saveState === "offline" ? "⚠ Offline — will retry" : "✓ Saved"}
          </span>
          {exam.deadline && <Countdown deadline={exam.deadline} onExpire={() => finish(true)} />}
        </div>
        <Progress value={(answered / exam.questions.length) * 100} className="h-1.5" />

        <div className="space-y-5 rounded-2xl border p-6">
          <div className="flex items-start gap-3">
            <span className="text-sm font-semibold text-muted-foreground">Question {index + 1} of {exam.questions.length}</span>
            <span className="flex-1" />
            <span className="text-xs text-muted-foreground">{q.points} point{q.points === 1 ? "" : "s"}</span>
            <button
              onClick={() => setFlags((f) => { const n = new Set(f); if (n.has(q.id)) n.delete(q.id); else n.add(q.id); return n; })}
              className={cn("flex items-center gap-1 text-xs", flags.has(q.id) ? "text-amber-600" : "text-muted-foreground")}
              aria-pressed={flags.has(q.id)}
            >
              <Flag className="size-3.5" /> {flags.has(q.id) ? "Flagged" : "Flag for review"}
            </button>
          </div>
          <p className="text-lg whitespace-pre-line">{q.prompt}</p>
          {q.mediaUrl && <QuestionMedia url={q.mediaUrl} />}

          {(q.type === "SINGLE_CHOICE" || q.type === "TRUE_FALSE" || q.type === "MULTIPLE_CHOICE") && (
            <div className="space-y-2">
              {q.type === "MULTIPLE_CHOICE" && <p className="text-xs text-muted-foreground">Select all that apply.</p>}
              {q.options.map((opt, oi) => {
                const v = String(oi);
                const checked = current.includes(v);
                const toggle = () =>
                  setAnswer(q.id, q.type === "MULTIPLE_CHOICE" ? (checked ? current.filter((c) => c !== v) : [...current, v]) : [v]);
                return (
                  <label key={oi} className={cn("flex cursor-pointer items-center gap-3 rounded-xl border px-4 py-3 transition hover:bg-accent", checked && "border-primary bg-primary/5 ring-1 ring-primary")}>
                    {q.type === "MULTIPLE_CHOICE" ? (
                      <Checkbox checked={checked} onCheckedChange={toggle} />
                    ) : (
                      <input type="radio" name={q.id} checked={checked} onChange={toggle} className="size-4 accent-primary" />
                    )}
                    <span className="flex size-6 items-center justify-center rounded-full bg-muted text-xs font-medium">{String.fromCharCode(65 + oi)}</span>
                    <span className="flex-1">{opt}</span>
                  </label>
                );
              })}
            </div>
          )}
          {q.type === "SHORT_ANSWER" && (
            <Input value={current[0] ?? ""} onChange={(e) => setAnswer(q.id, [e.target.value])} placeholder="Type your answer" aria-label="Your answer" className="h-11 text-base" />
          )}
          {q.type === "ESSAY" && (
            <div className="space-y-1">
              <Textarea value={current[0] ?? ""} onChange={(e) => setAnswer(q.id, [e.target.value])} rows={10} placeholder="Write your answer…" aria-label="Your answer" className="text-base" />
              <p className="text-right text-xs text-muted-foreground">{(current[0] ?? "").trim().split(/\s+/).filter(Boolean).length} words</p>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between">
          <Button variant="outline" disabled={index === 0} onClick={() => setIndex((i) => i - 1)}><ChevronLeft /> Previous</Button>
          {index < exam.questions.length - 1 ? (
            <Button onClick={() => setIndex((i) => i + 1)}>Next <ChevronRight /></Button>
          ) : (
            <SubmitButton unanswered={exam.questions.length - answered} flagged={flags.size} pending={isPending} onSubmit={() => finish()} />
          )}
        </div>
      </div>

      <aside className="space-y-3 lg:sticky lg:top-20 lg:self-start">
        <p className="text-sm font-medium">Questions</p>
        <div className="grid grid-cols-6 gap-1.5 lg:grid-cols-5">
          {exam.questions.map((x, i) => {
            const done = (answers[x.id] ?? []).some((v) => v.trim());
            return (
              <button
                key={x.id}
                onClick={() => setIndex(i)}
                aria-label={`Question ${i + 1}${done ? ", answered" : ""}${flags.has(x.id) ? ", flagged" : ""}`}
                aria-current={i === index}
                className={cn(
                  "relative flex aspect-square items-center justify-center rounded-md border text-sm",
                  done && "border-primary bg-primary/10",
                  i === index && "ring-2 ring-primary",
                )}
              >
                {i + 1}
                {flags.has(x.id) && <span className="absolute -top-1 -right-1 size-2.5 rounded-full bg-amber-500" />}
              </button>
            );
          })}
        </div>
        <p className="text-xs text-muted-foreground">{answered} of {exam.questions.length} answered</p>
        <SubmitButton unanswered={exam.questions.length - answered} flagged={flags.size} pending={isPending} onSubmit={() => finish()} variant="outline" />
      </aside>
    </div>
  );
}

function SubmitButton({ unanswered, flagged, pending, onSubmit, variant = "default" }: { unanswered: number; flagged: number; pending: boolean; onSubmit: () => void; variant?: "default" | "outline" }) {
  return (
    <Button
      variant={variant}
      className={variant === "outline" ? "w-full" : ""}
      disabled={pending}
      onClick={() => {
        const warn = [unanswered && `${unanswered} unanswered`, flagged && `${flagged} flagged`].filter(Boolean).join(" and ");
        if (confirm(warn ? `You have ${warn} question(s). Submit anyway?` : "Submit your exam? You can't change answers afterwards.")) onSubmit();
      }}
    >
      {pending && <Loader2 className="animate-spin" />} Submit exam
    </Button>
  );
}

function Countdown({ deadline, onExpire }: { deadline: string; onExpire: () => void }) {
  const end = new Date(deadline).getTime();
  const [left, setLeft] = useState(() => end - Date.now());
  const fired = useRef(false);
  useEffect(() => {
    const id = setInterval(() => {
      const ms = end - Date.now();
      setLeft(ms);
      if (ms <= 0 && !fired.current) {
        fired.current = true;
        onExpire();
      }
    }, 1000);
    return () => clearInterval(id);
  }, [end, onExpire]);
  const s = Math.max(0, Math.ceil(left / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return (
    <span className={cn("flex items-center gap-1 rounded-full px-2.5 py-1 text-sm font-semibold tabular-nums", s < 300 ? "bg-destructive/10 text-destructive" : "bg-muted")} role="timer" aria-live={s < 60 ? "assertive" : "off"}>
      <Clock className="size-4" /> {h > 0 && `${h}:`}{String(m).padStart(h ? 2 : 1, "0")}:{String(s % 60).padStart(2, "0")}
    </span>
  );
}

function ResultView({ result, title }: { result: Result; title: string }) {
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className={cn("space-y-2 rounded-2xl border p-8 text-center", result.passed ? "border-success/40 bg-success/5" : result.passed === false ? "border-destructive/30 bg-destructive/5" : "")}>
        <p className="text-sm text-muted-foreground">{title}</p>
        {result.pendingReview ? (
          <>
            <Clock className="mx-auto size-12 text-amber-500" />
            <h1 className="text-2xl font-bold">Submitted — waiting for marking</h1>
            <p className="text-muted-foreground">Your teacher will mark the written answers. Check back on the Exams page.</p>
          </>
        ) : result.score === null ? (
          <>
            <CheckCircle2 className="mx-auto size-12 text-success" />
            <h1 className="text-2xl font-bold">Exam submitted</h1>
            <p className="text-muted-foreground">Your teacher will share the results.</p>
          </>
        ) : (
          <>
            {result.passed ? <CheckCircle2 className="mx-auto size-12 text-success" /> : <XCircle className="mx-auto size-12 text-destructive" />}
            <p className="text-5xl font-bold">{result.score}%</p>
            <p className="font-medium">{result.passed ? "You passed! 🎉" : `Pass mark is ${result.passingScore}%. Keep going — you've got this.`}</p>
          </>
        )}
        <Button variant="outline" asChild><Link href="/exams">Back to exams</Link></Button>
      </div>

      {result.review && (
        <ol className="space-y-4">
          {result.review.map((r, i) => {
            const correct = r.points !== null && r.points === r.max;
            const choice = r.options.length > 0;
            return (
              <li key={r.id} className={cn("space-y-2 rounded-xl border p-5", r.points === null ? "" : correct ? "border-success/40" : "border-destructive/30")}>
                <div className="flex items-start gap-2">
                  <p className="flex-1 font-medium whitespace-pre-line"><span className="text-muted-foreground">{i + 1}.</span> {r.prompt}</p>
                  <span className="text-sm whitespace-nowrap tabular-nums">{r.points === null ? "Awaiting mark" : `${r.points}/${r.max}`}</span>
                </div>
                {choice ? (
                  <ul className="space-y-1 text-sm">
                    {r.options.map((o, oi) => {
                      const mine = r.yourAnswer.includes(String(oi));
                      const right = r.correctAnswers.includes(String(oi));
                      return (
                        <li key={oi} className={cn("rounded-md px-3 py-1.5", right && "bg-success/10 font-medium", mine && !right && "bg-destructive/10 line-through")}>
                          {right ? "✓ " : mine ? "✗ " : ""}{o} {mine && <span className="text-xs text-muted-foreground">(your answer)</span>}
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <div className="space-y-1 text-sm">
                    <p className="rounded-md bg-muted p-2 whitespace-pre-line">{r.yourAnswer[0] || <em className="text-muted-foreground">No answer</em>}</p>
                    {r.type === "SHORT_ANSWER" && !correct && r.correctAnswers.length > 0 && <p className="text-success">Accepted answer: {r.correctAnswers[0]}</p>}
                  </div>
                )}
                {r.feedback && <p className="rounded-md bg-primary/5 p-2 text-sm"><b>Teacher&apos;s feedback:</b> {r.feedback}</p>}
                {r.explanation && r.type !== "ESSAY" && <p className="text-sm text-muted-foreground">{r.explanation}</p>}
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
