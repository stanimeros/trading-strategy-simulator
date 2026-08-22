import { AssetDefinition, Candle, StrategyDefinition } from "@/lib/types";
import { runBacktest } from "@/lib/backtest/engine";
import { splitCandles } from "@/lib/backtest/split";
import { buildParamGrid } from "@/lib/backtest/grid";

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

// Grid-searches a strategy's parameters on TRAIN only, shortlists the top candidates by
// Sharpe, then picks whichever of those generalizes best on VALIDATION (data the grid
// search never saw) rather than just taking the train-set winner — that's what keeps the
// pick from being a train-set fluke. TEST is only ever touched once, at the very end, for
// an honest read on out-of-sample performance.
export function optimizeStrategy(
  asset: AssetDefinition,
  strategy: StrategyDefinition,
  allCandles: Candle[],
  initialCapital: number,
  feePct: number
): OptimizeResult | null {
  const { train, validation, test } = splitCandles(allCandles);
  if (train.length < 10 || validation.length < 10 || test.length < 10) return null;

  const grid = buildParamGrid(strategy.paramSchema);

  const trainScored = grid.map((params) => ({
    params,
    result: backtestOn(asset, strategy, train, params, initialCapital, feePct),
  }));
  // A config that never trades scores Sharpe=0, which can beat a config with a losing
  // Sharpe — that would make the optimizer "prefer" doing nothing. Rank any config that
  // actually traded above any that didn't, and only fall back to a non-trading config if
  // literally nothing in the grid ever trades.
  trainScored.sort((a, b) => {
    const aTraded = a.result.numTrades > 0 ? 1 : 0;
    const bTraded = b.result.numTrades > 0 ? 1 : 0;
    if (aTraded !== bTraded) return bTraded - aTraded;
    return b.result.sharpeRatio - a.result.sharpeRatio;
  });
  const topCandidates = trainScored.slice(0, Math.min(5, trainScored.length));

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
