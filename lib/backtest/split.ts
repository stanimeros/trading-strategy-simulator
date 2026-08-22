import { Candle } from "@/lib/types";

export interface CandleSplit {
  train: Candle[];
  validation: Candle[];
  test: Candle[];
}

const TRAIN_FRACTION = 0.6;
const VALIDATION_FRACTION = 0.2;
// test gets the remaining 0.2

// Proportional split of each asset's own history, not fixed calendar boundaries: a
// calendar cutoff (e.g. "train = before 2024") gives short-history coins like PEPE
// (listed 2023) a tiny, noisy train set and no real validation/test signal. Splitting
// by fraction of available candles instead gives every asset a comparable, meaningful
// train/validation/test — the test slice is still the most recent chunk, held out and
// never touched during parameter search.
export function splitCandles(candles: Candle[]): CandleSplit {
  const trainEnd = Math.floor(candles.length * TRAIN_FRACTION);
  const validationEnd = Math.floor(candles.length * (TRAIN_FRACTION + VALIDATION_FRACTION));

  return {
    train: candles.slice(0, trainEnd),
    validation: candles.slice(trainEnd, validationEnd),
    test: candles.slice(validationEnd),
  };
}
