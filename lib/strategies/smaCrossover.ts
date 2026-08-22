import { Candle, Signal, StrategyDefinition } from "@/lib/types";
import { sma } from "@/lib/strategies/helpers";

function generateSignals(candles: Candle[], params: Record<string, number>): Signal[] {
  const shortPeriod = Math.max(1, Math.round(params.shortPeriod ?? 5));
  const longPeriod = Math.max(shortPeriod + 1, Math.round(params.longPeriod ?? 20));

  const signals: Signal[] = [];
  let inPosition = false;
  let prevShort: number | null = null;
  let prevLong: number | null = null;

  for (let i = 0; i < candles.length; i++) {
    const shortMa = sma(candles, shortPeriod, i);
    const longMa = sma(candles, longPeriod, i);
    let action: Signal["action"] = "hold";

    if (shortMa !== null && longMa !== null && prevShort !== null && prevLong !== null) {
      const crossedUp = prevShort <= prevLong && shortMa > longMa;
      const crossedDown = prevShort >= prevLong && shortMa < longMa;
      if (crossedUp && !inPosition) {
        action = "buy";
        inPosition = true;
      } else if (crossedDown && inPosition) {
        action = "sell";
        inPosition = false;
      }
    }

    signals.push({ date: candles[i].date, action });
    prevShort = shortMa;
    prevLong = longMa;
  }

  return signals;
}

export const smaCrossoverStrategy: StrategyDefinition = {
  id: "sma-crossover",
  name: "SMA Crossover",
  description:
    "Buys when the short moving average crosses above the long one, sells on the opposite cross.",
  paramSchema: [
    { key: "shortPeriod", label: "Short MA period (days)", min: 2, max: 20, step: 1, default: 5 },
    { key: "longPeriod", label: "Long MA period (days)", min: 5, max: 60, step: 1, default: 20 },
  ],
  generateSignals,
};
