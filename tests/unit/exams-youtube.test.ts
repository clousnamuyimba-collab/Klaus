import { describe, expect, it } from "vitest";
import { attemptDeadline, gradeExam, gradeQuestion, isTimeUp, normalizeAnswer, summarize, type ExamQuestionForGrading } from "@/lib/learning/exam-grading";
import { findYouTubeId, parseYouTubeId } from "@/lib/youtube";

const q = (id: string, type: ExamQuestionForGrading["type"], correct: string[], options: string[] = [], points = 1): ExamQuestionForGrading => ({ id, type, options, correctAnswers: correct, points });

describe("exam grading", () => {
  const mc = q("a", "SINGLE_CHOICE", ["1"], ["x", "y", "z"]);
  const multi = q("b", "MULTIPLE_CHOICE", ["0", "2"], ["x", "y", "z"], 2);
  const tf = q("c", "TRUE_FALSE", ["1"], ["True", "False"]);
  const short = q("d", "SHORT_ANSWER", ["Kampala", "Kampala City"]);
  const essay = q("e", "ESSAY", [], [], 5);

  it("marks choice questions", () => {
    expect(gradeQuestion(mc, ["1"]).points).toBe(1);
    expect(gradeQuestion(mc, ["0"]).points).toBe(0);
    expect(gradeQuestion(mc, ["1", "0"]).points).toBe(0); // two picks on a single-choice question
    expect(gradeQuestion(multi, ["2", "0"]).points).toBe(2);
    expect(gradeQuestion(multi, ["0"]).points).toBe(0);
    expect(gradeQuestion(tf, ["1"]).points).toBe(1);
  });

  it("ignores invalid option indexes", () => {
    expect(gradeQuestion(mc, ["7"]).points).toBe(0);
  });

  it("matches short answers forgivingly", () => {
    expect(normalizeAnswer("  KAMPALA   city. ")).toBe("kampala city");
    expect(gradeQuestion(short, ["kampala"]).points).toBe(1);
    expect(gradeQuestion(short, ["Kampala  City!"]).points).toBe(1);
    expect(gradeQuestion(short, ["Entebbe"]).points).toBe(0);
  });

  it("leaves written essays for the teacher and scores blank ones 0", () => {
    expect(gradeQuestion(essay, ["Because…"]).points).toBeNull();
    expect(gradeQuestion(essay, ["   "]).points).toBe(0);
  });

  it("summarises with pending essays, then passes once marked", () => {
    const r = gradeExam([mc, multi, tf, short, essay], { a: ["1"], b: ["0", "2"], c: ["1"], d: ["Kampala"], e: ["An answer"] });
    expect(r).toMatchObject({ pointsEarned: 5, pointsTotal: 10, pending: true, passed: null });
    const marked = summarize({ ...r.grades, e: { points: 4, max: 5 } }, 80);
    expect(marked).toMatchObject({ pointsEarned: 9, score: 90, pending: false, passed: true });
  });

  it("keeps a teacher's essay mark when regrading", () => {
    const r = gradeExam([essay], { e: ["text"] }, { e: { points: 3, max: 5, feedback: "Good" } });
    expect(r.grades.e).toEqual({ points: 3, max: 5, feedback: "Good" });
  });

  it("enforces time limits with a grace period", () => {
    const start = new Date("2026-01-01T10:00:00Z");
    expect(isTimeUp(start, 30, null, Date.parse("2026-01-01T10:30:20Z"))).toBe(false);
    expect(isTimeUp(start, 30, null, Date.parse("2026-01-01T10:31:00Z"))).toBe(true);
    expect(isTimeUp(start, null, new Date("2026-01-01T10:10:00Z"), Date.parse("2026-01-01T10:11:00Z"))).toBe(true);
    expect(attemptDeadline(start, 60, new Date("2026-01-01T10:20:00Z"))?.toISOString()).toBe("2026-01-01T10:20:00.000Z");
    expect(attemptDeadline(start, null, null)).toBeNull();
  });
});

describe("YouTube links", () => {
  it.each([
    ["https://www.youtube.com/watch?v=dQw4w9WgXcQ", "dQw4w9WgXcQ"],
    ["https://youtu.be/dQw4w9WgXcQ?t=42", "dQw4w9WgXcQ"],
    ["https://m.youtube.com/watch?v=dQw4w9WgXcQ&feature=share", "dQw4w9WgXcQ"],
    ["https://www.youtube.com/shorts/dQw4w9WgXcQ", "dQw4w9WgXcQ"],
    ["https://www.youtube.com/embed/dQw4w9WgXcQ", "dQw4w9WgXcQ"],
    ["https://www.youtube.com/live/dQw4w9WgXcQ?si=abc", "dQw4w9WgXcQ"],
    ["youtube.com/watch?v=dQw4w9WgXcQ", "dQw4w9WgXcQ"],
    ["dQw4w9WgXcQ", "dQw4w9WgXcQ"],
  ])("parses %s", (url, id) => expect(parseYouTubeId(url)).toBe(id));

  it("rejects non-YouTube links", () => {
    expect(parseYouTubeId("https://vimeo.com/123")).toBeNull();
    expect(parseYouTubeId("https://evil.com/watch?v=dQw4w9WgXcQ")).toBeNull();
    expect(parseYouTubeId("")).toBeNull();
  });

  it("finds the first video in a chat message", () => {
    expect(findYouTubeId("Watch this (https://youtu.be/dQw4w9WgXcQ), then reply!")).toBe("dQw4w9WgXcQ");
    expect(findYouTubeId("no links here")).toBeNull();
  });
});
