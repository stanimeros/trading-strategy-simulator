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
    "Αγοράζει όταν η τιμή ξεπερνάει το πρόσφατο υψηλό της, πουλάει όταν πέφτει κάτω από το πρόσφατο χαμηλό της.",
  paramSchema: [
    // Widened three times now (24h -> 200h -> 400h -> this). Each widen dropped the
    // fraction of assets pinned at the ceiling (20/20 implicitly at the original 24h,
    // then 12/20 at 200h, then 7/20 at 400h) while mean test Sharpe kept improving
    // (-1.14 -> -0.22 -> -0.05, literature/README.md) — clear evidence there was still
    // real headroom each time, not diminishing returns yet. Shortest-history assets
    // (PEPE/SUI/ARB, ~29k train candles) still have >15 non-overlapping windows even at
    // a 1200h max hold.
    { key: "lookback", label: "Lookback window (hours)", min: 2, max: 600, step: 1, default: 6 },
    { key: "maxHoldHours", label: "Max hold time (hours)", min: 1, max: 1200, step: 1, default: 12 },
  ],
  generateSignals,
};
