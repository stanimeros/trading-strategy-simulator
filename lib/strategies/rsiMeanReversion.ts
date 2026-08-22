import { Candle, Signal, StrategyDefinition } from "@/lib/types";
import { rsi } from "@/lib/strategies/helpers";

function generateSignals(candles: Candle[], params: Record<string, number>): Signal[] {
  const period = Math.max(2, Math.round(params.period ?? 14));
  const oversold = params.oversold ?? 30;
  const overbought = params.overbought ?? 70;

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

  return signals;
}

export const rsiMeanReversionStrategy: StrategyDefinition = {
  id: "rsi-mean-reversion",
  name: "RSI Mean Reversion",
  description: "Buys when RSI signals oversold, sells when it signals overbought.",
  paramSchema: [
    { key: "period", label: "RSI period (days)", min: 2, max: 30, step: 1, default: 14 },
    { key: "oversold", label: "Oversold threshold", min: 5, max: 45, step: 1, default: 30 },
    { key: "overbought", label: "Overbought threshold", min: 55, max: 95, step: 1, default: 70 },
  ],
  generateSignals,
};
