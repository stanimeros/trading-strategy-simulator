import { Candle, Signal, StrategyDefinition } from "@/lib/types";
import { highestHigh, lowestLow } from "@/lib/strategies/helpers";
import { applyTrailingRiskExits } from "@/lib/strategies/riskExits";
import { STOP_LOSS_PCT, TAKE_PROFIT_PCT } from "@/lib/strategies/riskDefaults";

// Ichimoku Cloud: tenkan/kijun conversion-vs-base line cross, confirmed by price being
// above the "cloud" (the senkou span A/B region, projected forward by kijunPeriod bars,
// per the standard Ichimoku plotting convention) — the most mechanically distinct
// addition to this codebase's strategy set (no other multi-line confirmation system
// exists among the rest). A practitioner 8-year BTC backtest (literature/gaps.md) found
// +182% total return on just 12 trades / 22% time-in-market — low trade frequency that
// should survive realistic fees better than several higher-frequency strategies here.
// The classic 9/26/52 periods are tuned for daily bars; exposed as tunable params (not
// hardcoded) so the optimizer can rescale them for this codebase's hourly bars.
function generateSignals(candles: Candle[], params: Record<string, number>): Signal[] {
  const tenkanPeriod = Math.max(2, Math.round(params.tenkanPeriod ?? 9));
  const kijunPeriod = Math.max(tenkanPeriod + 1, Math.round(params.kijunPeriod ?? 26));
  const senkouBPeriod = Math.max(kijunPeriod + 1, Math.round(params.senkouBPeriod ?? 52));
  const maxHoldHours = Math.max(1, Math.round(params.maxHoldHours ?? 400));

  const midpoint = (period: number, i: number): number | null => {
    const hh = highestHigh(candles, period, i);
    const ll = lowestLow(candles, period, i);
    return hh !== null && ll !== null ? (hh + ll) / 2 : null;
  };

  const tenkan = candles.map((_, i) => midpoint(tenkanPeriod, i));
  const kijun = candles.map((_, i) => midpoint(kijunPeriod, i));
  const spanARaw = candles.map((_, i) =>
    tenkan[i] !== null && kijun[i] !== null ? ((tenkan[i] as number) + (kijun[i] as number)) / 2 : null
  );
  const spanBRaw = candles.map((_, i) => midpoint(senkouBPeriod, i));

  const signals: Signal[] = [];
  let inPosition = false;
  let prevTenkan: number | null = null;
  let prevKijun: number | null = null;

  for (let i = 0; i < candles.length; i++) {
    let action: Signal["action"] = "hold";
    const t = tenkan[i];
    const k = kijun[i];
    // The cloud at bar i is formed by span A/B computed kijunPeriod bars earlier,
    // projected forward — standard Ichimoku plotting convention.
    const cloudIndex = i - kijunPeriod;
    const spanA = cloudIndex >= 0 ? spanARaw[cloudIndex] : null;
    const spanB = cloudIndex >= 0 ? spanBRaw[cloudIndex] : null;

    if (t !== null && k !== null && prevTenkan !== null && prevKijun !== null && spanA !== null && spanB !== null) {
      const crossedUp = prevTenkan <= prevKijun && t > k;
      const crossedDown = prevTenkan >= prevKijun && t < k;
      const cloudTop = Math.max(spanA, spanB);
      const cloudBottom = Math.min(spanA, spanB);
      const close = candles[i].close;

      if (crossedUp && close > cloudTop && !inPosition) {
        action = "buy";
        inPosition = true;
      } else if ((crossedDown || close < cloudBottom) && inPosition) {
        action = "sell";
        inPosition = false;
      }
    }

    signals.push({ date: candles[i].date, action });
    prevTenkan = t;
    prevKijun = k;
  }

  return applyTrailingRiskExits(candles, signals, {
    maxHoldHours,
    stopLossPct: STOP_LOSS_PCT,
    takeProfitPct: TAKE_PROFIT_PCT,
  });
}

export const ichimokuStrategy: StrategyDefinition = {
  id: "ichimoku",
  name: "Ichimoku Cloud",
  family: "trend",
  status: "active",
  description:
    "Σύστημα πολλαπλών γραμμών — αγοράζει όταν η γρήγορη γραμμή περνάει πάνω από την αργή ΚΑΙ η τιμή είναι πάνω από το \"σύννεφο\", πουλάει στο αντίστροφο.",
  paramSchema: [
    { key: "tenkanPeriod", label: "Tenkan period (hours)", min: 4, max: 24, step: 1, default: 9 },
    { key: "kijunPeriod", label: "Kijun period (hours)", min: 12, max: 72, step: 1, default: 26 },
    { key: "senkouBPeriod", label: "Senkou B period (hours)", min: 30, max: 150, step: 1, default: 52 },
    { key: "maxHoldHours", label: "Max hold time (hours)", min: 24, max: 1200, step: 1, default: 400 },
  ],
  generateSignals,
};
