/**
 * Pure quiz grading. Runs only on the server: correct answers never reach the
 * browser before an attempt is submitted.
 */

export type GradableQuestion = {
  id: string;
  type: "SINGLE_CHOICE" | "MULTIPLE_CHOICE" | "TRUE_FALSE";
  points: number;
  options: { id: string; isCorrect: boolean }[];
};

export type QuestionResult = { questionId: string; isCorrect: boolean; selectedOptionIds: string[] };

export function gradeQuiz(questions: GradableQuestion[], answers: Record<string, string[]>, passingScore: number) {
  let pointsEarned = 0;
  let pointsTotal = 0;
  const results: QuestionResult[] = [];

  for (const q of questions) {
    pointsTotal += q.points;
    const validIds = new Set(q.options.map((o) => o.id));
    // Ignore option ids that don't belong to this question, and duplicates.
    let selected = [...new Set(answers[q.id] ?? [])].filter((id) => validIds.has(id));
    if (q.type !== "MULTIPLE_CHOICE") selected = selected.slice(0, 1);

    const correct = new Set(q.options.filter((o) => o.isCorrect).map((o) => o.id));
    // All-or-nothing: exactly the correct set must be selected.
    const isCorrect = correct.size > 0 && selected.length === correct.size && selected.every((id) => correct.has(id));
    if (isCorrect) pointsEarned += q.points;
    results.push({ questionId: q.id, isCorrect, selectedOptionIds: selected });
  }

  const score = pointsTotal > 0 ? Math.round((pointsEarned / pointsTotal) * 100) : 0;
  return { pointsEarned, pointsTotal, score, passed: pointsTotal > 0 && score >= passingScore, results };
}

/** Fisher–Yates shuffle with an injectable random source (deterministic in tests). */
export function shuffle<T>(items: readonly T[], random: () => number = Math.random): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}
