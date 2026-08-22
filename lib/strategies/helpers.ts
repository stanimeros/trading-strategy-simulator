import { Candle, Signal } from "@/lib/types";

export function sma(candles: Candle[], period: number, index: number): number | null {
  if (index + 1 < period) return null;
  let sum = 0;
  for (let i = index - period + 1; i <= index; i++) sum += candles[i].close;
  return sum / period;
}

export function rsi(candles: Candle[], period: number, index: number): number | null {
  if (index < period) return null;
  let gains = 0;
  let losses = 0;
  for (let i = index - period + 1; i <= index; i++) {
    const diff = candles[i].close - candles[i - 1].close;
    if (diff >= 0) gains += diff;
    else losses -= diff;
  }
  if (losses === 0) return 100;
  const rs = gains / losses;
  return 100 - 100 / (1 + rs);
}

export function highestClose(candles: Candle[], period: number, index: number): number | null {
  if (index + 1 < period) return null;
  let max = -Infinity;
  for (let i = index - period + 1; i <= index; i++) max = Math.max(max, candles[i].close);
  return max;
}

export function lowestClose(candles: Candle[], period: number, index: number): number | null {
  if (index + 1 < period) return null;
  let min = Infinity;
  for (let i = index - period + 1; i <= index; i++) min = Math.min(min, candles[i].close);
  return min;
}

export function stddev(candles: Candle[], period: number, index: number): number | null {
  const mean = sma(candles, period, index);
  if (mean === null) return null;
  let sumSq = 0;
  for (let i = index - period + 1; i <= index; i++) sumSq += (candles[i].close - mean) ** 2;
  return Math.sqrt(sumSq / period);
}

export function vwap(candles: Candle[], period: number, index: number): number | null {
  if (index + 1 < period) return null;
  let pv = 0;
  let vol = 0;
  for (let i = index - period + 1; i <= index; i++) {
    pv += candles[i].close * candles[i].volume;
    vol += candles[i].volume;
  }
  return vol === 0 ? null : pv / vol;
}

export function smaOf(values: number[], period: number, index: number): number | null {
  if (index + 1 < period) return null;
  let sum = 0;
  for (let i = index - period + 1; i <= index; i++) sum += values[i];
  return sum / period;
}

// Buys on a fast/slow crossover up, sells on crossover down — shared by every strategy
// whose signal is "two moving averages of some series cross" (price SMAs, OBV SMAs, ...).
export function crossoverSignals(
  candles: Candle[],
  fast: (number | null)[],
  slow: (number | null)[]
): Signal[] {
  const signals: Signal[] = [];
  let inPosition = false;
  let prevFast: number | null = null;
  let prevSlow: number | null = null;

  for (let i = 0; i < candles.length; i++) {
    const f = fast[i];
    const s = slow[i];
    let action: Signal["action"] = "hold";

    if (f !== null && s !== null && prevFast !== null && prevSlow !== null) {
      const crossedUp = prevFast <= prevSlow && f > s;
      const crossedDown = prevFast >= prevSlow && f < s;
      if (crossedUp && !inPosition) {
        action = "buy";
        inPosition = true;
      } else if (crossedDown && inPosition) {
        action = "sell";
        inPosition = false;
      }
    }

    signals.push({ date: candles[i].date, action });
    prevFast = f;
    prevSlow = s;
  }

  return signals;
}
