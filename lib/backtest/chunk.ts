import { Candle } from "@/lib/types";

// Splits a candle series into consecutive chunks of roughly `durationMs` each, in order —
// used to see whether a strategy performs consistently period-to-period, or whether one
// good stretch is carrying an otherwise mediocre result.
export function chunkCandlesByDuration(candles: Candle[], durationMs: number): Candle[][] {
  if (candles.length === 0) return [];

  const chunks: Candle[][] = [];
  let chunkStart = candles[0].timestamp;
  let current: Candle[] = [];

  for (const c of candles) {
    if (c.timestamp >= chunkStart + durationMs) {
      if (current.length > 0) chunks.push(current);
      current = [];
      chunkStart = c.timestamp;
    }
    current.push(c);
  }
  if (current.length > 0) chunks.push(current);

  return chunks;
}
