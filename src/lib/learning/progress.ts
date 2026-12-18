/**
 * Pure progress rules — no database, so they are easy to unit test.
 */

export const DEFAULT_COMPLETION_THRESHOLD = 0.9;

/** A video lesson is complete once `threshold` (90%) of its length has actually been watched. */
export function isVideoComplete(watchedSeconds: number, durationSeconds: number, threshold = DEFAULT_COMPLETION_THRESHOLD) {
  if (durationSeconds <= 0) return false;
  return watchedSeconds >= durationSeconds * threshold;
}

/**
 * Guards against inflated progress: a client can't report more newly watched
 * seconds than real time has passed since its last report (plus some slack for
 * network delay), and the total can never exceed the video's length.
 */
export function acceptWatchedDelta(params: {
  reportedDelta: number;
  secondsSinceLastReport: number | null;
  currentWatched: number;
  durationSeconds: number;
  maxPlaybackRate?: number;
}) {
  const { reportedDelta, secondsSinceLastReport, currentWatched, durationSeconds, maxPlaybackRate = 2 } = params;
  const slack = 5;
  const allowed =
    secondsSinceLastReport === null ? 30 : Math.max(0, secondsSinceLastReport * maxPlaybackRate + slack);
  const delta = Math.max(0, Math.min(Math.floor(reportedDelta), allowed));
  const cap = durationSeconds > 0 ? durationSeconds : Number.MAX_SAFE_INTEGER;
  return Math.min(cap, currentWatched + delta);
}

export function computeProgressPercent(completedItems: number, totalItems: number) {
  if (totalItems <= 0) return 0;
  const pct = Math.floor((completedItems / totalItems) * 100);
  // Only report 100% when literally everything is done.
  return completedItems >= totalItems ? 100 : Math.min(99, pct);
}

/**
 * A module is locked until every earlier module's quiz has been passed.
 * Returns the ids of locked modules.
 */
export function lockedModuleIds(modules: { id: string; quizId: string | null; quizPassed: boolean }[]) {
  const locked = new Set<string>();
  let blocked = false;
  for (const m of modules) {
    if (blocked) locked.add(m.id);
    if (m.quizId && !m.quizPassed) blocked = true;
  }
  return locked;
}
