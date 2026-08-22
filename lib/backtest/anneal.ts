import { StrategyParamSchema } from "@/lib/types";

// Simulated annealing: a general local-search metaheuristic, not tied to always climbing
// uphill. From a starting point it proposes a random single-parameter nudge; a move that
// improves the score is always taken, but a move that makes things worse is still taken
// with a probability that shrinks as the "temperature" cools over the run. That's what
// lets it escape a local optimum that plain hill climbing would get stuck on — early on
// it can wander into temporarily worse territory to find a better basin, then settles
// down and refines whatever it lands in.
export interface AnnealOptions {
  iterations?: number;
  initialTemperature?: number;
  coolingRate?: number;
  random?: () => number;
}

function neighbor(
  schema: StrategyParamSchema[],
  current: Record<string, number>,
  rand: () => number
): Record<string, number> {
  const s = schema[Math.floor(rand() * schema.length)];
  const direction = rand() < 0.5 ? -1 : 1;
  const magnitude = 1 + Math.floor(rand() * 3); // jump 1-3 steps at a time
  const nextValue = Math.min(s.max, Math.max(s.min, current[s.key] + direction * magnitude * s.step));
  return { ...current, [s.key]: nextValue };
}

// Runs annealing from each of `seeds` (e.g. the top few grid-search candidates) and
// returns whichever point scored best across all runs.
export function simulatedAnnealing(
  schema: StrategyParamSchema[],
  scoreFn: (params: Record<string, number>) => number,
  seeds: Record<string, number>[],
  options: AnnealOptions = {}
): Record<string, number> {
  if (schema.length === 0 || seeds.length === 0) return seeds[0] ?? {};

  const { iterations = 40, initialTemperature = 1, coolingRate = 0.9 } = options;
  const rand = options.random ?? Math.random;

  let bestParams = seeds[0];
  let bestScore = scoreFn(bestParams);

  for (const seed of seeds) {
    let current = seed;
    let currentScore = scoreFn(current);
    let temperature = initialTemperature;

    if (currentScore > bestScore) {
      bestScore = currentScore;
      bestParams = current;
    }

    for (let i = 0; i < iterations; i++) {
      const candidate = neighbor(schema, current, rand);
      const candidateScore = scoreFn(candidate);
      const delta = candidateScore - currentScore;

      if (delta > 0 || rand() < Math.exp(delta / Math.max(temperature, 1e-6))) {
        current = candidate;
        currentScore = candidateScore;
      }
      if (currentScore > bestScore) {
        bestScore = currentScore;
        bestParams = current;
      }

      temperature *= coolingRate;
    }
  }

  return bestParams;
}
