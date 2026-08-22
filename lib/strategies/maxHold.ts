import { Candle, Signal } from "@/lib/types";

// Overrides a strategy's own exit timing: forces a sell once a position has been held
// longer than maxHoldHours, even if the strategy's indicator hasn't reversed yet. Without
// this, trend-following strategies (SMA crossover, breakouts) can ride a position for days.
export function capHoldingPeriod(
  candles: Candle[],
  signals: Signal[],
  maxHoldHours: number
): Signal[] {
  const capped: Signal[] = [];
  let inPosition = false;
  let entryIndex = -1;

  for (let i = 0; i < candles.length; i++) {
    let action = signals[i]?.action ?? "hold";

    if (!inPosition) {
      if (action === "sell") action = "hold"; // ignore a sell signal while flat
      if (action === "buy") {
        inPosition = true;
        entryIndex = i;
      }
    } else {
      if (action === "buy") action = "hold"; // ignore a buy signal while already in
      if (action !== "sell" && i - entryIndex >= maxHoldHours) action = "sell";
      if (action === "sell") inPosition = false;
    }

    capped.push({ date: candles[i].date, action });
  }

  return capped;
}
