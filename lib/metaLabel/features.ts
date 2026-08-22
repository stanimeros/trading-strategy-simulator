import { Candle } from "@/lib/types";
import { highestClose, sma, stddev } from "@/lib/strategies/helpers";

// Deliberately small and interpretable (volatility, trend position, breakout strength) —
// consistent with this project's preference for inspectable signals over a large
// engineered feature set (literature/gaps.md: meta-labeling should stay a thin layer on
// top of the rule-based signal, not become its own opaque model).
export const FEATURE_NAMES = ["volatilityPct", "trendPositionPct", "breakoutStrengthPct"] as const;

const VOLATILITY_PERIOD = 20;
const TREND_PERIOD = 50;

// Returns null if any feature can't be computed yet (too close to the start of the series
// for one of the lookback windows) — those entries are dropped rather than imputed.
export function computeFeatures(candles: Candle[], index: number, lookback: number): number[] | null {
  const close = candles[index].close;
  const vol = stddev(candles, VOLATILITY_PERIOD, index);
  const trendSma = sma(candles, TREND_PERIOD, index);
  const priorHigh = index > 0 ? highestClose(candles, lookback, index - 1) : null;

  if (vol === null || trendSma === null || priorHigh === null || trendSma === 0 || priorHigh === 0) {
    return null;
  }

  const volatilityPct = (vol / close) * 100;
  const trendPositionPct = ((close - trendSma) / trendSma) * 100;
  const breakoutStrengthPct = ((close - priorHigh) / priorHigh) * 100;

  return [volatilityPct, trendPositionPct, breakoutStrengthPct];
}
