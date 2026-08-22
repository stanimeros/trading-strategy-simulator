export interface Stats {
  mean: number;
  median: number;
  min: number;
  max: number;
  count: number;
  positivePct: number; // % of values that were > 0 — "how often did this actually work"
}

export function computeStats(values: number[]): Stats {
  if (values.length === 0) return { mean: 0, median: 0, min: 0, max: 0, count: 0, positivePct: 0 };
  const sorted = [...values].sort((a, b) => a - b);
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  const mid = Math.floor(sorted.length / 2);
  const median = sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
  const positivePct = (values.filter((v) => v > 0).length / values.length) * 100;
  return {
    mean,
    median,
    min: sorted[0],
    max: sorted[sorted.length - 1],
    count: values.length,
    positivePct,
  };
}
