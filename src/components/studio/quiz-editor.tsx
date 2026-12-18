"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, Loader2, Plus, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import type { QuizInput } from "@/lib/validations/studio";
import { deleteQuiz, saveQuiz } from "@/server/actions/studio";

type Question = QuizInput["questions"][number];
type QType = Question["type"];

const blankQuestion = (type: QType = "SINGLE_CHOICE"): Question => ({
  type,
  prompt: "",
  explanation: "",
  points: 1,
  options:
    type === "TRUE_FALSE"
      ? [
          { text: "True", isCorrect: true },
          { text: "False", isCorrect: false },
        ]
      : [
          { text: "", isCorrect: true },
          { text: "", isCorrect: false },
          { text: "", isCorrect: false },
        ],
});

type Props = { moduleId: string; hasQuiz: boolean; attemptCount: number; initial: QuizInput };

export function QuizEditor({ moduleId, hasQuiz, attemptCount, initial }: Props) {
  const router = useRouter();
  const [quiz, setQuiz] = useState(initial);
  const [isPending, startTransition] = useTransition();

  const setQ = (i: number, patch: Partial<Question>) =>
    setQuiz((q) => ({ ...q, questions: q.questions.map((x, j) => (j === i ? { ...x, ...patch } : x)) }));
  const move = (i: number, dir: -1 | 1) =>
    setQuiz((q) => {
      const qs = [...q.questions];
      const j = i + dir;
      if (j < 0 || j >= qs.length) return q;
      [qs[i], qs[j]] = [qs[j]!, qs[i]!];
      return { ...q, questions: qs };
    });

  const save = () =>
    startTransition(async () => {
      const res = await saveQuiz(moduleId, quiz);
      if (!res.ok) return void toast.error(res.message);
      toast.success("Quiz saved");
      router.refresh();
    });

  return (
    <div className="space-y-8">
      <section className="grid gap-5 rounded-xl border p-5 sm:grid-cols-2">
        <div className="space-y-2 sm:col-span-2">
          <Label htmlFor="qt">Quiz title</Label>
          <Input id="qt" value={quiz.title} onChange={(e) => setQuiz({ ...quiz, title: e.target.value })} />
        </div>
        <div className="space-y-2 sm:col-span-2">
          <Label htmlFor="qd">Instructions (optional)</Label>
          <Textarea id="qd" rows={2} value={quiz.description} onChange={(e) => setQuiz({ ...quiz, description: e.target.value })} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="ps">Pass mark (%)</Label>
          <Input id="ps" type="number" min={1} max={100} value={quiz.passingScore} onChange={(e) => setQuiz({ ...quiz, passingScore: Number(e.target.value) })} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="tl">Time limit in minutes (blank = none)</Label>
          <Input
            id="tl"
            type="number"
            min={1}
            value={quiz.timeLimitMinutes ?? ""}
            onChange={(e) => setQuiz({ ...quiz, timeLimitMinutes: e.target.value ? Number(e.target.value) : null })}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="ma">Max attempts (blank = unlimited)</Label>
          <Input
            id="ma"
            type="number"
            min={1}
            value={quiz.maxAttempts ?? ""}
            onChange={(e) => setQuiz({ ...quiz, maxAttempts: e.target.value ? Number(e.target.value) : null })}
          />
        </div>
        <div className="flex flex-col justify-end gap-3">
          <label className="flex items-center gap-2 text-sm">
            <Switch checked={quiz.shuffleQuestions} onCheckedChange={(v) => setQuiz({ ...quiz, shuffleQuestions: v })} /> Shuffle question order
          </label>
          <label className="flex items-center gap-2 text-sm">
            <Switch checked={quiz.isPublished} onCheckedChange={(v) => setQuiz({ ...quiz, isPublished: v })} /> Published (learners must pass it)
          </label>
        </div>
      </section>

      {attemptCount > 0 && (
        <p className="rounded-md bg-warning/15 px-3 py-2 text-sm">
          Learners have made {attemptCount} attempts. Editing answers doesn&apos;t change past scores; deleting a question removes its answer history.
        </p>
      )}

      <ol className="space-y-5">
        {quiz.questions.map((q, i) => (
          <li key={q.id ?? `new-${i}`} className="space-y-4 rounded-xl border p-5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold">Question {i + 1}</span>
              <select
                className="h-8 rounded-md border bg-transparent px-2 text-sm"
                value={q.type}
                aria-label="Question type"
                onChange={(e) => {
                  const type = e.target.value as QType;
                  setQ(i, type === "TRUE_FALSE" ? { type, options: blankQuestion("TRUE_FALSE").options } : { type });
                }}
              >
                <option value="SINGLE_CHOICE">One correct answer</option>
                <option value="MULTIPLE_CHOICE">Several correct answers</option>
                <option value="TRUE_FALSE">True / false</option>
              </select>
              <label className="flex items-center gap-1 text-sm text-muted-foreground">
                Points
                <Input type="number" min={1} max={100} className="h-8 w-16" value={q.points} onChange={(e) => setQ(i, { points: Number(e.target.value) })} />
              </label>
              <div className="ml-auto flex gap-1">
                <Button variant="ghost" size="icon" className="size-8" aria-label="Move up" onClick={() => move(i, -1)}>
                  <ArrowUp className="size-4" />
                </Button>
                <Button variant="ghost" size="icon" className="size-8" aria-label="Move down" onClick={() => move(i, 1)}>
                  <ArrowDown className="size-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-8"
                  aria-label="Delete question"
                  onClick={() => setQuiz((s) => ({ ...s, questions: s.questions.filter((_, j) => j !== i) }))}
                >
                  <Trash2 className="size-4 text-destructive" />
                </Button>
              </div>
            </div>
            <Textarea rows={2} placeholder="Question" aria-label={`Question ${i + 1} prompt`} value={q.prompt} onChange={(e) => setQ(i, { prompt: e.target.value })} />

            <fieldset className="space-y-2">
              <legend className="mb-1 text-xs text-muted-foreground">Tick the correct answer{q.type === "MULTIPLE_CHOICE" ? "s" : ""}.</legend>
              {q.options.map((o, oi) => (
                <div key={o.id ?? `o-${oi}`} className="flex items-center gap-2">
                  <Checkbox
                    checked={o.isCorrect}
                    aria-label={`Mark option ${oi + 1} correct`}
                    onCheckedChange={(v) =>
                      setQ(i, {
                        options: q.options.map((x, k) =>
                          k === oi ? { ...x, isCorrect: !!v } : q.type === "MULTIPLE_CHOICE" ? x : { ...x, isCorrect: v ? false : x.isCorrect },
                        ),
                      })
                    }
                  />
                  <Input
                    value={o.text}
                    placeholder={`Option ${oi + 1}`}
                    aria-label={`Option ${oi + 1}`}
                    disabled={q.type === "TRUE_FALSE"}
                    onChange={(e) => setQ(i, { options: q.options.map((x, k) => (k === oi ? { ...x, text: e.target.value } : x)) })}
                  />
                  {q.type !== "TRUE_FALSE" && q.options.length > 2 && (
                    <Button variant="ghost" size="icon" className="size-8" aria-label="Remove option" onClick={() => setQ(i, { options: q.options.filter((_, k) => k !== oi) })}>
                      <X className="size-4" />
                    </Button>
                  )}
                </div>
              ))}
              {q.type !== "TRUE_FALSE" && q.options.length < 8 && (
                <Button variant="ghost" size="sm" onClick={() => setQ(i, { options: [...q.options, { text: "", isCorrect: false }] })}>
                  <Plus /> Add option
                </Button>
              )}
            </fieldset>
            <Textarea
              rows={2}
              placeholder="Explanation shown after a learner passes (optional)"
              aria-label="Explanation"
              value={q.explanation}
              onChange={(e) => setQ(i, { explanation: e.target.value })}
            />
          </li>
        ))}
      </ol>

      <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={() => setQuiz((s) => ({ ...s, questions: [...s.questions, blankQuestion()] }))}>
          <Plus /> Add question
        </Button>
        <Button onClick={save} disabled={isPending}>
          {isPending && <Loader2 className="animate-spin" />} Save quiz
        </Button>
        {hasQuiz && (
          <Button
            variant="ghost"
            className="ml-auto text-destructive"
            disabled={isPending}
            onClick={() => {
              if (!confirm("Delete this quiz and all its attempts?")) return;
              startTransition(async () => {
                const res = await deleteQuiz(moduleId);
                if (!res.ok) return void toast.error(res.message);
                toast.success("Quiz deleted");
                router.back();
              });
            }}
          >
            <Trash2 /> Delete quiz
          </Button>
        )}
      </div>
    </div>
  );
}
