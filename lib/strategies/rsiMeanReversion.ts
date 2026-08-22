import { Candle, Signal, StrategyDefinition } from "@/lib/types";
import { rsi } from "@/lib/strategies/helpers";
import { applyRiskExits } from "@/lib/strategies/riskExits";

function generateSignals(candles: Candle[], params: Record<string, number>): Signal[] {
  const period = Math.max(2, Math.round(params.period ?? 6));
  const oversold = params.oversold ?? 30;
  const overbought = params.overbought ?? 70;
  const maxHoldHours = Math.max(1, Math.round(params.maxHoldHours ?? 12));
  const stopLossPct = params.stopLossPct ?? 3;
  const takeProfitPct = params.takeProfitPct ?? 10;

  const signals: Signal[] = [];
  let inPosition = false;

  for (let i = 0; i < candles.length; i++) {
    const value = rsi(candles, period, i);
    let action: Signal["action"] = "hold";

    if (value !== null) {
      if (value < oversold && !inPosition) {
        action = "buy";
        inPosition = true;
      } else if (value > overbought && inPosition) {
        action = "sell";
        inPosition = false;
      }
    }

    signals.push({ date: candles[i].date, action });
  }

  return applyRiskExits(candles, signals, { maxHoldHours, stopLossPct, takeProfitPct });
}

export const rsiMeanReversionStrategy: StrategyDefinition = {
  id: "rsi-mean-reversion",
  name: "RSI Mean Reversion",
  description:
    "Buys when the price looks oversold and likely to bounce back, sells once it looks overbought.",
  paramSchema: [
    { key: "period", label: "RSI period (hours)", min: 2, max: 24, step: 1, default: 6 },
    { key: "oversold", label: "Oversold threshold", min: 5, max: 45, step: 1, default: 30 },
    { key: "overbought", label: "Overbought threshold", min: 55, max: 95, step: 1, default: 70 },
    { key: "maxHoldHours", label: "Max hold time (hours)", min: 1, max: 48, step: 1, default: 12 },
    { key: "stopLossPct", label: "Stop loss (%)", min: 0.5, max: 15, step: 0.5, default: 3 },
    { key: "takeProfitPct", label: "Take profit (%)", min: 2, max: 25, step: 1, default: 10 },
  ],
  generateSignals,
};
