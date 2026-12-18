import { describe, expect, it } from "vitest";
import { acceptWatchedDelta, computeProgressPercent, isVideoComplete, lockedModuleIds } from "@/lib/learning/progress";

describe("isVideoComplete (90% rule)", () => {
  it("completes at 90% of the duration", () => {
    expect(isVideoComplete(89, 100)).toBe(false);
    expect(isVideoComplete(90, 100)).toBe(true);
  });
  it("never completes a video with unknown length", () => {
    expect(isVideoComplete(100, 0)).toBe(false);
  });
});

describe("acceptWatchedDelta", () => {
  it("adds genuinely watched seconds", () => {
    expect(acceptWatchedDelta({ reportedDelta: 10, secondsSinceLastReport: 10, currentWatched: 20, durationSeconds: 600 })).toBe(30);
  });
  it("rejects more watch time than real time allows (at up to 2× speed)", () => {
    expect(acceptWatchedDelta({ reportedDelta: 500, secondsSinceLastReport: 10, currentWatched: 0, durationSeconds: 600 })).toBe(25);
  });
  it("never exceeds the video length or goes negative", () => {
    expect(acceptWatchedDelta({ reportedDelta: 60, secondsSinceLastReport: 120, currentWatched: 580, durationSeconds: 600 })).toBe(600);
    expect(acceptWatchedDelta({ reportedDelta: -50, secondsSinceLastReport: 10, currentWatched: 40, durationSeconds: 600 })).toBe(40);
  });
});

describe("computeProgressPercent", () => {
  it("only reports 100% when everything is done", () => {
    expect(computeProgressPercent(199, 200)).toBe(99);
    expect(computeProgressPercent(200, 200)).toBe(100);
    expect(computeProgressPercent(0, 0)).toBe(0);
    expect(computeProgressPercent(1, 3)).toBe(33);
  });
});

describe("lockedModuleIds", () => {
  it("locks every module after an unpassed quiz", () => {
    const locked = lockedModuleIds([
      { id: "m1", quizId: "q1", quizPassed: true },
      { id: "m2", quizId: "q2", quizPassed: false },
      { id: "m3", quizId: null, quizPassed: false },
      { id: "m4", quizId: "q4", quizPassed: false },
    ]);
    expect([...locked]).toEqual(["m3", "m4"]);
  });
  it("leaves modules without quizzes unlocked", () => {
    expect(lockedModuleIds([{ id: "a", quizId: null, quizPassed: false }, { id: "b", quizId: null, quizPassed: false }]).size).toBe(0);
  });
});
