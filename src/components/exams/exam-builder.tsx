"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, ImageIcon, Loader2, Plus, Sparkles, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { CopyLinkButton } from "@/components/shared/copy-link-button";
import { UploadButton } from "@/components/studio/uploads";
import { cn } from "@/lib/utils";
import { deleteExam, generateExamQuestions, saveExam } from "@/server/actions/exams";
import { QuestionMedia } from "./question-media";

type QType = "SINGLE_CHOICE" | "MULTIPLE_CHOICE" | "TRUE_FALSE" | "SHORT_ANSWER" | "ESSAY";
type Q = { id?: string; type: QType; prompt: string; mediaUrl: string; options: string[]; correctAnswers: string[]; points: number; explanation: string };
type Settings = {
  title: string;
  description: string;
  groupId: string | null;
  opensAt: string | null;
  closesAt: string | null;
  durationMinutes: number | null;
  passingScore: number;
  maxAttempts: number;
  shuffleQuestions: boolean;
  showResults: boolean;
  isPublished: boolean;
};

const TYPE_LABELS: Record<QType, string> = {
  SINGLE_CHOICE: "Multiple choice (one answer)",
  MULTIPLE_CHOICE: "Checkboxes (several answers)",
  TRUE_FALSE: "True / False",
  SHORT_ANSWER: "Short answer (auto-marked)",
  ESSAY: "Essay / long answer (you mark)",
};

const blank = (type: QType = "SINGLE_CHOICE"): Q => ({
  type,
  prompt: "",
  mediaUrl: "",
  options: type === "SINGLE_CHOICE" || type === "MULTIPLE_CHOICE" ? ["", "", "", ""] : [],
  correctAnswers: type === "TRUE_FALSE" ? ["0"] : [],
  points: type === "ESSAY" ? 5 : 1,
  explanation: "",
});

/** <input type="datetime-local"> value in the browser's own time zone. */
const toLocalInput = (iso: string | null) => {
  if (!iso) return "";
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};

type Props = {
  examId: string;
  accessCode: string;
  attemptCount: number;
  aiEnabled: boolean;
  groups: { id: string; name: string }[];
  initial: Settings & { questions: Q[] };
};

export function ExamBuilder({ examId, accessCode, attemptCount, aiEnabled, groups, initial }: Props) {
  const router = useRouter();
  const { questions: initialQs, ...initialSettings } = initial;
  const [s, setS] = useState<Settings>(initialSettings);
  const [qs, setQs] = useState<Q[]>(initialQs.length ? initialQs : [blank()]);
  const [aiOpen, setAiOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  const total = qs.reduce((n, q) => n + (q.points || 0), 0);

  const setQ = (i: number, patch: Partial<Q>) => setQs((all) => all.map((q, j) => (j === i ? { ...q, ...patch } : q)));
  const move = (i: number, d: -1 | 1) =>
    setQs((all) => {
      const j = i + d;
      if (j < 0 || j >= all.length) return all;
      const next = [...all];
      [next[i], next[j]] = [next[j]!, next[i]!];
      return next;
    });

  const save = (publish?: boolean) =>
    startTransition(async () => {
      const settings = { ...s, isPublished: publish ?? s.isPublished };
      const res = await saveExam(examId, {
        ...settings,
        opensAt: settings.opensAt || null,
        closesAt: settings.closesAt || null,
        questions: qs.map((q) => ({ ...q, options: q.options, correctAnswers: q.correctAnswers.filter(Boolean) })),
      });
      if (!res.ok) return void toast.error(res.message);
      setS(settings);
      toast.success(publish ? "Exam published — copy the link to share it." : "Saved");
      router.refresh();
    });

  return (
    <div className="space-y-8 pb-24">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="flex-1 text-2xl font-bold tracking-tight">Edit exam</h1>
        {s.isPublished && <CopyLinkButton path={`/exams/take/${accessCode}`} label="Copy exam link" title={s.title} />}
        <Button variant="outline" asChild>
          <a href={`/exams/${examId}/results`}>Results ({attemptCount})</a>
        </Button>
      </div>

      {/* ── Settings ─────────────────────────────────────────── */}
      <section className="grid gap-5 rounded-xl border p-5 sm:grid-cols-2">
        <div className="space-y-2 sm:col-span-2">
          <Label htmlFor="title">Title</Label>
          <Input id="title" value={s.title} onChange={(e) => setS({ ...s, title: e.target.value })} />
        </div>
        <div className="space-y-2 sm:col-span-2">
          <Label htmlFor="desc">Instructions for students</Label>
          <Textarea id="desc" rows={3} value={s.description} onChange={(e) => setS({ ...s, description: e.target.value })} placeholder="e.g. Answer all questions. Calculators allowed." />
        </div>
        <div className="space-y-2">
          <Label htmlFor="dur">Time limit (minutes, blank = none)</Label>
          <Input id="dur" type="number" min={1} value={s.durationMinutes ?? ""} onChange={(e) => setS({ ...s, durationMinutes: e.target.value ? Number(e.target.value) : null })} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="pass">Pass mark (%)</Label>
          <Input id="pass" type="number" min={1} max={100} value={s.passingScore} onChange={(e) => setS({ ...s, passingScore: Number(e.target.value) })} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="opens">Opens (optional)</Label>
          <Input id="opens" type="datetime-local" value={toLocalInput(s.opensAt)} onChange={(e) => setS({ ...s, opensAt: e.target.value ? new Date(e.target.value).toISOString() : null })} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="closes">Closes (optional)</Label>
          <Input id="closes" type="datetime-local" value={toLocalInput(s.closesAt)} onChange={(e) => setS({ ...s, closesAt: e.target.value ? new Date(e.target.value).toISOString() : null })} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="att">Attempts allowed</Label>
          <Input id="att" type="number" min={1} max={20} value={s.maxAttempts} onChange={(e) => setS({ ...s, maxAttempts: Number(e.target.value) })} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="grp">Who can take it</Label>
          <select id="grp" value={s.groupId ?? ""} onChange={(e) => setS({ ...s, groupId: e.target.value || null })} className="h-9 w-full rounded-md border bg-background px-3 text-sm">
            <option value="">Anyone with the link (signed in)</option>
            {groups.map((g) => (
              <option key={g.id} value={g.id}>Only members of “{g.name}”</option>
            ))}
          </select>
        </div>
        <label className="flex items-center gap-2 text-sm"><Switch checked={s.shuffleQuestions} onCheckedChange={(v) => setS({ ...s, shuffleQuestions: v })} /> Shuffle question order</label>
        <label className="flex items-center gap-2 text-sm"><Switch checked={s.showResults} onCheckedChange={(v) => setS({ ...s, showResults: v })} /> Show score and answers after submitting</label>
      </section>

      {attemptCount > 0 && (
        <p className="rounded-md bg-amber-100 px-3 py-2 text-sm text-amber-950 dark:bg-amber-950 dark:text-amber-100">
          Students have already taken this exam. Editing questions doesn&apos;t change past marks; deleting a question removes it from their results.
        </p>
      )}

      {/* ── AI generator ─────────────────────────────────────── */}
      {aiEnabled && (
        <section className="rounded-xl border border-primary/30 bg-primary/5 p-5">
          {aiOpen ? (
            <AiGenerator
              onAdd={(generated) => {
                setQs((all) => [...all.filter((q) => q.prompt.trim()), ...generated]);
                setAiOpen(false);
                toast.success(`${generated.length} questions added. Review them, then save.`);
              }}
              onClose={() => setAiOpen(false)}
            />
          ) : (
            <button onClick={() => setAiOpen(true)} className="flex w-full items-center gap-3 text-left">
              <Sparkles className="size-6 text-primary" />
              <span>
                <span className="block font-medium">Generate questions with AI</span>
                <span className="text-sm text-muted-foreground">From a topic or your own notes — then edit anything you like.</span>
              </span>
            </button>
          )}
        </section>
      )}

      {/* ── Questions ────────────────────────────────────────── */}
      <ol className="space-y-5">
        {qs.map((q, i) => (
          <li key={q.id ?? `new-${i}`} className="space-y-4 rounded-xl border p-5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold">Q{i + 1}</span>
              <select
                value={q.type}
                aria-label="Question type"
                onChange={(e) => {
                  const type = e.target.value as QType;
                  const fresh = blank(type);
                  setQ(i, { type, options: fresh.options.length && q.options.length ? q.options : fresh.options, correctAnswers: fresh.correctAnswers, points: type === "ESSAY" && q.points === 1 ? 5 : q.points });
                }}
                className="h-8 rounded-md border bg-background px-2 text-sm"
              >
                {Object.entries(TYPE_LABELS).map(([v, l]) => (
                  <option key={v} value={v}>{l}</option>
                ))}
              </select>
              <label className="flex items-center gap-1 text-sm text-muted-foreground">
                Points <Input type="number" min={1} max={100} value={q.points} onChange={(e) => setQ(i, { points: Number(e.target.value) })} className="h-8 w-16" />
              </label>
              <span className="flex-1" />
              <Button variant="ghost" size="icon" className="size-8" onClick={() => move(i, -1)} aria-label="Move up"><ArrowUp className="size-4" /></Button>
              <Button variant="ghost" size="icon" className="size-8" onClick={() => move(i, 1)} aria-label="Move down"><ArrowDown className="size-4" /></Button>
              <Button variant="ghost" size="icon" className="size-8" onClick={() => setQs((all) => all.filter((_, j) => j !== i))} aria-label="Delete question"><Trash2 className="size-4 text-destructive" /></Button>
            </div>

            <Textarea rows={2} value={q.prompt} onChange={(e) => setQ(i, { prompt: e.target.value })} placeholder="Type the question" aria-label={`Question ${i + 1}`} />

            {/* Media: one tap to upload a picture, or paste a YouTube link */}
            <div className="space-y-2">
              {q.mediaUrl ? (
                <div className="relative max-w-md">
                  <QuestionMedia url={q.mediaUrl} />
                  <Button variant="secondary" size="icon" className="absolute top-2 right-2 size-7" onClick={() => setQ(i, { mediaUrl: "" })} aria-label="Remove media"><X className="size-4" /></Button>
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  <UploadButton
                    endpoint="examImage"
                    content={{ button: () => <span className="flex items-center gap-1.5 text-sm"><ImageIcon className="size-4" /> Add picture</span> }}
                    appearance={{ button: "h-8 bg-secondary text-secondary-foreground px-3 rounded-md w-auto", allowedContent: "hidden" }}
                    onClientUploadComplete={(files) => files[0] && setQ(i, { mediaUrl: files[0].ufsUrl })}
                    onUploadError={(e) => {
                      toast.error(e.message);
                    }}
                  />
                  <Input placeholder="…or paste a YouTube link" className="h-8 max-w-xs" onBlur={(e) => e.target.value && setQ(i, { mediaUrl: e.target.value.trim() })} aria-label="YouTube link" />
                </div>
              )}
            </div>

            <AnswerEditor q={q} onChange={(patch) => setQ(i, patch)} />

            <Textarea
              rows={2}
              value={q.explanation}
              onChange={(e) => setQ(i, { explanation: e.target.value })}
              placeholder={q.type === "ESSAY" ? "Marking guide: what a good answer includes (helps you and the AI mark)" : "Explanation shown after submitting (optional)"}
              aria-label="Explanation"
            />
          </li>
        ))}
      </ol>

      <Button variant="outline" onClick={() => setQs((all) => [...all, blank()])}><Plus /> Add question</Button>

      {/* ── Sticky save bar ──────────────────────────────────── */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t bg-background/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-3 px-4 py-3 sm:px-6">
          <p className="flex-1 text-sm text-muted-foreground">{qs.length} questions · {total} points · {s.isPublished ? "Published" : "Draft"}</p>
          <Button
            variant="ghost"
            className="text-destructive"
            disabled={isPending}
            onClick={() => confirm("Delete this exam and all results?") && startTransition(async () => void (await deleteExam(examId)))}
          >
            Delete
          </Button>
          <Button variant="outline" disabled={isPending} onClick={() => save()}>{isPending && <Loader2 className="animate-spin" />} Save</Button>
          {s.isPublished ? (
            <Button variant="secondary" disabled={isPending} onClick={() => save(false)}>Unpublish</Button>
          ) : (
            <Button disabled={isPending} onClick={() => save(true)}>Publish</Button>
          )}
        </div>
      </div>
    </div>
  );
}

function AnswerEditor({ q, onChange }: { q: Q; onChange: (p: Partial<Q>) => void }) {
  if (q.type === "ESSAY") return <p className="text-sm text-muted-foreground">Students type a long answer. You mark it from the Results page (AI can suggest a mark).</p>;
  if (q.type === "SHORT_ANSWER") {
    return (
      <div className="space-y-2">
        <Label>Accepted answers (one per line — capital letters and extra spaces are ignored)</Label>
        <Textarea rows={2} value={q.correctAnswers.join("\n")} onChange={(e) => onChange({ correctAnswers: e.target.value.split("\n") })} placeholder={"Kampala\nKampala city"} />
      </div>
    );
  }
  if (q.type === "TRUE_FALSE") {
    return (
      <div className="flex gap-2" role="radiogroup" aria-label="Correct answer">
        {["True", "False"].map((label, i) => (
          <button key={label} type="button" role="radio" aria-checked={q.correctAnswers[0] === String(i)} onClick={() => onChange({ correctAnswers: [String(i)] })}
            className={cn("rounded-md border px-4 py-2 text-sm", q.correctAnswers[0] === String(i) && "border-success bg-success/10 font-medium")}>
            {q.correctAnswers[0] === String(i) && "✓ "}{label}
          </button>
        ))}
      </div>
    );
  }
  const multi = q.type === "MULTIPLE_CHOICE";
  return (
    <fieldset className="space-y-2">
      <legend className="mb-1 text-xs text-muted-foreground">Tap the circle next to the correct answer{multi ? "s" : ""}.</legend>
      {q.options.map((o, oi) => {
        const correct = q.correctAnswers.includes(String(oi));
        return (
          <div key={oi} className="flex items-center gap-2">
            <button
              type="button"
              aria-label={`Mark option ${oi + 1} correct`}
              aria-pressed={correct}
              onClick={() =>
                onChange({
                  correctAnswers: multi ? (correct ? q.correctAnswers.filter((c) => c !== String(oi)) : [...q.correctAnswers, String(oi)]) : [String(oi)],
                })
              }
              className={cn("flex size-6 shrink-0 items-center justify-center rounded-full border text-xs", correct && "border-success bg-success text-white")}
            >
              {correct ? "✓" : String.fromCharCode(65 + oi)}
            </button>
            <Input value={o} onChange={(e) => onChange({ options: q.options.map((x, k) => (k === oi ? e.target.value : x)) })} placeholder={`Option ${String.fromCharCode(65 + oi)}`} />
            {q.options.length > 2 && (
              <Button variant="ghost" size="icon" className="size-8" aria-label="Remove option"
                onClick={() => onChange({
                  options: q.options.filter((_, k) => k !== oi),
                  correctAnswers: q.correctAnswers.filter((c) => c !== String(oi)).map((c) => (Number(c) > oi ? String(Number(c) - 1) : c)),
                })}>
                <X className="size-4" />
              </Button>
            )}
          </div>
        );
      })}
      {q.options.length < 10 && <Button variant="ghost" size="sm" onClick={() => onChange({ options: [...q.options, ""] })}><Plus /> Add option</Button>}
    </fieldset>
  );
}

function AiGenerator({ onAdd, onClose }: { onAdd: (qs: Q[]) => void; onClose: () => void }) {
  const [topic, setTopic] = useState("");
  const [notes, setNotes] = useState("");
  const [count, setCount] = useState(10);
  const [difficulty, setDifficulty] = useState<"easy" | "medium" | "hard">("medium");
  const [types, setTypes] = useState<QType[]>(["SINGLE_CHOICE", "TRUE_FALSE", "SHORT_ANSWER"]);
  const [isPending, startTransition] = useTransition();

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <Sparkles className="size-5 text-primary" />
        <h2 className="flex-1 font-semibold">Generate questions with AI</h2>
        <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close"><X /></Button>
      </div>
      <Input value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="Topic, e.g. “Photosynthesis for Senior 2”" aria-label="Topic" />
      <Textarea rows={4} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="…or paste your notes / a lesson here (optional)" aria-label="Notes" />
      <div className="flex flex-wrap items-center gap-4 text-sm">
        <label className="flex items-center gap-2">How many <Input type="number" min={1} max={30} value={count} onChange={(e) => setCount(Number(e.target.value))} className="h-8 w-16" /></label>
        <label className="flex items-center gap-2">Difficulty
          <select value={difficulty} onChange={(e) => setDifficulty(e.target.value as typeof difficulty)} className="h-8 rounded-md border bg-background px-2">
            <option value="easy">Easy</option><option value="medium">Medium</option><option value="hard">Hard</option>
          </select>
        </label>
      </div>
      <div className="flex flex-wrap gap-2">
        {(Object.keys(TYPE_LABELS) as QType[]).map((t) => (
          <button key={t} type="button" aria-pressed={types.includes(t)} onClick={() => setTypes((ts) => (ts.includes(t) ? ts.filter((x) => x !== t) : [...ts, t]))}
            className={cn("rounded-full border px-3 py-1 text-xs", types.includes(t) && "border-primary bg-primary/10 font-medium")}>
            {TYPE_LABELS[t]}
          </button>
        ))}
      </div>
      <Button
        disabled={isPending || types.length === 0 || (!topic.trim() && !notes.trim())}
        onClick={() =>
          startTransition(async () => {
            const res = await generateExamQuestions({ topic: topic || undefined, sourceText: notes || undefined, count, difficulty, types });
            if (!res.ok) return void toast.error(res.message);
            onAdd(res.data.map((q) => ({ type: q.type, prompt: q.prompt, mediaUrl: "", options: q.options, correctAnswers: q.correctAnswers, points: q.points, explanation: q.explanation ?? "" })));
          })
        }
      >
        {isPending ? <><Loader2 className="animate-spin" /> Writing questions…</> : <><Sparkles /> Generate</>}
      </Button>
    </div>
  );
}
