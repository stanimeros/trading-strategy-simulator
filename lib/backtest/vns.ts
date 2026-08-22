import { StrategyParamSchema } from "@/lib/types";

function clamp(schema: StrategyParamSchema, value: number): number {
  return Math.min(schema.max, Math.max(schema.min, value));
}

// "Shake": randomly perturbs k distinct parameters at once. Widening k is what lets VNS
// jump out of a basin that a single-parameter move (hill climbing, or the local search
// below) can't escape — it's a structurally bigger move, not just a bigger step.
function shake(
  schema: StrategyParamSchema[],
  point: Record<string, number>,
  k: number,
  rand: () => number
): Record<string, number> {
  const next = { ...point };
  const indices = schema.map((_, i) => i);
  for (let i = indices.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [indices[i], indices[j]] = [indices[j], indices[i]];
  }
  for (const idx of indices.slice(0, Math.min(k, schema.length))) {
    const s = schema[idx];
    const direction = rand() < 0.5 ? -1 : 1;
    const magnitude = 1 + Math.floor(rand() * 3);
    next[s.key] = clamp(s, next[s.key] + direction * magnitude * s.step);
  }
  return next;
}

// Local search from one starting point using simulated-annealing acceptance (a single
// parameter nudge per step; worse moves are still occasionally accepted, with
// probability shrinking as it "cools") — this generalizes plain hill climbing, which is
// just this same loop with the acceptance probability fixed at zero.
function localSearch(
  schema: StrategyParamSchema[],
  start: Record<string, number>,
  scoreFn: (params: Record<string, number>) => number,
  rand: () => number,
  iterations: number
): { params: Record<string, number>; score: number } {
  let current = { ...start };
  let currentScore = scoreFn(current);
  let best = current;
  let bestScore = currentScore;
  let temperature = 1;
  const coolingRate = 0.88;

  for (let i = 0; i < iterations; i++) {
    const s = schema[Math.floor(rand() * schema.length)];
    const direction = rand() < 0.5 ? -1 : 1;
    const candidate = { ...current, [s.key]: clamp(s, current[s.key] + direction * s.step) };
    const candidateScore = scoreFn(candidate);
    const delta = candidateScore - currentScore;

    if (delta > 0 || rand() < Math.exp(delta / Math.max(temperature, 1e-6))) {
      current = candidate;
      currentScore = candidateScore;
    }
    if (currentScore > bestScore) {
      bestScore = currentScore;
      best = current;
    }
    temperature *= coolingRate;
  }

  return { params: best, score: bestScore };
}

export interface VnsOptions {
  maxNeighborhood?: number;
  shakesPerNeighborhood?: number;
  localSearchIterations?: number;
  random?: () => number;
}

// Variable Neighborhood Search: from each seed (e.g. the top grid-search candidates),
// alternates between shaking (perturb a growing number of parameters at once) and
// annealed local search around the shaken point. An improvement resets the neighborhood
// back to its smallest size and the search continues from there; no improvement widens
// the neighborhood and tries again. This three-technique combination — broad grid
// coverage, SA-style local refinement, VNS-style structural escape from local optima —
// covers each other's blind spots: grid search alone under-samples, hill climbing alone
// gets stuck on the first hill, and annealing alone still searches in a fixed
// neighborhood shape.
export function variableNeighborhoodSearch(
  schema: StrategyParamSchema[],
  scoreFn: (params: Record<string, number>) => number,
  seeds: Record<string, number>[],
  options: VnsOptions = {}
): Record<string, number> {
  if (schema.length === 0 || seeds.length === 0) return seeds[0] ?? {};

  const {
    maxNeighborhood = Math.min(3, schema.length),
    shakesPerNeighborhood = 3,
    localSearchIterations = 20,
  } = options;
  const rand = options.random ?? Math.random;

  let globalBest = seeds[0];
  let globalBestScore = scoreFn(globalBest);

  for (const seed of seeds) {
    let current = seed;
    let currentScore = scoreFn(current);
    if (currentScore > globalBestScore) {
      globalBestScore = currentScore;
      globalBest = current;
    }

    let k = 1;
    while (k <= maxNeighborhood) {
      let improvedAtThisK = false;

      for (let attempt = 0; attempt < shakesPerNeighborhood; attempt++) {
        const shaken = shake(schema, current, k, rand);
        const { params: refined, score: refinedScore } = localSearch(
          schema,
          shaken,
          scoreFn,
          rand,
          localSearchIterations
        );

        if (refinedScore > currentScore) {
          current = refined;
          currentScore = refinedScore;
          improvedAtThisK = true;
          if (currentScore > globalBestScore) {
            globalBestScore = currentScore;
            globalBest = current;
          }
          break;
        }
      }

      k = improvedAtThisK ? 1 : k + 1;
    }
  }

  return globalBest;
}
