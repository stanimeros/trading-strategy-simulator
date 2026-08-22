export function mean(values: number[]): number {
  return values.reduce((a, b) => a + b, 0) / (values.length || 1);
}

export function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

export interface MetricSummary {
  avg: number;
  median: number;
  min: number;
  max: number;
}

export function summarize(values: number[]): MetricSummary {
  return {
    avg: mean(values),
    median: median(values),
    min: Math.min(...values),
    max: Math.max(...values),
  };
}
