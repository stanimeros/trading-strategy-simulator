import { Candle, Signal } from "@/lib/types";

// Overrides a strategy's own exit timing with three hard risk limits, even if the
// strategy's indicator hasn't reversed yet: a max hold time (without it, trend-following
// strategies like SMA crossover/breakouts can ride a position for days), a stop-loss
// (without it, a losing position has no bound on how far it can fall before the strategy's
// own signal happens to reverse — e.g. RSI Mean Reversion could otherwise hold through a
// 40% drawdown while waiting for RSI to climb back above the overbought threshold), and a
// take-profit (locks in a large win instead of riding it back down while waiting for the
// strategy's own reversal signal).
export function applyRiskExits(
  candles: Candle[],
  signals: Signal[],
  {
    maxHoldHours,
    stopLossPct,
    takeProfitPct,
  }: { maxHoldHours: number; stopLossPct: number; takeProfitPct: number }
): Signal[] {
  const adjusted: Signal[] = [];
  let inPosition = false;
  let entryIndex = -1;
  let entryPrice = 0;

  for (let i = 0; i < candles.length; i++) {
    let action = signals[i]?.action ?? "hold";
    const price = candles[i].close;

    if (!inPosition) {
      if (action === "sell") action = "hold"; // ignore a sell signal while flat
      if (action === "buy") {
        inPosition = true;
        entryIndex = i;
        entryPrice = price;
      }
    } else {
      if (action === "buy") action = "hold"; // ignore a buy signal while already in
      const hoursHeld = i - entryIndex;
      const changePct = ((price - entryPrice) / entryPrice) * 100;
      const holdExpired = hoursHeld >= maxHoldHours;
      const stopHit = changePct <= -stopLossPct;
      const targetHit = changePct >= takeProfitPct;
      if (action !== "sell" && (holdExpired || stopHit || targetHit)) action = "sell";
      if (action === "sell") inPosition = false;
    }

    adjusted.push({ date: candles[i].date, action });
  }

  return adjusted;
}

// Same three hard limits as applyRiskExits, but for trend-following strategies: the stop
// trails the highest close seen since entry instead of the fixed entry price, so a winning
// trade gives back at most stopLossPct from its peak instead of exiting at a fixed target —
// letting a strong trend run instead of capping it. take-profit stays only as a hard
// backstop for an extreme single-bar spike. See literature/risk-exit-design.md: applying a
// fixed take-profit to a trend strategy converts what should be a "let winners run" system
// into one that caps its own upside, the opposite of what trend-following is supposed to do.
export function applyTrailingRiskExits(
  candles: Candle[],
  signals: Signal[],
  {
    maxHoldHours,
    stopLossPct,
    takeProfitPct,
  }: { maxHoldHours: number; stopLossPct: number; takeProfitPct: number }
): Signal[] {
  const adjusted: Signal[] = [];
  let inPosition = false;
  let entryIndex = -1;
  let entryPrice = 0;
  let peakPrice = 0;

  for (let i = 0; i < candles.length; i++) {
    let action = signals[i]?.action ?? "hold";
    const price = candles[i].close;

    if (!inPosition) {
      if (action === "sell") action = "hold"; // ignore a sell signal while flat
      if (action === "buy") {
        inPosition = true;
        entryIndex = i;
        entryPrice = price;
        peakPrice = price;
      }
    } else {
      if (action === "buy") action = "hold"; // ignore a buy signal while already in
      peakPrice = Math.max(peakPrice, price);
      const hoursHeld = i - entryIndex;
      const changeFromEntryPct = ((price - entryPrice) / entryPrice) * 100;
      const drawdownFromPeakPct = ((peakPrice - price) / peakPrice) * 100;
      const holdExpired = hoursHeld >= maxHoldHours;
      const trailingStopHit = drawdownFromPeakPct >= stopLossPct;
      const targetHit = changeFromEntryPct >= takeProfitPct;
      if (action !== "sell" && (holdExpired || trailingStopHit || targetHit)) action = "sell";
      if (action === "sell") inPosition = false;
    }

    adjusted.push({ date: candles[i].date, action });
  }

  return adjusted;
}
