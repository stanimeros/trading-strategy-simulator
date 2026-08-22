import { Candle, Signal, StrategyDefinition } from "@/lib/types";
import { highestClose, lowestClose } from "@/lib/strategies/helpers";
import { capHoldingPeriod } from "@/lib/strategies/maxHold";

function generateSignals(candles: Candle[], params: Record<string, number>): Signal[] {
  const lookback = Math.max(2, Math.round(params.lookback ?? 6));
  const maxHoldHours = Math.max(1, Math.round(params.maxHoldHours ?? 12));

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

  return capHoldingPeriod(candles, signals, maxHoldHours);
}

export const momentumBreakoutStrategy: StrategyDefinition = {
  id: "momentum-breakout",
  name: "Momentum Breakout",
  description:
    "Buys when price breaks above the N-hour high, sells when it breaks below the N-hour low or after the max hold time — whichever comes first.",
  paramSchema: [
    { key: "lookback", label: "Lookback window (hours)", min: 2, max: 24, step: 1, default: 6 },
    { key: "maxHoldHours", label: "Max hold time (hours)", min: 1, max: 48, step: 1, default: 12 },
  ],
  generateSignals,
};
