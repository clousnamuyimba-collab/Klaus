"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Award, CheckCircle2, Clock, Loader2, RotateCcw, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";
import { startQuizAttempt, submitQuizAttempt, type StartQuizResult, type SubmitQuizResult } from "@/server/actions/quiz";

type Props = {
  quizId: string;
  title: string;
  description: string | null;
  passingScore: number;
  timeLimitMinutes: number | null;
  attemptsLeft: number | null;
  questionCount: number;
  bestScore: number | null;
  alreadyPassed: boolean;
  nextHref: string | null;
  courseSlug: string;
};

type Attempt = Extract<StartQuizResult, { ok: true }>;
type Result = Extract<SubmitQuizResult, { ok: true }>;

export function QuizRunner(props: Props) {
  const router = useRouter();
  const [attempt, setAttempt] = useState<Attempt | null>(null);
  const [answers, setAnswers] = useState<Record<string, string[]>>({});
  const [result, setResult] = useState<Result | null>(null);
  const [isPending, startTransition] = useTransition();

  const start = () =>
    startTransition(async () => {
      const res = await startQuizAttempt(props.quizId);
      if (!res.ok) return void toast.error(res.message);
      setAttempt(res);
      setAnswers({});
      setResult(null);
    });

  const submit = () =>
    startTransition(async () => {
      if (!attempt) return;
      const res = await submitQuizAttempt({ attemptId: attempt.attemptId, answers });
      if (!res.ok) return void toast.error(res.message);
      setResult(res);
      window.scrollTo({ top: 0, behavior: "smooth" });
      if (res.courseCompleted) toast.success("Course complete! Your certificate is ready.");
      router.refresh();
    });

  // ── Results ─────────────────────────────────────────────────────────────
  if (attempt && result) {
    return (
      <div className="space-y-8">
        <div
          className={cn(
            "flex flex-col items-center gap-3 rounded-xl border p-8 text-center",
            result.passed ? "border-success/40 bg-success/5" : "border-destructive/30 bg-destructive/5",
          )}
        >
          {result.passed ? <CheckCircle2 className="size-12 text-success" /> : <XCircle className="size-12 text-destructive" />}
          <p className="text-4xl font-bold">{result.score}%</p>
          <p className="font-medium">
            {result.passed ? "You passed!" : `You need ${result.passingScore}% to pass. Review the lessons and try again.`}
          </p>
          <div className="mt-2 flex flex-wrap justify-center gap-2">
            {result.certificateCode && (
              <Button asChild>
                <Link href={`/verify/${result.certificateCode}`}>
                  <Award /> View your certificate
                </Link>
              </Button>
            )}
            {result.passed && props.nextHref && !result.certificateCode && (
              <Button asChild>
                <Link href={props.nextHref}>Continue to next module</Link>
              </Button>
            )}
            {!result.passed && (props.attemptsLeft === null || props.attemptsLeft > 1) && (
              <Button onClick={start} disabled={isPending}>
                <RotateCcw /> Try again
              </Button>
            )}
          </div>
        </div>
        <QuestionList attempt={attempt} answers={answers} result={result} />
      </div>
    );
  }

  // ── In progress ─────────────────────────────────────────────────────────
  if (attempt) {
    const answered = attempt.questions.filter((q) => (answers[q.id]?.length ?? 0) > 0).length;
    return (
      <div className="space-y-6">
        <div className="sticky top-0 z-10 -mx-4 flex items-center gap-4 border-b bg-background/95 px-4 py-3 backdrop-blur sm:-mx-8 sm:px-8">
          <h1 className="flex-1 truncate font-semibold">{props.title}</h1>
          <span className="text-sm text-muted-foreground tabular-nums">
            {answered}/{attempt.questions.length} answered
          </span>
          {attempt.timeLimitMinutes && <Countdown startedAt={attempt.startedAt} minutes={attempt.timeLimitMinutes} onExpire={submit} />}
        </div>
        <Progress value={(answered / attempt.questions.length) * 100} className="h-1" />
        <QuestionList attempt={attempt} answers={answers} onChange={setAnswers} />
        <div className="flex justify-end">
          <Button size="lg" onClick={submit} disabled={isPending || answered === 0}>
            {isPending && <Loader2 className="animate-spin" />} Submit answers
          </Button>
        </div>
      </div>
    );
  }

  // ── Intro ───────────────────────────────────────────────────────────────
  const outOfAttempts = props.attemptsLeft === 0;
  return (
    <div className="space-y-6 rounded-xl border p-8">
      <div>
        <p className="text-sm font-medium text-primary">Module quiz</p>
        <h1 className="mt-1 text-2xl font-semibold">{props.title}</h1>
        {props.description && <p className="mt-2 text-muted-foreground">{props.description}</p>}
      </div>
      <ul className="grid gap-2 text-sm sm:grid-cols-2">
        <li>• {props.questionCount} questions</li>
        <li>• Pass mark: {props.passingScore}%</li>
        {props.timeLimitMinutes && (
          <li className="flex items-center gap-1">
            • <Clock className="size-4" /> {props.timeLimitMinutes} minutes
          </li>
        )}
        <li>• {props.attemptsLeft === null ? "Unlimited attempts" : `${props.attemptsLeft} attempts left`}</li>
        {props.bestScore !== null && <li>• Your best score: {props.bestScore}%</li>}
      </ul>
      {props.alreadyPassed ? (
        <div className="flex flex-wrap items-center gap-3">
          <p className="flex items-center gap-2 font-medium text-success">
            <CheckCircle2 className="size-5" /> You&apos;ve passed this quiz.
          </p>
          {props.nextHref && (
            <Button asChild>
              <Link href={props.nextHref}>Continue</Link>
            </Button>
          )}
          <Button variant="outline" onClick={start} disabled={isPending || outOfAttempts}>
            Retake for practice
          </Button>
        </div>
      ) : (
        <Button size="lg" onClick={start} disabled={isPending || outOfAttempts}>
          {isPending && <Loader2 className="animate-spin" />}
          {outOfAttempts ? "No attempts left" : "Start quiz"}
        </Button>
      )}
    </div>
  );
}

function QuestionList({
  attempt,
  answers,
  onChange,
  result,
}: {
  attempt: Attempt;
  answers: Record<string, string[]>;
  onChange?: (a: Record<string, string[]>) => void;
  result?: Result;
}) {
  return (
    <ol className="space-y-6">
      {attempt.questions.map((q, i) => {
        const selected = answers[q.id] ?? [];
        const r = result?.results.find((x) => x.questionId === q.id);
        const multi = q.type === "MULTIPLE_CHOICE";
        return (
          <li key={q.id} className={cn("rounded-xl border p-5", r && (r.isCorrect ? "border-success/40" : "border-destructive/40"))}>
            <fieldset disabled={!onChange}>
              <legend className="mb-3 flex gap-2 font-medium">
                <span className="text-muted-foreground">{i + 1}.</span>
                <span className="whitespace-pre-line">{q.prompt}</span>
                {r && (r.isCorrect ? <CheckCircle2 className="ml-auto size-5 shrink-0 text-success" /> : <XCircle className="ml-auto size-5 shrink-0 text-destructive" />)}
              </legend>
              {multi && onChange && <p className="mb-2 text-xs text-muted-foreground">Select all that apply.</p>}
              <div className="space-y-2">
                {q.options.map((o) => {
                  const checked = selected.includes(o.id);
                  const isRight = r?.correctOptionIds?.includes(o.id);
                  const toggle = () => {
                    if (!onChange) return;
                    const next = multi ? (checked ? selected.filter((x) => x !== o.id) : [...selected, o.id]) : [o.id];
                    onChange({ ...answers, [q.id]: next });
                  };
                  return (
                    <label
                      key={o.id}
                      className={cn(
                        "flex cursor-pointer items-center gap-3 rounded-lg border px-4 py-3 text-sm transition hover:bg-accent",
                        checked && "border-primary bg-primary/5",
                        isRight && "border-success bg-success/10",
                        !onChange && "cursor-default hover:bg-transparent",
                      )}
                    >
                      {multi ? (
                        <Checkbox checked={checked} onCheckedChange={toggle} />
                      ) : (
                        <input type="radio" name={q.id} checked={checked} onChange={toggle} className="size-4 accent-primary" />
                      )}
                      <span className="flex-1">{o.text}</span>
                    </label>
                  );
                })}
              </div>
              {r?.explanation && <p className="mt-3 rounded-md bg-muted p-3 text-sm text-muted-foreground">{r.explanation}</p>}
            </fieldset>
          </li>
        );
      })}
    </ol>
  );
}

function Countdown({ startedAt, minutes, onExpire }: { startedAt: string; minutes: number; onExpire: () => void }) {
  const deadline = new Date(startedAt).getTime() + minutes * 60_000;
  const [left, setLeft] = useState(() => Math.max(0, deadline - Date.now()));

  useEffect(() => {
    const id = setInterval(() => {
      const ms = Math.max(0, deadline - Date.now());
      setLeft(ms);
      if (ms === 0) {
        clearInterval(id);
        onExpire();
      }
    }, 1000);
    return () => clearInterval(id);
  }, [deadline, onExpire]);

  const s = Math.ceil(left / 1000);
  return (
    <span className={cn("flex items-center gap-1 text-sm font-medium tabular-nums", s < 60 && "text-destructive")}>
      <Clock className="size-4" /> {Math.floor(s / 60)}:{String(s % 60).padStart(2, "0")}
    </span>
  );
}
