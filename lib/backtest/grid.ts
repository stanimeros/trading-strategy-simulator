import { StrategyParamSchema } from "@/lib/types";

// Generates an evenly spaced set of candidate values per param, then the cartesian
// product across all params — capped so a strategy with several knobs doesn't explode
// into an unreasonable number of backtests.
export function buildParamGrid(
  schema: StrategyParamSchema[],
  valuesPerParam = 3,
  maxCombos = 150
): Record<string, number>[] {
  if (schema.length === 0) return [{}];

  const axes = schema.map((s) => {
    const values = new Set<number>();
    const steps = Math.max(1, valuesPerParam - 1);
    for (let i = 0; i <= steps; i++) {
      const raw = s.min + ((s.max - s.min) * i) / steps;
      const snapped = Math.round(raw / s.step) * s.step;
      values.add(Math.min(s.max, Math.max(s.min, Number(snapped.toFixed(6)))));
    }
    return { key: s.key, values: Array.from(values) };
  });

  let combos: Record<string, number>[] = [{}];
  for (const axis of axes) {
    const next: Record<string, number>[] = [];
    for (const combo of combos) {
      for (const v of axis.values) next.push({ ...combo, [axis.key]: v });
    }
    combos = next;
  }

  if (combos.length > maxCombos) {
    // Deterministic thinning (not random) so a re-run produces the same grid.
    const stride = Math.ceil(combos.length / maxCombos);
    combos = combos.filter((_, i) => i % stride === 0);
  }

  return combos;
}
