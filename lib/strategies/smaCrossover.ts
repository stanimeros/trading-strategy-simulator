import { Candle, Signal, StrategyDefinition } from "@/lib/types";
import { sma } from "@/lib/strategies/helpers";
import { applyRiskExits } from "@/lib/strategies/riskExits";

function generateSignals(candles: Candle[], params: Record<string, number>): Signal[] {
  const shortPeriod = Math.max(1, Math.round(params.shortPeriod ?? 3));
  const longPeriod = Math.max(shortPeriod + 1, Math.round(params.longPeriod ?? 12));
  const maxHoldHours = Math.max(1, Math.round(params.maxHoldHours ?? 24));
  const stopLossPct = params.stopLossPct ?? 5;
  const takeProfitPct = params.takeProfitPct ?? 12;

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

  return applyRiskExits(candles, signals, { maxHoldHours, stopLossPct, takeProfitPct });
}

export const smaCrossoverStrategy: StrategyDefinition = {
  id: "sma-crossover",
  name: "SMA Crossover",
  description:
    "Buys when the recent average price rises above the longer-term average (a sign of an uptrend), and sells when that reverses.",
  paramSchema: [
    { key: "shortPeriod", label: "Short MA period (hours)", min: 1, max: 24, step: 1, default: 3 },
    { key: "longPeriod", label: "Long MA period (hours)", min: 2, max: 48, step: 1, default: 12 },
    { key: "maxHoldHours", label: "Max hold time (hours)", min: 1, max: 48, step: 1, default: 24 },
    { key: "stopLossPct", label: "Stop loss (%)", min: 0.5, max: 20, step: 0.5, default: 5 },
    { key: "takeProfitPct", label: "Take profit (%)", min: 2, max: 30, step: 1, default: 12 },
  ],
  generateSignals,
};
