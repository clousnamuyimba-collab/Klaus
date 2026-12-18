/**
 * Pure exam grading (no database) — unit tested.
 * Choice questions store the indexes of correct options as strings ("0", "2").
 * Short-answer questions store the accepted answers; matching ignores case,
 * extra spaces and trailing punctuation. Essays are marked by the teacher.
 */
export type ExamQuestionForGrading = {
  id: string;
  type: "SINGLE_CHOICE" | "MULTIPLE_CHOICE" | "TRUE_FALSE" | "SHORT_ANSWER" | "ESSAY";
  options: string[];
  correctAnswers: string[];
  points: number;
};
export type Answers = Record<string, string[]>;
export type Grade = { points: number | null; max: number; feedback?: string };
export type Grades = Record<string, Grade>;

export function normalizeAnswer(s: string) {
  return s
    .normalize("NFKC")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[.,;:!?'"]+$/g, "")
    .trim();
}

export function gradeQuestion(q: ExamQuestionForGrading, answer: string[] | undefined): Grade {
  const given = (answer ?? []).map((a) => a.trim()).filter(Boolean);
  if (q.type === "ESSAY") return { points: given.length ? null : 0, max: q.points }; // blank essays score 0
  if (q.type === "SHORT_ANSWER") {
    const accepted = new Set(q.correctAnswers.map(normalizeAnswer));
    return { points: given[0] && accepted.has(normalizeAnswer(given[0])) ? q.points : 0, max: q.points };
  }
  const valid = new Set(q.options.map((_, i) => String(i)));
  const picked = [...new Set(given.filter((g) => valid.has(g)))];
  const correct = new Set(q.correctAnswers);
  const ok =
    q.type === "MULTIPLE_CHOICE"
      ? picked.length === correct.size && picked.every((p) => correct.has(p))
      : picked.length === 1 && correct.has(picked[0]!);
  return { points: ok ? q.points : 0, max: q.points };
}

export function gradeExam(questions: ExamQuestionForGrading[], answers: Answers, existing: Grades = {}) {
  const grades: Grades = {};
  for (const q of questions) {
    const auto = gradeQuestion(q, answers[q.id]);
    // Keep a teacher's mark on an essay if one was already given.
    grades[q.id] = q.type === "ESSAY" && existing[q.id]?.points != null ? { ...existing[q.id]!, max: q.points } : auto;
  }
  return summarize(grades);
}

export function summarize(grades: Grades, passingScore?: number) {
  const values = Object.values(grades);
  const pointsTotal = values.reduce((n, g) => n + g.max, 0);
  const pointsEarned = values.reduce((n, g) => n + (g.points ?? 0), 0);
  const pending = values.some((g) => g.points === null);
  const score = pointsTotal ? Math.round((pointsEarned / pointsTotal) * 100) : 0;
  return {
    grades,
    pointsEarned,
    pointsTotal,
    score,
    pending,
    passed: passingScore === undefined || pending ? null : score >= passingScore,
  };
}

/** Whether an attempt's time is up (with a small grace period for slow connections). */
export function isTimeUp(startedAt: Date, durationMinutes: number | null, closesAt: Date | null, now = Date.now(), graceMs = 30_000) {
  const byDuration = durationMinutes ? startedAt.getTime() + durationMinutes * 60_000 + graceMs < now : false;
  const byClose = closesAt ? closesAt.getTime() + graceMs < now : false;
  return byDuration || byClose;
}

/** When the attempt must end: the earlier of its duration and the exam's closing time. */
export function attemptDeadline(startedAt: Date, durationMinutes: number | null, closesAt: Date | null) {
  const times = [durationMinutes ? startedAt.getTime() + durationMinutes * 60_000 : null, closesAt?.getTime() ?? null].filter(
    (t): t is number => t !== null,
  );
  return times.length ? new Date(Math.min(...times)) : null;
}
