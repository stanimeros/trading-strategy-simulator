import { Candle } from "@/lib/types";
import { TRAIN_VALIDATION_BOUNDARY_MS, VALIDATION_TEST_BOUNDARY_MS } from "@/lib/time";

export interface CandleSplit {
  train: Candle[];
  validation: Candle[];
  test: Candle[];
}

// Calendar-based split, not an arbitrary fraction of whatever data happens to exist:
// train = before 2024, validation = all of 2024, test = 2025 onward (held out, never
// touched during parameter search — this is what a "test" set means).
export function splitCandles(candles: Candle[]): CandleSplit {
  const train: Candle[] = [];
  const validation: Candle[] = [];
  const test: Candle[] = [];

  for (const c of candles) {
    if (c.timestamp < TRAIN_VALIDATION_BOUNDARY_MS) train.push(c);
    else if (c.timestamp < VALIDATION_TEST_BOUNDARY_MS) validation.push(c);
    else test.push(c);
  }

  return { train, validation, test };
}
