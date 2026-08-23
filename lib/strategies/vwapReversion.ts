import { Candle, Signal, StrategyDefinition } from "@/lib/types";
import { vwap } from "@/lib/strategies/helpers";
import { applyRiskExits } from "@/lib/strategies/riskExits";
import { STOP_LOSS_PCT, TAKE_PROFIT_PCT } from "@/lib/strategies/riskDefaults";

function generateSignals(candles: Candle[], params: Record<string, number>): Signal[] {
  const period = Math.max(2, Math.round(params.period ?? 24));
  const deviationPct = params.deviationPct ?? 2;
  const maxHoldHours = Math.max(1, Math.round(params.maxHoldHours ?? 12));

  const signals: Signal[] = [];
  let inPosition = false;

  for (let i = 0; i < candles.length; i++) {
    const anchor = vwap(candles, period, i);
    let action: Signal["action"] = "hold";

    if (anchor !== null) {
      const close = candles[i].close;
      const deviationPctFromVwap = ((close - anchor) / anchor) * 100;
      if (deviationPctFromVwap <= -deviationPct && !inPosition) {
        action = "buy";
        inPosition = true;
      } else if (deviationPctFromVwap >= 0 && inPosition) {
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

export const vwapReversionStrategy: StrategyDefinition = {
  id: "vwap-reversion",
  name: "VWAP Reversion",
  family: "reversion",
  status: "active",
  description:
    "Αγοράζει όταν η τιμή είναι πολύ κάτω από τον μέσο όρο τιμής βάσει όγκου (VWAP), πουλάει όταν επιστρέψει σε αυτόν.",
  paramSchema: [
    { key: "period", label: "VWAP window (hours)", min: 4, max: 72, step: 1, default: 24 },
    { key: "deviationPct", label: "Entry deviation below VWAP (%)", min: 0.5, max: 10, step: 0.1, default: 2 },
    { key: "maxHoldHours", label: "Max hold time (hours)", min: 1, max: 48, step: 1, default: 12 },
  ],
  generateSignals,
};
