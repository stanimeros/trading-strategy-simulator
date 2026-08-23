import { Candle, Signal, StrategyDefinition } from "@/lib/types";
import { atr } from "@/lib/strategies/helpers";
import { applyTrailingRiskExits } from "@/lib/strategies/riskExits";
import { STOP_LOSS_PCT, TAKE_PROFIT_PCT } from "@/lib/strategies/riskDefaults";

// Supertrend: an ATR-offset band that flips above/below price, giving a binary
// trend/flat signal with the stop built into the indicator itself. Real BTC-specific
// backtest (Boring Edge, literature/gaps.md): 33.0% CAGR vs. buy-and-hold's 37.6%, but
// max drawdown -61.5% vs. -83.2% and only 49.5% time-in-market — meaningfully better
// capital protection than pure buy-and-hold, a different risk profile than this
// codebase's other trend strategies. Mechanically distinct: momentum-breakout/
// macd-trend/sma-crossover all react to price vs. a moving average or fixed channel;
// this reacts to price vs. a volatility-adaptive (ATR-scaled) band that trails the trend.
function generateSignals(candles: Candle[], params: Record<string, number>): Signal[] {
  const atrPeriod = Math.max(2, Math.round(params.atrPeriod ?? 10));
  const multiplier = params.multiplier ?? 3;
  const maxHoldHours = Math.max(1, Math.round(params.maxHoldHours ?? 200));

  const signals: Signal[] = [];
  let inPosition = false;
  let finalUpperBand = 0;
  let finalLowerBand = 0;
  let bandsInitialized = false;
  let trendUp = true;

  for (let i = 0; i < candles.length; i++) {
    const candle = candles[i];
    let action: Signal["action"] = "hold";
    const a = atr(candles, atrPeriod, i);

    if (a !== null) {
      const mid = (candle.high + candle.low) / 2;
      const basicUpper = mid + multiplier * a;
      const basicLower = mid - multiplier * a;

      if (!bandsInitialized) {
        finalUpperBand = basicUpper;
        finalLowerBand = basicLower;
        bandsInitialized = true;
      } else {
        const prevClose = candles[i - 1].close;
        finalUpperBand =
          basicUpper < finalUpperBand || prevClose > finalUpperBand ? basicUpper : finalUpperBand;
        finalLowerBand =
          basicLower > finalLowerBand || prevClose < finalLowerBand ? basicLower : finalLowerBand;
      }

      const wasUp = trendUp;
      if (candle.close > finalUpperBand) trendUp = true;
      else if (candle.close < finalLowerBand) trendUp = false;

      if (trendUp && !wasUp && !inPosition) {
        action = "buy";
        inPosition = true;
      } else if (!trendUp && wasUp && inPosition) {
        action = "sell";
        inPosition = false;
      }
    }

    signals.push({ date: candle.date, action });
  }

  return applyTrailingRiskExits(candles, signals, {
    maxHoldHours,
    stopLossPct: STOP_LOSS_PCT,
    takeProfitPct: TAKE_PROFIT_PCT,
  });
}

export const supertrendStrategy: StrategyDefinition = {
  id: "supertrend",
  name: "Supertrend",
  family: "trend",
  status: "active",
  description:
    "Ακολουθεί μια ζώνη που προσαρμόζεται στη διακύμανση της τιμής (ATR) — αγοράζει όταν η τιμή σπάει πάνω από τη ζώνη, πουλάει όταν σπάει κάτω.",
  paramSchema: [
    { key: "atrPeriod", label: "ATR period (hours)", min: 4, max: 48, step: 1, default: 10 },
    { key: "multiplier", label: "Band multiplier", min: 1, max: 6, step: 0.1, default: 3 },
    { key: "maxHoldHours", label: "Max hold time (hours)", min: 24, max: 1000, step: 1, default: 200 },
  ],
  generateSignals,
};
