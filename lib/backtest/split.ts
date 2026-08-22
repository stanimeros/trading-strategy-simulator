import { Candle } from "@/lib/types";
import { TRAIN_VALIDATION_BOUNDARY_MS, VALIDATION_TEST_BOUNDARY_MS } from "@/lib/time";

export interface CandleSplit {
  train: Candle[];
  validation: Candle[];
  test: Candle[];
}

function splitCandlesAt(
  candles: Candle[],
  trainEnd: number,
  validationEnd: number,
  testEnd: number
): CandleSplit {
  const train: Candle[] = [];
  const validation: Candle[] = [];
  const test: Candle[] = [];

  for (const c of candles) {
    if (c.timestamp < trainEnd) train.push(c);
    else if (c.timestamp < validationEnd) validation.push(c);
    else if (c.timestamp < testEnd) test.push(c);
  }

  return { train, validation, test };
}

// Calendar-based split, not an arbitrary fraction of whatever data happens to exist:
// train = before 2024, validation = all of 2024, test = 2025 onward (held out, never
// touched during parameter search — this is what a "test" set means).
export function splitCandles(candles: Candle[]): CandleSplit {
  return splitCandlesAt(candles, TRAIN_VALIDATION_BOUNDARY_MS, VALIDATION_TEST_BOUNDARY_MS, Infinity);
}

function shiftYearsUTC(ms: number, years: number): number {
  const d = new Date(ms);
  return Date.UTC(d.getUTCFullYear() + years, d.getUTCMonth(), d.getUTCDate());
}

export interface WalkForwardFold {
  label: string;
  split: CandleSplit;
}

// Walk-forward folds: repeats the exact same train/validation/test shape as the primary
// split, just shifted back one calendar year at a time — fold for 2024 is train<2023,
// validation=2023, test=2024; fold for 2023 is train<2022, validation=2022, test=2023;
// and so on. Each fold is a fully independent, self-contained optimization (its own
// parameter search never sees data outside its own train/validation window), so there's
// no leakage between folds even though, e.g., 2024 serves as "test" in one fold and
// "validation" in the primary split — those are two separate experiments. This is what
// lets you see whether a strategy's out-of-sample performance holds up across multiple
// years, not just the one the primary split happens to test on.
export function walkForwardFolds(candles: Candle[], lookbackYears = 3): WalkForwardFold[] {
  const folds: WalkForwardFold[] = [];

  for (let k = lookbackYears; k >= 1; k--) {
    const trainEnd = shiftYearsUTC(TRAIN_VALIDATION_BOUNDARY_MS, -k);
    const validationEnd = shiftYearsUTC(VALIDATION_TEST_BOUNDARY_MS, -k);
    const testEnd = shiftYearsUTC(VALIDATION_TEST_BOUNDARY_MS, -(k - 1));
    const split = splitCandlesAt(candles, trainEnd, validationEnd, testEnd);
    const testYear = new Date(validationEnd).getUTCFullYear();

    if (split.train.length >= 10 && split.validation.length >= 10 && split.test.length >= 10) {
      folds.push({ label: String(testYear), split });
    }
  }

  return folds;
}
