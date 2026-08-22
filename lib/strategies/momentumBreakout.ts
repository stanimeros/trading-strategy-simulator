import { Candle, Signal, StrategyDefinition } from "@/lib/types";
import { highestClose, lowestClose } from "@/lib/strategies/helpers";
import { applyTrailingRiskExits } from "@/lib/strategies/riskExits";
import { STOP_LOSS_PCT, TAKE_PROFIT_PCT } from "@/lib/strategies/riskDefaults";

// Exported separately from generateSignals so lib/metaLabel/ can train a classifier on
// the strategy's own raw entries/exits before the hard risk-exit overrides are applied.
export function generateRawSignals(candles: Candle[], params: Record<string, number>): Signal[] {
  const lookback = Math.max(2, Math.round(params.lookback ?? 6));

  const signals: Signal[] = [];
  let inPosition = false;

  for (let i = 0; i < candles.length; i++) {
    // compare current close against the highest/lowest close of the PRIOR window
    const priorHigh = i > 0 ? highestClose(candles, lookback, i - 1) : null;
    const priorLow = i > 0 ? lowestClose(candles, lookback, i - 1) : null;
    let action: Signal["action"] = "hold";

    if (priorHigh !== null && priorLow !== null) {
      const close = candles[i].close;
      if (close > priorHigh && !inPosition) {
        action = "buy";
        inPosition = true;
      } else if (close < priorLow && inPosition) {
        action = "sell";
        inPosition = false;
      }
    }

    signals.push({ date: candles[i].date, action });
  }

  return signals;
}

function generateSignals(candles: Candle[], params: Record<string, number>): Signal[] {
  const maxHoldHours = Math.max(1, Math.round(params.maxHoldHours ?? 12));

  return applyTrailingRiskExits(candles, generateRawSignals(candles, params), {
    maxHoldHours,
    stopLossPct: STOP_LOSS_PCT,
    takeProfitPct: TAKE_PROFIT_PCT,
  });
}

export const momentumBreakoutStrategy: StrategyDefinition = {
  id: "momentum-breakout",
  name: "Momentum Breakout",
  family: "trend",
  status: "active",
  description:
    "Buys when the price breaks above its recent high, sells when it breaks below its recent low.",
  paramSchema: [
    // Widened from a max of 24h: internal results (literature/portfolio-angle.md) showed
    // almost every asset's optimizer picking a lookback pinned at the old ceiling, and the
    // literature's favorable crypto breakout results use ~43h+ lookbacks — this schema was
    // too narrow to even test that regime.
    { key: "lookback", label: "Lookback window (hours)", min: 2, max: 200, step: 1, default: 6 },
    { key: "maxHoldHours", label: "Max hold time (hours)", min: 1, max: 400, step: 1, default: 12 },
  ],
  generateSignals,
};
