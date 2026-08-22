import { Candle, Signal, StrategyDefinition } from "@/lib/types";

function generateSignals(candles: Candle[], params: Record<string, number>): Signal[] {
  const lookbackHours = Math.max(1, Math.round(params.lookbackHours ?? 3));
  const triggerPct = params.triggerPct ?? 1.5;
  const stopLossPct = params.stopLossPct ?? 2;
  const takeProfitPct = params.takeProfitPct ?? 10;
  const maxHoldHours = Math.max(1, Math.round(params.maxHoldHours ?? 6));

  const signals: Signal[] = [];
  let inPosition = false;
  let entryIndex = -1;
  let entryPrice = 0;

  for (let i = 0; i < candles.length; i++) {
    const price = candles[i].close;
    let action: Signal["action"] = "hold";

    if (inPosition) {
      const hoursHeld = i - entryIndex;
      const changePct = ((price - entryPrice) / entryPrice) * 100;
      if (hoursHeld >= maxHoldHours || changePct <= -stopLossPct || changePct >= takeProfitPct) {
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
      }
    }

    signals.push({ date: candles[i].date, action });
  }

  return signals;
}

export const intradayMomentumStrategy: StrategyDefinition = {
  id: "intraday-momentum",
  name: "Intraday Momentum",
  description:
    "Buys when the price jumps up quickly, then sells if it drops too much or after a set number of hours.",
  paramSchema: [
    { key: "lookbackHours", label: "Momentum lookback (hours)", min: 1, max: 12, step: 1, default: 3 },
    { key: "triggerPct", label: "Momentum trigger (%)", min: 0.2, max: 10, step: 0.1, default: 1.5 },
    { key: "stopLossPct", label: "Stop loss (%)", min: 0.2, max: 20, step: 0.1, default: 2 },
    { key: "takeProfitPct", label: "Take profit (%)", min: 2, max: 25, step: 0.5, default: 10 },
    { key: "maxHoldHours", label: "Max hold time (hours)", min: 1, max: 48, step: 1, default: 6 },
  ],
  generateSignals,
};
