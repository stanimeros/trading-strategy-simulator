export const HOUR_MS = 60 * 60 * 1000;
export const DAY_MS = 24 * HOUR_MS;

// Earliest we ask Binance for — most pairs won't have data this far back (e.g. SHIB only
// lists in 2021) and Binance simply returns from whatever its earliest candle is.
export const HISTORY_SINCE_MS = Date.UTC(2020, 0, 1);

// Calendar-based train/validation/test boundaries (shared by the optimizer's split and the
// simulator's default period), not an arbitrary fraction of however much data exists:
// train = everything before 2024, validation = all of 2024, test = 2025 onward.
export const TRAIN_VALIDATION_BOUNDARY_MS = Date.UTC(2024, 0, 1);
export const VALIDATION_TEST_BOUNDARY_MS = Date.UTC(2025, 0, 1);

// Rounds "now" down to the hour so repeated calls within the same hour produce the
// same end boundary instead of drifting by a few ms on every call.
export function fullHistoryWindow(): { start: number; end: number } {
  const end = Math.floor(Date.now() / HOUR_MS) * HOUR_MS;
  return { start: HISTORY_SINCE_MS, end };
}
