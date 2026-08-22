import { Candle, Signal, StrategyDefinition } from "@/lib/types";
import { sma, crossoverSignals } from "@/lib/strategies/helpers";
import { applyTrailingRiskExits } from "@/lib/strategies/riskExits";
import { STOP_LOSS_PCT, TAKE_PROFIT_PCT } from "@/lib/strategies/riskDefaults";

function generateSignals(candles: Candle[], params: Record<string, number>): Signal[] {
  const shortPeriod = Math.max(1, Math.round(params.shortPeriod ?? 3));
  const longPeriod = Math.max(shortPeriod + 1, Math.round(params.longPeriod ?? 12));
  const maxHoldHours = Math.max(1, Math.round(params.maxHoldHours ?? 24));

  const fast = candles.map((_, i) => sma(candles, shortPeriod, i));
  const slow = candles.map((_, i) => sma(candles, longPeriod, i));
  const signals = crossoverSignals(candles, fast, slow);

  return applyTrailingRiskExits(candles, signals, {
    maxHoldHours,
    stopLossPct: STOP_LOSS_PCT,
    takeProfitPct: TAKE_PROFIT_PCT,
  });
}

export const smaCrossoverStrategy: StrategyDefinition = {
  id: "sma-crossover",
  name: "SMA Crossover",
  family: "trend",
  status: "orphaned",
  orphanedReason:
    "Worst strategy in the set post-fix: -2.28 mean Sharpe, 5% of assets positive (literature/README.md round 2). A trailing stop didn't help, likely worsened it (literature/risk-exit-design.md).",
  description:
    "Buys when the recent average price rises above the longer-term average (a sign of an uptrend), and sells when that reverses.",
  paramSchema: [
    { key: "shortPeriod", label: "Short MA period (hours)", min: 1, max: 24, step: 1, default: 3 },
    { key: "longPeriod", label: "Long MA period (hours)", min: 2, max: 48, step: 1, default: 12 },
    { key: "maxHoldHours", label: "Max hold time (hours)", min: 1, max: 48, step: 1, default: 24 },
  ],
  generateSignals,
};
