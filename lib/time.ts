export const HOUR_MS = 60 * 60 * 1000;
export const DAY_MS = 24 * HOUR_MS;
export const MAX_RANGE_MS = 90 * DAY_MS;

// Rounds "now" down to the hour so repeated calls within the same hour produce the
// same start/end pair and hit the same cache entry instead of missing every time.
export function fullHistoryWindow(): { start: number; end: number } {
  const end = Math.floor(Date.now() / HOUR_MS) * HOUR_MS;
  return { start: end - MAX_RANGE_MS, end };
}
