import { Candle, Signal, StrategyDefinition } from "@/lib/types";
import { highestClose, lowestClose } from "@/lib/strategies/helpers";
import { applyRiskExits } from "@/lib/strategies/riskExits";

function generateSignals(candles: Candle[], params: Record<string, number>): Signal[] {
  const lookback = Math.max(2, Math.round(params.lookback ?? 6));
  const maxHoldHours = Math.max(1, Math.round(params.maxHoldHours ?? 12));
  const stopLossPct = params.stopLossPct ?? 5;
  const takeProfitPct = params.takeProfitPct ?? 15;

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

  return applyRiskExits(candles, signals, { maxHoldHours, stopLossPct, takeProfitPct });
}

export const momentumBreakoutStrategy: StrategyDefinition = {
  id: "momentum-breakout",
  name: "Momentum Breakout",
  description:
    "Buys when the price breaks above its recent high, sells when it breaks below its recent low.",
  paramSchema: [
    { key: "lookback", label: "Lookback window (hours)", min: 2, max: 24, step: 1, default: 6 },
    { key: "maxHoldHours", label: "Max hold time (hours)", min: 1, max: 48, step: 1, default: 12 },
    { key: "stopLossPct", label: "Stop loss (%)", min: 0.5, max: 20, step: 0.5, default: 5 },
    { key: "takeProfitPct", label: "Take profit (%)", min: 2, max: 30, step: 1, default: 15 },
  ],
  generateSignals,
};
