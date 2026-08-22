import { Candle } from "@/lib/types";

export interface CandleSplit {
  train: Candle[];
  validation: Candle[];
  test: Candle[];
}

// Chronological 3-way split: oldest third for training, middle third for validation,
// most recent third (closest to "now") held out as a final, unbiased test — the strategy
// and its parameters are never tuned against this slice.
export function splitCandles(candles: Candle[]): CandleSplit {
  const third = Math.floor(candles.length / 3);
  return {
    train: candles.slice(0, third),
    validation: candles.slice(third, third * 2),
    test: candles.slice(third * 2),
  };
}
