export const HOUR_MS = 60 * 60 * 1000;
export const DAY_MS = 24 * HOUR_MS;

// Earliest we ask Binance for — before Binance itself existed (launched mid-2017), so every
// pair simply returns from its own actual first candle. Costs nothing for newer listings
// (e.g. SHIB in 2021, PEPE in 2023) and gets legacy coins (BTC, ETH, LTC, XRP, ADA, DOGE)
// their full history, including the 2018 bear market as extra training-set diversity.
export const HISTORY_SINCE_MS = Date.UTC(2016, 0, 1);

// Default start of the simulator's "test period" UI shortcut. The optimizer's own
// train/validation/test split (lib/backtest/split.ts) is proportional per-asset now,
// not calendar-based, so this is just a sensible recent-period default for manual runs.
export const VALIDATION_TEST_BOUNDARY_MS = Date.UTC(2025, 0, 1);

// Rounds "now" down to the hour so repeated calls within the same hour produce the
// same end boundary instead of drifting by a few ms on every call.
export function fullHistoryWindow(): { start: number; end: number } {
  const end = Math.floor(Date.now() / HOUR_MS) * HOUR_MS;
  return { start: HISTORY_SINCE_MS, end };
}
