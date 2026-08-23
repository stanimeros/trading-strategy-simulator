import { AssetDefinition, Candle, StrategyDefinition, StrategyParamSchema } from "@/lib/types";
import { ANNUALIZATION_FACTOR, runBacktest } from "@/lib/backtest/engine";
import { deflatedSharpeRatio } from "@/lib/backtest/deflatedSharpe";
import { probabilityOfBacktestOverfitting } from "@/lib/backtest/pbo";
import { CandleSplit, splitCandles } from "@/lib/backtest/split";
import { buildParamGrid } from "@/lib/backtest/grid";
import { variableNeighborhoodSearch } from "@/lib/backtest/vns";
import { chunkCandlesByDuration } from "@/lib/backtest/chunk";
import { computeStats, ChunkResult, Stats } from "@/lib/backtest/stats";
import { SLIPPAGE_BPS_BY_TIER } from "@/lib/backtest/slippageDefaults";
import { DAY_MS } from "@/lib/time";

export interface SplitPerformance {
  totalReturnPct: number;
  maxDrawdownPct: number;
  sharpeRatio: number;
  winRate: number;
  numTrades: number;
}

export interface StabilityReport {
  neighborMinSharpe: number;
  neighborMaxSharpe: number;
  isSpike: boolean;
}

export interface OptimizeResult {
  strategyId: string;
  strategyName: string;
  bestParams: Record<string, number>;
  train: SplitPerformance;
  validation: SplitPerformance;
  test: SplitPerformance;
  stability: StabilityReport;
  weeklyStats: Stats;
  biweeklyStats: Stats;
  monthlyStats: Stats;
  // Probability in [0, 1] that the test Sharpe reflects real skill rather than the best of
  // the search's own trials — see lib/backtest/deflatedSharpe.ts. Below ~0.95 is
  // conventionally read as "not yet distinguishable from noise."
  deflatedSharpe: number;
  // Probability of Backtest Overfitting via CSCV — see lib/backtest/pbo.ts. A second,
  // differently-constructed overfitting signal alongside deflatedSharpe (resampling the
  // finalists' own validation data rather than assuming a trial-Sharpe distribution).
  // null when there wasn't enough validation data/finalists to run the test. > 0.5 is
  // conventionally read as "more likely overfit than not."
  pbo: number | null;
}

function toPerf(result: {
  totalReturnPct: number;
  maxDrawdownPct: number;
  sharpeRatio: number;
  winRate: number;
  numTrades: number;
}): SplitPerformance {
  return {
    totalReturnPct: result.totalReturnPct,
    maxDrawdownPct: result.maxDrawdownPct,
    sharpeRatio: result.sharpeRatio,
    winRate: result.winRate,
    numTrades: result.numTrades,
  };
}

function backtestOn(
  asset: AssetDefinition,
  strategy: StrategyDefinition,
  candles: Candle[],
  params: Record<string, number>,
  initialCapital: number,
  feePct: number
) {
  const signals = strategy.generateSignals(candles, params);
  return runBacktest({
    asset,
    strategyId: strategy.id,
    strategyName: strategy.name,
    params,
    candles,
    signals,
    initialCapital,
    feePct,
    slippageBps: SLIPPAGE_BPS_BY_TIER[asset.liquidityTier],
  });
}

// Independent backtests over each fixed-duration chunk (fresh capital per chunk), one
// return% per chunk — the raw material for the pooled min/max/median/mean stats.
function chunkReturns(
  asset: AssetDefinition,
  strategy: StrategyDefinition,
  candles: Candle[],
  params: Record<string, number>,
  initialCapital: number,
  feePct: number,
  durationMs: number
): ChunkResult[] {
  return chunkCandlesByDuration(candles, durationMs)
    .filter((c) => c.length >= 5)
    .map((c) => {
      const result = backtestOn(asset, strategy, c, params, initialCapital, feePct);
      return { totalReturnPct: result.totalReturnPct, numTrades: result.numTrades };
    });
}

// Below this many trades a Sharpe ratio is measuring luck more than edge — a config with
// 6 trades and a great-looking Sharpe is one bad trade away from a terrible one. Without
// a floor here, the search can (and did: ADA/RSI Mean Reversion regressed to a 6-trade
// fluke the moment stopLossPct widened the search space) prefer a lucky low-sample config
// over a robust, higher-volume one with a lower but real Sharpe.
//
// Raised from 10 to 30 (matching the UI's own "thin" display threshold, app/optimize/
// page.tsx) after adding the PBO/CSCV overfitting check (lib/backtest/pbo.ts,
// literature/README.md): every near-miss DSR>=0.95 candidate the search had picked under
// the old floor (XAU/SHIB/UNI/FET/SOL momentum-breakout and intraday-momentum) turned out
// to have under 30 test trades, and every genuinely >=30-trade cell in that same run had
// DSR collapse to near-zero — i.e. the old floor was letting the search select exactly
// the kind of thin, lucky-looking winner this constant exists to prevent, it just wasn't
// strict enough to catch it at this project's trade frequencies.
const MIN_TRADES = 30;

// A config that never trades scores Sharpe=0, which can beat a config with a losing
// Sharpe — that would make the optimizer "prefer" doing nothing. This score disqualifies
// non-trading and low-sample configs so the search doesn't drift there.
function trainScore(result: { numTrades: number; sharpeRatio: number }): number {
  return result.numTrades >= MIN_TRADES ? result.sharpeRatio : -1000;
}

// Same low-sample disqualification, applied when picking whichever candidate generalizes
// best on validation — a candidate can't win just because it got lucky on a handful of
// validation trades either.
function validationScore(result: { numTrades: number; sharpeRatio: number }): number {
  return result.numTrades >= MIN_TRADES ? result.sharpeRatio : -1000;
}

function clamp(schema: StrategyParamSchema, value: number): number {
  return Math.min(schema.max, Math.max(schema.min, value));
}

// One immediate neighbor per direction per param (e.g. 4 params → up to 8 neighbors) —
// nudges a single param by one step, holding everything else at bestParams.
function neighborParams(
  schema: StrategyParamSchema[],
  base: Record<string, number>
): Record<string, number>[] {
  const neighbors: Record<string, number>[] = [];
  for (const s of schema) {
    for (const direction of [-1, 1]) {
      const value = clamp(s, base[s.key] + direction * s.step);
      if (value !== base[s.key]) neighbors.push({ ...base, [s.key]: value });
    }
  }
  return neighbors;
}

// Diagnoses whether bestParams sits in a stable basin or an isolated spike: scores every
// immediate neighbor (one param nudged by one step) on VALIDATION — never on test, so
// this stays a pure diagnostic and doesn't leak the held-out split into anything. A spike
// (every neighbor much worse than the chosen point) means the strategy's logic is too
// brittle or the param space too thin to express a robust edge — no amount of extra
// search would fix that. A stable basin (neighbors score similarly) means the search
// landed on something structural, not a fluke.
function stabilityReport(
  asset: AssetDefinition,
  strategy: StrategyDefinition,
  validationCandles: Candle[],
  bestParams: Record<string, number>,
  validationSharpe: number,
  initialCapital: number,
  feePct: number
): StabilityReport {
  const neighbors = neighborParams(strategy.paramSchema, bestParams);
  if (neighbors.length === 0) {
    return { neighborMinSharpe: validationSharpe, neighborMaxSharpe: validationSharpe, isSpike: false };
  }

  const sharpes = neighbors.map(
    (params) => backtestOn(asset, strategy, validationCandles, params, initialCapital, feePct).sharpeRatio
  );
  const neighborMinSharpe = Math.min(...sharpes);
  const neighborMaxSharpe = Math.max(...sharpes);
  // "Spike" = the chosen point beats every immediate neighbor by a wide margin — an
  // isolated peak rather than a plateau.
  const isSpike = validationSharpe > 0 && validationSharpe - neighborMaxSharpe > 0.5;

  return { neighborMinSharpe, neighborMaxSharpe, isSpike };
}

interface SearchResult {
  bestParams: Record<string, number>;
  train: ReturnType<typeof backtestOn>;
  validation: ReturnType<typeof backtestOn>;
  test: ReturnType<typeof backtestOn>;
  trialSharpes: number[]; // quality-filtered validation Sharpes — spread estimate only, see deflatedSharpe.ts
  numTrials: number; // full train-grid size — the actual search width DSR corrects for
  pbo: number | null; // CSCV overfitting probability across the validation finalists
}

// Grid-searches a strategy's parameters on TRAIN for broad coverage, then refines around
// the best few finds with Variable Neighborhood Search (grow the perturbation size to
// escape a local optimum, anneal locally to refine within it) for far finer resolution
// than a bigger grid would afford. Every candidate this produces is then re-evaluated on
// VALIDATION (data the search never saw) and whichever one generalizes best there wins —
// not just whichever scored highest on train — since that's what keeps the pick from
// being a train-set fluke. TEST is only ever touched once, at the very end, for an honest
// read on out-of-sample performance.
function searchBestParams(
  asset: AssetDefinition,
  strategy: StrategyDefinition,
  split: CandleSplit,
  initialCapital: number,
  feePct: number
): SearchResult | null {
  const { train, validation, test } = split;
  if (train.length < 10 || validation.length < 10 || test.length < 10) return null;

  const grid = buildParamGrid(strategy.paramSchema);

  const trainScored = grid.map((params) => ({
    params,
    result: backtestOn(asset, strategy, train, params, initialCapital, feePct),
  }));
  trainScored.sort((a, b) => trainScore(b.result) - trainScore(a.result));
  const topCandidates = trainScored.slice(0, Math.min(5, trainScored.length));

  if (strategy.paramSchema.length > 0 && topCandidates.length > 0) {
    const refinedParams = variableNeighborhoodSearch(
      strategy.paramSchema,
      (params) => trainScore(backtestOn(asset, strategy, train, params, initialCapital, feePct)),
      topCandidates.slice(0, 3).map((c) => c.params)
    );
    topCandidates.push({
      params: refinedParams,
      result: backtestOn(asset, strategy, train, refinedParams, initialCapital, feePct),
    });
  }

  const validationResults = topCandidates.map((candidate) => ({
    candidate,
    result: backtestOn(asset, strategy, validation, candidate.params, initialCapital, feePct),
  }));

  let best = topCandidates[0];
  let bestValidation = validationResults[0].result;
  let bestValidationScore = validationScore(bestValidation);
  for (const { candidate, result } of validationResults.slice(1)) {
    const score = validationScore(result);
    if (score > bestValidationScore) {
      best = candidate;
      bestValidation = result;
      bestValidationScore = score;
    }
  }

  const testResult = backtestOn(asset, strategy, test, best.params, initialCapital, feePct);

  // DSR's spread (sigma) is estimated from the finalists actually compared on validation
  // (topCandidates, ~4-6), not the full raw train grid (up to 150) — the full grid sweeps
  // a wide, deliberately heterogeneous param range where most points are known-bad by
  // construction (e.g. a very short lookback paired with a very long max-hold), and
  // treating their Sharpes as spread inputs inflates sigma enormously, swamping the
  // deflation benchmark (observed: every asset/strategy came back with DSR ≈ 0, including
  // a strong, literature-supported Sharpe). Excludes low-trade candidates for the same
  // reason trainScore/validationScore do: a config with a handful of trades can show a
  // wild Sharpe that isn't a real trial.
  //
  // The trial *count* DSR corrects for is a separate concern from this spread estimate —
  // see numTrials below and deflatedSharpe.ts's DeflatedSharpeInput comment: shrinking the
  // count down to this same filtered finalist set would understate how much of a search
  // actually happened before these finalists were even chosen.
  const qualifyingValidationResults = validationResults.filter((v) => v.result.numTrades >= MIN_TRADES);

  const trialSharpes = qualifyingValidationResults.map(
    (v) => v.result.sharpeRatio / ANNUALIZATION_FACTOR
  );

  // The actual search width: every distinct parameter config scored on train (the grid),
  // regardless of how it later fared — this is what the multiple-testing correction is
  // meant to punish, so it must not be filtered down to only the survivors.
  const numTrials = trainScored.length;

  // Same finalist set DSR uses as its trial population, resampled instead of scored
  // directly — see lib/backtest/pbo.ts for why this is a differently-constructed check,
  // not a duplicate of trialSharpes above.
  const pbo = probabilityOfBacktestOverfitting({
    candidateReturns: qualifyingValidationResults.map((v) => v.result.periodReturns),
  });

  return {
    bestParams: best.params,
    train: best.result,
    validation: bestValidation,
    test: testResult,
    trialSharpes,
    numTrials,
    pbo,
  };
}

// Searches once on train<2024 / validation=2024 / test=2025+ to pick "the" config, then
// chunks the test window into weekly/biweekly/monthly pieces to show the distribution of
// outcomes (not just its average) over that same held-out period.
export function optimizeStrategy(
  asset: AssetDefinition,
  strategy: StrategyDefinition,
  allCandles: Candle[],
  initialCapital: number,
  feePct: number
): OptimizeResult | null {
  const split = splitCandles(allCandles);
  const primary = searchBestParams(asset, strategy, split, initialCapital, feePct);
  if (!primary) return null;

  const pool = (durationMs: number) =>
    chunkReturns(asset, strategy, split.test, primary.bestParams, initialCapital, feePct, durationMs);

  const stability = stabilityReport(
    asset,
    strategy,
    split.validation,
    primary.bestParams,
    primary.validation.sharpeRatio,
    initialCapital,
    feePct
  );

  return {
    strategyId: strategy.id,
    strategyName: strategy.name,
    bestParams: primary.bestParams,
    train: toPerf(primary.train),
    validation: toPerf(primary.validation),
    test: toPerf(primary.test),
    stability,
    weeklyStats: computeStats(pool(7 * DAY_MS)),
    biweeklyStats: computeStats(pool(14 * DAY_MS)),
    monthlyStats: computeStats(pool(30 * DAY_MS)),
    deflatedSharpe: deflatedSharpeRatio({
      periodReturns: primary.test.periodReturns,
      trialSharpes: primary.trialSharpes,
      numTrials: primary.numTrials,
    }),
    pbo: primary.pbo,
  };
}
