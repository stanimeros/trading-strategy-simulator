import { Candle, Signal, StrategyDefinition } from "@/lib/types";
import { highestClose, lowestClose } from "@/lib/strategies/helpers";

function generateSignals(candles: Candle[], params: Record<string, number>): Signal[] {
  const lookback = Math.max(2, Math.round(params.lookback ?? 10));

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

export const momentumBreakoutStrategy: StrategyDefinition = {
  id: "momentum-breakout",
  name: "Momentum Breakout",
  description: "Buys when price breaks above the N-day high, sells when it breaks below the N-day low.",
  paramSchema: [
    { key: "lookback", label: "Lookback window (days)", min: 3, max: 40, step: 1, default: 10 },
  ],
  generateSignals,
};
