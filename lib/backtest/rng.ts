// Deterministic PRNG (mulberry32) seeded from a string — lets scripts/optimize.ts's VNS
// step (lib/backtest/vns.ts) be reproducible run-to-run on identical data, instead of
// silently landing on a different local optimum via unseeded Math.random() every time a
// search runs. This is what let XAU/weekly-momentum's DSR flip from 0.9501 to 0 between
// two runs on nearly-identical candle history (GOAL.md's search-methodology update) — with
// no seed, there was no way to tell "the data changed" apart from "the search rolled
// different dice." Seeding by (assetId, strategyId) keeps every cell's search independent
// and reproducible without needing a single global seed.
function hashSeed(seed: string): number {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) {
    h = Math.imul(h ^ seed.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  return h >>> 0;
}

export function createSeededRandom(seed: string): () => number {
  let a = hashSeed(seed);
  return function random() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
