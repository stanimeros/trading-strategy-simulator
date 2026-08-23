import { Candle, Signal, StrategyDefinition } from "@/lib/types";
import { crossoverSignals, macd } from "@/lib/strategies/helpers";
import { applyTrailingRiskExits } from "@/lib/strategies/riskExits";
import { STOP_LOSS_PCT, TAKE_PROFIT_PCT } from "@/lib/strategies/riskDefaults";

// MACD line/signal-line crossover (fast EMA - slow EMA, vs. an EMA of that difference).
// Real crypto backtests exist (QuantifiedStrategies, stockio.ai): a plain hourly MACD
// crossover on BTC alone is weak (Sharpe ~0.33), but adding a trailing stop — which this
// strategy already has via applyTrailingRiskExits — reportedly lifts it to ~1.07.
// Mechanically distinct from this codebase's other trend strategies: sma-crossover reacts
// to two SIMPLE moving averages of price crossing, momentum-breakout reacts to price
// breaking a recent high/low, intraday-momentum reacts to a raw same-session % move — this
// reacts to two EXPONENTIAL moving averages of price (weighted toward recent bars) and
// their own further-smoothed difference, a different (and more commonly cited) mechanism
// than either.
function generateSignals(candles: Candle[], params: Record<string, number>): Signal[] {
  const fastPeriod = Math.max(1, Math.round(params.fastPeriod ?? 12));
  const slowPeriod = Math.max(fastPeriod + 1, Math.round(params.slowPeriod ?? 26));
  const signalPeriod = Math.max(1, Math.round(params.signalPeriod ?? 9));
  const maxHoldHours = Math.max(1, Math.round(params.maxHoldHours ?? 48));

  const { macdLine, signalLine } = macd(candles, fastPeriod, slowPeriod, signalPeriod);
  const rawSignals: Signal[] = crossoverSignals(candles, macdLine, signalLine);

  return applyTrailingRiskExits(candles, rawSignals, {
    maxHoldHours,
    stopLossPct: STOP_LOSS_PCT,
    takeProfitPct: TAKE_PROFIT_PCT,
  });
}

export const macdTrendStrategy: StrategyDefinition = {
  id: "macd-trend",
  name: "MACD Trend",
  family: "trend",
  status: "active",
  description:
    "Αγοράζει όταν ο γρήγορος εκθετικός μέσος όρος ξεπερνάει τον αργό (σήμα MACD), πουλάει όταν η σχέση αντιστραφεί.",
  paramSchema: [
    { key: "fastPeriod", label: "Fast EMA period (hours)", min: 2, max: 48, step: 1, default: 12 },
    { key: "slowPeriod", label: "Slow EMA period (hours)", min: 10, max: 120, step: 1, default: 26 },
    { key: "signalPeriod", label: "Signal EMA period (hours)", min: 2, max: 48, step: 1, default: 9 },
    { key: "maxHoldHours", label: "Max hold time (hours)", min: 1, max: 200, step: 1, default: 48 },
  ],
  generateSignals,
};
