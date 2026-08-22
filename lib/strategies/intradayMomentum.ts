import { Candle, Signal, StrategyDefinition } from "@/lib/types";
import { STOP_LOSS_PCT, TAKE_PROFIT_PCT } from "@/lib/strategies/riskDefaults";

function generateSignals(candles: Candle[], params: Record<string, number>): Signal[] {
  const lookbackHours = Math.max(1, Math.round(params.lookbackHours ?? 3));
  const triggerPct = params.triggerPct ?? 1.5;
  const maxHoldHours = Math.max(1, Math.round(params.maxHoldHours ?? 6));

  const signals: Signal[] = [];
  let inPosition = false;
  let entryIndex = -1;
  let entryPrice = 0;
  let peakPrice = 0;

  for (let i = 0; i < candles.length; i++) {
    const price = candles[i].close;
    let action: Signal["action"] = "hold";

    if (inPosition) {
      // Trailing stop (trend family, literature/risk-exit-design.md): the stop trails the
      // highest close since entry instead of a fixed distance from entry, so a winning
      // trade gives back at most STOP_LOSS_PCT from its peak rather than exiting at a
      // capped target. TAKE_PROFIT_PCT stays only as a hard backstop.
      peakPrice = Math.max(peakPrice, price);
      const hoursHeld = i - entryIndex;
      const changeFromEntryPct = ((price - entryPrice) / entryPrice) * 100;
      const drawdownFromPeakPct = ((peakPrice - price) / peakPrice) * 100;
      if (
        hoursHeld >= maxHoldHours ||
        drawdownFromPeakPct >= STOP_LOSS_PCT ||
        changeFromEntryPct >= TAKE_PROFIT_PCT
      ) {
        action = "sell";
        inPosition = false;
      }
    } else if (i >= lookbackHours) {
      const pastPrice = candles[i - lookbackHours].close;
      const momentumPct = ((price - pastPrice) / pastPrice) * 100;
      if (momentumPct >= triggerPct) {
        action = "buy";
        inPosition = true;
        entryIndex = i;
        entryPrice = price;
        peakPrice = price;
      }
    }

    signals.push({ date: candles[i].date, action });
  }

  return signals;
}

export const intradayMomentumStrategy: StrategyDefinition = {
  id: "intraday-momentum",
  name: "Intraday Momentum",
  family: "trend",
  status: "active",
  description:
    "Buys when the price jumps up quickly, then sells if it drops too much or after a set number of hours.",
  paramSchema: [
    { key: "lookbackHours", label: "Momentum lookback (hours)", min: 1, max: 12, step: 1, default: 3 },
    { key: "triggerPct", label: "Momentum trigger (%)", min: 0.2, max: 10, step: 0.1, default: 1.5 },
    { key: "maxHoldHours", label: "Max hold time (hours)", min: 1, max: 48, step: 1, default: 6 },
  ],
  generateSignals,
};
