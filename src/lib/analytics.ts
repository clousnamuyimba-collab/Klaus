/**
 * Pure analytics helpers (no database), so they can be unit tested.
 */

/**
 * Video drop-off curve: for each 10% point of the video, the share of
 * viewers who got at least that far.
 */
export function dropOffCurve(furthestPositions: number[], durationSeconds: number, step = 10) {
  const viewers = furthestPositions.length;
  const points: { percent: number; viewers: number }[] = [];
  for (let p = 0; p <= 100; p += step) {
    if (viewers === 0 || durationSeconds <= 0) {
      points.push({ percent: p, viewers: 0 });
      continue;
    }
    const threshold = (p / 100) * durationSeconds;
    const reached = furthestPositions.filter((pos) => pos >= threshold - 1).length;
    points.push({ percent: p, viewers: Math.round((reached / viewers) * 100) });
  }
  return points;
}

/** Counts dates per calendar day (UTC) for the last `days` days, oldest first, zero-filled. */
export function countByDay(dates: Date[], days: number, now = new Date()) {
  const end = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const buckets = new Map<string, number>();
  for (let i = days - 1; i >= 0; i--) {
    buckets.set(new Date(end - i * 86_400_000).toISOString().slice(0, 10), 0);
  }
  for (const d of dates) {
    const key = d.toISOString().slice(0, 10);
    if (buckets.has(key)) buckets.set(key, buckets.get(key)! + 1);
  }
  return [...buckets.entries()].map(([date, count]) => ({ date, count }));
}

/** Splits a payment between instructor and platform. Shares are in basis points (7000 = 70%). */
export function splitRevenue(amount: number, instructorShareBp: number) {
  const bp = Math.max(0, Math.min(10_000, instructorShareBp));
  const instructorEarning = Math.floor((amount * bp) / 10_000);
  return { instructorEarning, platformFee: amount - instructorEarning };
}
