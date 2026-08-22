import { AssetDefinition, Candle, StrategyDefinition } from "@/lib/types";
import { runBacktest } from "@/lib/backtest/engine";
import { CandleSplit } from "@/lib/backtest/split";
import { buildParamGrid } from "@/lib/backtest/grid";
import { variableNeighborhoodSearch } from "@/lib/backtest/vns";

export interface SplitPerformance {
  totalReturnPct: number;
  maxDrawdownPct: number;
  sharpeRatio: number;
  winRate: number;
  numTrades: number;
}

export interface OptimizeResult {
  strategyId: string;
  strategyName: string;
  bestParams: Record<string, number>;
  train: SplitPerformance;
  validation: SplitPerformance;
  test: SplitPerformance;
}

function toPerf(result: { totalReturnPct: number; maxDrawdownPct: number; sharpeRatio: number; winRate: number; numTrades: number }): SplitPerformance {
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
  });
}

// A config that never trades scores Sharpe=0, which can beat a config with a losing
// Sharpe — that would make the optimizer "prefer" doing nothing. This score disqualifies
// non-trading configs (unless truly nothing trades) so the search doesn't drift there.
function trainScore(result: { numTrades: number; sharpeRatio: number }): number {
  return result.numTrades > 0 ? result.sharpeRatio : -1000;
}

// Grid-searches a strategy's parameters on TRAIN for broad coverage, then refines around
// the best few finds with Variable Neighborhood Search (grow the perturbation size to
// escape a local optimum, anneal locally to refine within it) for far finer resolution
// than a bigger grid would afford. Every candidate this produces is then re-evaluated on
// VALIDATION (data the search never saw) and whichever one generalizes best there wins —
// not just whichever scored highest on train — since that's what keeps the pick from
// being a train-set fluke. TEST is only ever touched once, at the very end, for an honest
// read on out-of-sample performance.
export function optimizeStrategy(
  asset: AssetDefinition,
  strategy: StrategyDefinition,
  split: CandleSplit,
  initialCapital: number,
  feePct: number
): OptimizeResult | null {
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

  let best = topCandidates[0];
  let bestValidation = backtestOn(asset, strategy, validation, best.params, initialCapital, feePct);
  for (const candidate of topCandidates.slice(1)) {
    const validationResult = backtestOn(
      asset,
      strategy,
      validation,
      candidate.params,
      initialCapital,
      feePct
    );
    if (validationResult.sharpeRatio > bestValidation.sharpeRatio) {
      best = candidate;
      bestValidation = validationResult;
    }
  }

  const testResult = backtestOn(asset, strategy, test, best.params, initialCapital, feePct);

  return {
    strategyId: strategy.id,
    strategyName: strategy.name,
    bestParams: best.params,
    train: toPerf(best.result),
    validation: toPerf(bestValidation),
    test: toPerf(testResult),
  };
}
