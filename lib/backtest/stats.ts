export interface ChunkResult {
  totalReturnPct: number;
  numTrades: number;
}

export interface Stats {
  mean: number;
  median: number;
  min: number;
  max: number;
  count: number;
  positivePct: number; // % of values that were > 0 — "how often did this actually work"
  // % of chunks that had at least one trade — a strategy whose own required lookback
  // (e.g. weekly-momentum's formationHours) exceeds this chunk's duration can NEVER
  // trade within it, which pools as a deterministic 0.00% / 0% positive that reads as
  // "reliably breaks even" when it actually means "couldn't trade in a window this
  // short." Low tradedPct is the tell — the UI dims/flags stats when this is low.
  tradedPct: number;
}

export function computeStats(chunks: ChunkResult[]): Stats {
  if (chunks.length === 0) {
    return { mean: 0, median: 0, min: 0, max: 0, count: 0, positivePct: 0, tradedPct: 0 };
  }
  const values = chunks.map((c) => c.totalReturnPct);
  const sorted = [...values].sort((a, b) => a - b);
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  const mid = Math.floor(sorted.length / 2);
  const median = sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
  const positivePct = (values.filter((v) => v > 0).length / values.length) * 100;
  const tradedPct = (chunks.filter((c) => c.numTrades > 0).length / chunks.length) * 100;
  return {
    mean,
    median,
    min: sorted[0],
    max: sorted[sorted.length - 1],
    count: values.length,
    positivePct,
    tradedPct,
  };
}
