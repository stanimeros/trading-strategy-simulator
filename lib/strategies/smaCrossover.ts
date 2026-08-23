import { Candle, Signal, StrategyDefinition } from "@/lib/types";
import { sma, crossoverSignals } from "@/lib/strategies/helpers";
import { applyTrailingRiskExits } from "@/lib/strategies/riskExits";
import { STOP_LOSS_PCT, TAKE_PROFIT_PCT } from "@/lib/strategies/riskDefaults";

function generateSignals(candles: Candle[], params: Record<string, number>): Signal[] {
  const shortPeriod = Math.max(1, Math.round(params.shortPeriod ?? 3));
  const longPeriod = Math.max(shortPeriod + 1, Math.round(params.longPeriod ?? 12));
  const maxHoldHours = Math.max(1, Math.round(params.maxHoldHours ?? 24));

  const fast = candles.map((_, i) => sma(candles, shortPeriod, i));
  const slow = candles.map((_, i) => sma(candles, longPeriod, i));
  const signals = crossoverSignals(candles, fast, slow);

  return applyTrailingRiskExits(candles, signals, {
    maxHoldHours,
    stopLossPct: STOP_LOSS_PCT,
    takeProfitPct: TAKE_PROFIT_PCT,
  });
}

export const smaCrossoverStrategy: StrategyDefinition = {
  id: "sma-crossover",
  name: "SMA Crossover",
  family: "trend",
  status: "orphaned",
  orphanedReason:
    "Η χειρότερη στρατηγική: mean Sharpe -2.28, μόνο 5% των νομισμάτων θετικά (literature/README.md round 2). Το trailing stop δεν βοήθησε, μάλλον το χειροτέρεψε.",
  description:
    "Αγοράζει όταν ο βραχυπρόθεσμος μέσος όρος τιμής ανεβαίνει πάνω από τον μακροπρόθεσμο (σημάδι ανοδικής τάσης), πουλάει όταν αντιστραφεί.",
  paramSchema: [
    { key: "shortPeriod", label: "Short MA period (hours)", min: 1, max: 24, step: 1, default: 3 },
    { key: "longPeriod", label: "Long MA period (hours)", min: 2, max: 48, step: 1, default: 12 },
    { key: "maxHoldHours", label: "Max hold time (hours)", min: 1, max: 48, step: 1, default: 24 },
  ],
  generateSignals,
};
