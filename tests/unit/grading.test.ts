import { describe, expect, it } from "vitest";
import { gradeQuiz, shuffle, type GradableQuestion } from "@/lib/learning/grading";

const q = (id: string, type: GradableQuestion["type"], correct: string[], all = ["a", "b", "c", "d"], points = 1): GradableQuestion => ({
  id,
  type,
  points,
  options: all.map((o) => ({ id: `${id}-${o}`, isCorrect: correct.includes(o) })),
});

describe("gradeQuiz", () => {
  const questions = [q("q1", "SINGLE_CHOICE", ["a"]), q("q2", "MULTIPLE_CHOICE", ["b", "c"]), q("q3", "TRUE_FALSE", ["a"], ["a", "b"]), q("q4", "SINGLE_CHOICE", ["d"], undefined, 2)];

  it("scores a perfect attempt 100% and passes", () => {
    const r = gradeQuiz(questions, { q1: ["q1-a"], q2: ["q2-b", "q2-c"], q3: ["q3-a"], q4: ["q4-d"] }, 80);
    expect(r).toMatchObject({ score: 100, pointsEarned: 5, pointsTotal: 5, passed: true });
  });

  it("requires the exact set of answers for multiple choice", () => {
    const partial = gradeQuiz([questions[1]!], { q2: ["q2-b"] }, 80);
    const extra = gradeQuiz([questions[1]!], { q2: ["q2-b", "q2-c", "q2-d"] }, 80);
    expect(partial.results[0]!.isCorrect).toBe(false);
    expect(extra.results[0]!.isCorrect).toBe(false);
  });

  it("weights questions by points and applies the 80% pass mark", () => {
    // 3 of 5 points = 60% → fail
    const r = gradeQuiz(questions, { q1: ["q1-a"], q2: ["q2-b", "q2-c"], q3: ["q3-a"], q4: ["q4-a"] }, 80);
    expect(r.score).toBe(60);
    expect(r.passed).toBe(false);
    // exactly 80% passes
    const r2 = gradeQuiz(questions.slice(0, 4), { q1: ["q1-a"], q2: ["q2-b"], q4: ["q4-d"], q3: ["q3-a"] }, 80);
    expect(r2.score).toBe(80);
    expect(r2.passed).toBe(true);
  });

  it("ignores option ids from other questions and extra picks on single choice", () => {
    const r = gradeQuiz([questions[0]!], { q1: ["q4-d", "q1-b", "q1-a"] }, 80);
    expect(r.results[0]!.selectedOptionIds).toEqual(["q1-b"]);
    expect(r.results[0]!.isCorrect).toBe(false);
  });

  it("never passes an empty quiz", () => {
    expect(gradeQuiz([], {}, 80)).toMatchObject({ score: 0, passed: false });
  });
});

describe("shuffle", () => {
  it("keeps every item and does not mutate the input", () => {
    const input = [1, 2, 3, 4, 5];
    const out = shuffle(input, () => 0.3);
    expect(out.sort()).toEqual([1, 2, 3, 4, 5]);
    expect(input).toEqual([1, 2, 3, 4, 5]);
  });
});
