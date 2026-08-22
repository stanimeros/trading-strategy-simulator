import { Candle, Signal, StrategyDefinition } from "@/lib/types";
import { sma, stddev } from "@/lib/strategies/helpers";
import { applyRiskExits } from "@/lib/strategies/riskExits";
import { STOP_LOSS_PCT, TAKE_PROFIT_PCT } from "@/lib/strategies/riskDefaults";

function generateSignals(candles: Candle[], params: Record<string, number>): Signal[] {
  const period = Math.max(2, Math.round(params.period ?? 20));
  const stdDevMult = params.stdDevMult ?? 2;
  const maxHoldHours = Math.max(1, Math.round(params.maxHoldHours ?? 24));

  const signals: Signal[] = [];
  let inPosition = false;

  for (let i = 0; i < candles.length; i++) {
    const mid = sma(candles, period, i);
    const sd = stddev(candles, period, i);
    let action: Signal["action"] = "hold";

    if (mid !== null && sd !== null) {
      const close = candles[i].close;
      const lower = mid - stdDevMult * sd;
      if (close < lower && !inPosition) {
        action = "buy";
        inPosition = true;
      } else if (close >= mid && inPosition) {
        action = "sell";
        inPosition = false;
      }
    }

    signals.push({ date: candles[i].date, action });
  }

  return applyRiskExits(candles, signals, {
    maxHoldHours,
    stopLossPct: STOP_LOSS_PCT,
    takeProfitPct: TAKE_PROFIT_PCT,
  });
}

export const bollingerMeanReversionStrategy: StrategyDefinition = {
  id: "bollinger-mean-reversion",
  name: "Bollinger Band Mean Reversion",
  family: "reversion",
  status: "orphaned",
  orphanedReason:
    "-1.21 mean Sharpe, 10% of assets positive post-fix (literature/README.md round 2). Literature says this needs a regime filter this codebase doesn't have — crypto trends persistently enough that naive reversion averages into ongoing moves.",
  description:
    "Buys when price closes below its lower volatility band (statistically stretched), sells once it reverts back to the average.",
  paramSchema: [
    { key: "period", label: "Band period (hours)", min: 6, max: 48, step: 1, default: 20 },
    { key: "stdDevMult", label: "Band width (std devs)", min: 1, max: 4, step: 0.25, default: 2 },
    { key: "maxHoldHours", label: "Max hold time (hours)", min: 1, max: 48, step: 1, default: 24 },
  ],
  generateSignals,
};
