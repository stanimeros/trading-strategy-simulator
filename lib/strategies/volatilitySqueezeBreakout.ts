import { Candle, Signal, StrategyDefinition } from "@/lib/types";
import { sma, stddev, smaOf } from "@/lib/strategies/helpers";
import { applyTrailingRiskExits } from "@/lib/strategies/riskExits";
import { STOP_LOSS_PCT, TAKE_PROFIT_PCT } from "@/lib/strategies/riskDefaults";

function generateSignals(candles: Candle[], params: Record<string, number>): Signal[] {
  const period = Math.max(2, Math.round(params.period ?? 20));
  const stdDevMult = params.stdDevMult ?? 2;
  const squeezeLookback = Math.max(2, Math.round(params.squeezeLookback ?? 24));
  const squeezeFactor = params.squeezeFactor ?? 0.7;
  const maxHoldHours = Math.max(1, Math.round(params.maxHoldHours ?? 24));

  // Band width (raw std dev) at every index — 0 before the band is even defined. Those
  // zero-padded entries never contaminate a real average because a squeeze reading is
  // only trusted once the whole lookback window sits past the band's warm-up (guarded
  // below), by which point every value in that window is a real width.
  const widths = candles.map((_, i) => stddev(candles, period, i) ?? 0);
  const firstValidWidth = period - 1;

  const signals: Signal[] = [];
  let inPosition = false;

  for (let i = 0; i < candles.length; i++) {
    const mid = sma(candles, period, i);
    const sd = stddev(candles, period, i);
    let action: Signal["action"] = "hold";

    if (mid !== null && sd !== null && i - squeezeLookback + 1 >= firstValidWidth) {
      const avgWidth = smaOf(widths, squeezeLookback, i - 1);
      if (avgWidth !== null) {
        const upper = mid + stdDevMult * sd;
        const close = candles[i].close;
        const wasSqueezed = sd < squeezeFactor * avgWidth;
        if (wasSqueezed && close > upper && !inPosition) {
          action = "buy";
          inPosition = true;
        } else if (close < mid && inPosition) {
          action = "sell";
          inPosition = false;
        }
      }
    }

    signals.push({ date: candles[i].date, action });
  }

  return applyTrailingRiskExits(candles, signals, {
    maxHoldHours,
    stopLossPct: STOP_LOSS_PCT,
    takeProfitPct: TAKE_PROFIT_PCT,
  });
}

export const volatilitySqueezeBreakoutStrategy: StrategyDefinition = {
  id: "volatility-squeeze-breakout",
  name: "Volatility Squeeze Breakout",
  family: "trend",
  status: "orphaned",
  orphanedReason:
    "Mean Sharpe -1.08, μόνο 10% των νομισμάτων θετικά (literature/README.md round 2). Λείπει ένα φίλτρο επιβεβαίωσης (RSI/ADX) που θα βοηθούσε, και το trailing-stop το χειροτέρεψε.",
  description:
    "Περιμένει μια περίοδο ασυνήθιστα χαμηλής διακύμανσης (squeeze), και αγοράζει μόνο αν η τιμή ξεσπάσει πάνω από τη μπάντα της — όχι σε οποιοδήποτε breakout.",
  paramSchema: [
    { key: "period", label: "Band period (hours)", min: 6, max: 48, step: 1, default: 20 },
    { key: "stdDevMult", label: "Band width (std devs)", min: 1, max: 4, step: 0.25, default: 2 },
    { key: "squeezeLookback", label: "Squeeze lookback (hours)", min: 6, max: 72, step: 1, default: 24 },
    { key: "squeezeFactor", label: "Squeeze threshold (× avg width)", min: 0.3, max: 0.9, step: 0.05, default: 0.7 },
    { key: "maxHoldHours", label: "Max hold time (hours)", min: 1, max: 48, step: 1, default: 24 },
  ],
  generateSignals,
};
