import { Candle, Signal } from "@/lib/types";

export interface TripleBarrierLabel {
  entryIndex: number;
  label: 0 | 1; // 1 = take-profit hit before stop/max-hold, 0 = otherwise
}

// Replays the same trailing-stop/max-hold/take-profit walk as
// lib/strategies/riskExits.ts's applyTrailingRiskExits, but instead of producing a sell
// signal it records which barrier was hit first for each real entry the raw strategy
// would have taken (respecting the same flat/in-position gating the raw signal generator
// already applies) — the label a meta-model trains on.
export function labelTripleBarrier(
  candles: Candle[],
  rawSignals: Signal[],
  { maxHoldHours, stopLossPct, takeProfitPct }: { maxHoldHours: number; stopLossPct: number; takeProfitPct: number }
): TripleBarrierLabel[] {
  const labels: TripleBarrierLabel[] = [];
  let inPosition = false;
  let entryIndex = -1;
  let entryPrice = 0;
  let peakPrice = 0;

  for (let i = 0; i < candles.length; i++) {
    const action = rawSignals[i]?.action ?? "hold";
    const price = candles[i].close;

    if (!inPosition) {
      if (action === "buy") {
        inPosition = true;
        entryIndex = i;
        entryPrice = price;
        peakPrice = price;
      }
    } else {
      peakPrice = Math.max(peakPrice, price);
      const hoursHeld = i - entryIndex;
      const changeFromEntryPct = ((price - entryPrice) / entryPrice) * 100;
      const drawdownFromPeakPct = ((peakPrice - price) / peakPrice) * 100;
      const holdExpired = hoursHeld >= maxHoldHours;
      const trailingStopHit = drawdownFromPeakPct >= stopLossPct;
      const targetHit = changeFromEntryPct >= takeProfitPct;

      if (targetHit || trailingStopHit || holdExpired) {
        // Conservative tie-break when both could apply within the same closing-price
        // check (rare, but possible if price ran up past target then partially gave
        // it back in the same bar): the stop takes priority, matching the standard
        // worst-case backtesting assumption rather than crediting a win we can't
        // actually confirm happened first intra-bar.
        const label: 0 | 1 = targetHit && !trailingStopHit ? 1 : 0;
        labels.push({ entryIndex, label });
        inPosition = false;
      }
    }
  }

  return labels;
}
