import { Candle, Signal, StrategyDefinition } from "@/lib/types";
import { applyRiskExits } from "@/lib/strategies/riskExits";
import { STOP_LOSS_PCT, TAKE_PROFIT_PCT } from "@/lib/strategies/riskDefaults";

// Short-term return reversal (Liu & Tsyvinski's cryptocurrency short-term reversal
// factor, NBER w24877; "Up or down? Short-term reversal, momentum and liquidity effects
// in cryptocurrency markets", ScienceDirect S1057521921002349): coins with a strongly
// negative trailing return significantly outperform over the next short window, and the
// edge is concentrated in the first day after formation and decays fast (cited Sharpe
// 0.95 at a 1-day hold vs. 0.54 at 7 days) — this strategy defaults to a short lookback
// and an even shorter hold to match. Mechanically distinct from this codebase's other
// reversion strategies (RSI/Bollinger/VWAP), which react to a statistical band or
// oscillator level derived from a rolling distribution — this reacts directly to the
// sign/magnitude of the raw trailing return itself, matching the cited factor's own
// definition. Long-only (matching every other strategy here): a strongly negative
// trailing return triggers a buy (bet on a bounce); there's no short side for the
// momentum-driven "large/liquid coins keep trending" half of the same literature.
function generateSignals(candles: Candle[], params: Record<string, number>): Signal[] {
  const lookbackHours = Math.max(1, Math.round(params.lookbackHours ?? 24));
  const triggerPct = params.triggerPct ?? -3;
  const maxHoldHours = Math.max(1, Math.round(params.maxHoldHours ?? 24));

  const signals: Signal[] = [];
  let inPosition = false;

  for (let i = 0; i < candles.length; i++) {
    let action: Signal["action"] = "hold";

    if (!inPosition && i >= lookbackHours) {
      const pastPrice = candles[i - lookbackHours].close;
      const price = candles[i].close;
      const trailingReturnPct = ((price - pastPrice) / pastPrice) * 100;
      if (trailingReturnPct <= triggerPct) {
        action = "buy";
        inPosition = true;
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

export const shortTermReversalStrategy: StrategyDefinition = {
  id: "short-term-reversal",
  name: "Short-Term Return Reversal",
  family: "reversion",
  status: "active",
  description:
    "Αγοράζει μετά από μια απότομη πτώση τιμής, ποντάροντας σε γρήγορη ανάκαμψη — πουλάει σύντομα μετά, πριν σβήσει το πλεονέκτημα.",
  paramSchema: [
    { key: "lookbackHours", label: "Drop lookback (hours)", min: 4, max: 72, step: 1, default: 24 },
    { key: "triggerPct", label: "Drop trigger (%)", min: -20, max: -0.5, step: 0.1, default: -3 },
    { key: "maxHoldHours", label: "Max hold time (hours)", min: 1, max: 168, step: 1, default: 24 },
  ],
  generateSignals,
};
