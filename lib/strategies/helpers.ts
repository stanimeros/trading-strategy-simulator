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

export function highestHigh(candles: Candle[], period: number, index: number): number | null {
  if (index + 1 < period) return null;
  let max = -Infinity;
  for (let i = index - period + 1; i <= index; i++) max = Math.max(max, candles[i].high);
  return max;
}

export function lowestLow(candles: Candle[], period: number, index: number): number | null {
  if (index + 1 < period) return null;
  let min = Infinity;
  for (let i = index - period + 1; i <= index; i++) min = Math.min(min, candles[i].low);
  return min;
}

// Average True Range — mean of the true range (the widest of: high-low, |high-prevClose|,
// |low-prevClose|) over the window. Uses a plain moving average rather than Wilder's
// smoothing (the classic ATR convention) — close enough for this codebase's purpose
// (a volatility-scaled band offset, not a precise indicator match to charting software)
// and consistent with sma/rsi/stddev above all being plain-window recomputations.
export function atr(candles: Candle[], period: number, index: number): number | null {
  if (index + 1 < period) return null;
  let sum = 0;
  for (let i = index - period + 1; i <= index; i++) {
    const prevClose = i > 0 ? candles[i - 1].close : candles[i].close;
    const tr = Math.max(
      candles[i].high - candles[i].low,
      Math.abs(candles[i].high - prevClose),
      Math.abs(candles[i].low - prevClose)
    );
    sum += tr;
  }
  return sum / period;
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

// Exponential moving average of a dense (no leading gaps) numeric series — O(n), unlike
// sma/rsi/etc. above which recompute from scratch per index, because EMA is recursive
// (each point depends on the previous EMA value, not just a fixed window of raw inputs).
// Seeded with a plain SMA of the first `period` values, matching the standard convention.
function emaSeries(values: number[], period: number): (number | null)[] {
  const k = 2 / (period + 1);
  const result: (number | null)[] = new Array(values.length).fill(null);
  let sum = 0;
  for (let i = 0; i < values.length; i++) {
    if (i < period - 1) {
      sum += values[i];
      continue;
    }
    if (i === period - 1) {
      sum += values[i];
      result[i] = sum / period;
      continue;
    }
    result[i] = values[i] * k + (result[i - 1] as number) * (1 - k);
  }
  return result;
}

// MACD line (fast EMA - slow EMA) and its signal line (EMA of the MACD line itself).
// The signal line's EMA is computed over the dense run of MACD values starting once the
// slow EMA warms up (emaSeries requires no leading gaps), then scattered back to the
// original index positions.
export function macd(
  candles: Candle[],
  fastPeriod: number,
  slowPeriod: number,
  signalPeriod: number
): { macdLine: (number | null)[]; signalLine: (number | null)[] } {
  const closes = candles.map((c) => c.close);
  const fastEma = emaSeries(closes, fastPeriod);
  const slowEma = emaSeries(closes, slowPeriod);
  const macdLine: (number | null)[] = closes.map((_, i) =>
    fastEma[i] !== null && slowEma[i] !== null ? (fastEma[i] as number) - (slowEma[i] as number) : null
  );

  const firstValidIndex = macdLine.findIndex((v) => v !== null);
  const signalLine: (number | null)[] = new Array(candles.length).fill(null);
  if (firstValidIndex !== -1) {
    const dense = macdLine.slice(firstValidIndex) as number[];
    const denseSignal = emaSeries(dense, signalPeriod);
    denseSignal.forEach((v, i) => {
      signalLine[firstValidIndex + i] = v;
    });
  }

  return { macdLine, signalLine };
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
