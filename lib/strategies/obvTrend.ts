import { Candle, Signal, StrategyDefinition } from "@/lib/types";
import { smaOf, crossoverSignals } from "@/lib/strategies/helpers";
import { applyTrailingRiskExits } from "@/lib/strategies/riskExits";
import { STOP_LOSS_PCT, TAKE_PROFIT_PCT } from "@/lib/strategies/riskDefaults";

// On-Balance Volume: a running total of volume, added when price closes up and
// subtracted when it closes down. Trades on volume flow rather than price pattern —
// buying/selling pressure can lead price, which is the whole point of using it as a
// separate signal source instead of another price-derived indicator.
function onBalanceVolume(candles: Candle[]): number[] {
  const obv: number[] = [0];
  for (let i = 1; i < candles.length; i++) {
    const diff = candles[i].close - candles[i - 1].close;
    const delta = diff > 0 ? candles[i].volume : diff < 0 ? -candles[i].volume : 0;
    obv.push(obv[i - 1] + delta);
  }
  return obv;
}

function generateSignals(candles: Candle[], params: Record<string, number>): Signal[] {
  const shortPeriod = Math.max(1, Math.round(params.shortPeriod ?? 6));
  const longPeriod = Math.max(shortPeriod + 1, Math.round(params.longPeriod ?? 24));
  const maxHoldHours = Math.max(1, Math.round(params.maxHoldHours ?? 24));

  const obv = onBalanceVolume(candles);
  const fast = candles.map((_, i) => smaOf(obv, shortPeriod, i));
  const slow = candles.map((_, i) => smaOf(obv, longPeriod, i));
  const signals = crossoverSignals(candles, fast, slow);

  return applyTrailingRiskExits(candles, signals, {
    maxHoldHours,
    stopLossPct: STOP_LOSS_PCT,
    takeProfitPct: TAKE_PROFIT_PCT,
  });
}

export const obvTrendStrategy: StrategyDefinition = {
  id: "obv-trend",
  name: "OBV Volume-Flow Trend",
  family: "trend",
  status: "orphaned",
  orphanedReason:
    "-1.75 mean Sharpe, 5% of assets positive post-fix (literature/README.md round 2). Weakest literature support of the eight (no academic source evaluates OBV standalone) and the trailing-stop switch didn't help.",
  description:
    "Trades on volume flow instead of price pattern: buys when cumulative buying volume turns bullish relative to its trend, sells when it turns bearish.",
  paramSchema: [
    { key: "shortPeriod", label: "Short OBV MA period (hours)", min: 2, max: 24, step: 1, default: 6 },
    { key: "longPeriod", label: "Long OBV MA period (hours)", min: 3, max: 72, step: 1, default: 24 },
    { key: "maxHoldHours", label: "Max hold time (hours)", min: 1, max: 48, step: 1, default: 24 },
  ],
  generateSignals,
};
