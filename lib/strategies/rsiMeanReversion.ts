import { Candle, Signal, StrategyDefinition } from "@/lib/types";
import { rsi } from "@/lib/strategies/helpers";
import { applyRiskExits } from "@/lib/strategies/riskExits";
import { STOP_LOSS_PCT, TAKE_PROFIT_PCT } from "@/lib/strategies/riskDefaults";

function generateSignals(candles: Candle[], params: Record<string, number>): Signal[] {
  const period = Math.max(2, Math.round(params.period ?? 6));
  const oversold = params.oversold ?? 30;
  const overbought = params.overbought ?? 70;
  const maxHoldHours = Math.max(1, Math.round(params.maxHoldHours ?? 12));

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

  return applyRiskExits(candles, signals, {
    maxHoldHours,
    stopLossPct: STOP_LOSS_PCT,
    takeProfitPct: TAKE_PROFIT_PCT,
  });
}

export const rsiMeanReversionStrategy: StrategyDefinition = {
  id: "rsi-mean-reversion",
  name: "RSI Mean Reversion",
  family: "reversion",
  status: "orphaned",
  orphanedReason:
    "Mean Sharpe -1.65, μόνο 10% των νομισμάτων θετικά (literature/README.md round 2). Η βιβλιογραφία δείχνει ότι το RSI δουλεύει καλύτερα ως momentum σήμα, όχι ως reversion.",
  description:
    "Αγοράζει όταν η τιμή φαίνεται πολύ χαμηλή και έτοιμη να ανακάμψει, πουλάει όταν φαίνεται πολύ ψηλά.",
  paramSchema: [
    { key: "period", label: "RSI period (hours)", min: 2, max: 24, step: 1, default: 6 },
    { key: "oversold", label: "Oversold threshold", min: 5, max: 45, step: 1, default: 30 },
    { key: "overbought", label: "Overbought threshold", min: 55, max: 95, step: 1, default: 70 },
    { key: "maxHoldHours", label: "Max hold time (hours)", min: 1, max: 48, step: 1, default: 12 },
  ],
  generateSignals,
};
