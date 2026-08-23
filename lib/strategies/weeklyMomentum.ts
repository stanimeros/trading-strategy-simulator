import { Candle, Signal, StrategyDefinition } from "@/lib/types";
import { applyTrailingRiskExits } from "@/lib/strategies/riskExits";
import { STOP_LOSS_PCT, TAKE_PROFIT_PCT } from "@/lib/strategies/riskDefaults";

// Weekly-formation, weekly-holding time-series momentum (Moskowitz, Ooi & Pedersen 2012;
// applied to crypto by Liu & Tsyvinski 2021, NBER w24877 — significant BTC/ETH/XRP
// time-series momentum at daily/weekly frequency, top-quintile weekly Sharpe ~0.45).
// Mechanically distinct from this codebase's other trend strategies: intraday-momentum
// reacts to an hourly momentum trigger and momentum-breakout reacts to price breaking a
// recent high/low, both re-evaluated every bar — this instead only reassesses its
// position at fixed rebalance intervals (reassessHours), and the signal is purely the
// SIGN of the trailing return over the formation window, not a magnitude threshold or a
// channel break. Long-only (matching every other strategy in this codebase — no short
// side implemented), so a negative trailing return means "stay flat," not "go short."
function generateSignals(candles: Candle[], params: Record<string, number>): Signal[] {
  const formationHours = Math.max(1, Math.round(params.formationHours ?? 168));
  const reassessHours = Math.max(1, Math.round(params.reassessHours ?? 168));
  const maxHoldHours = Math.max(1, Math.round(params.maxHoldHours ?? 504));

  const signals: Signal[] = [];
  let inPosition = false;
  let lastReassessIndex = -Infinity;

  for (let i = 0; i < candles.length; i++) {
    let action: Signal["action"] = "hold";
    const dueForReassessment = i - lastReassessIndex >= reassessHours;

    if (dueForReassessment && i >= formationHours) {
      const pastClose = candles[i - formationHours].close;
      const momentumPositive = candles[i].close > pastClose;

      if (momentumPositive && !inPosition) {
        action = "buy";
        inPosition = true;
      } else if (!momentumPositive && inPosition) {
        action = "sell";
        inPosition = false;
      }
      lastReassessIndex = i;
    }

    signals.push({ date: candles[i].date, action });
  }

  return applyTrailingRiskExits(candles, signals, {
    maxHoldHours,
    stopLossPct: STOP_LOSS_PCT,
    takeProfitPct: TAKE_PROFIT_PCT,
  });
}

export const weeklyMomentumStrategy: StrategyDefinition = {
  id: "weekly-momentum",
  name: "Weekly Time-Series Momentum",
  family: "trend",
  status: "active",
  description:
    "Αγοράζει όταν η τιμή έχει ανέβει την τελευταία εβδομάδα, μένει έξω όταν έχει πέσει — επανεκτιμά τη θέση σε τακτά χρονικά διαστήματα, όχι σε κάθε κερί.",
  paramSchema: [
    { key: "formationHours", label: "Formation window (hours)", min: 24, max: 720, step: 1, default: 168 },
    { key: "reassessHours", label: "Reassessment interval (hours)", min: 24, max: 720, step: 1, default: 168 },
    { key: "maxHoldHours", label: "Max hold time (hours)", min: 24, max: 2000, step: 1, default: 504 },
  ],
  generateSignals,
};
