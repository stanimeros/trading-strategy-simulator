import { AssetDefinition, BacktestResult, Candle } from "@/lib/types";
import { CandleSplit } from "@/lib/backtest/split";
import { runBacktest } from "@/lib/backtest/engine";
import { applyTrailingRiskExits } from "@/lib/strategies/riskExits";
import { STOP_LOSS_PCT, TAKE_PROFIT_PCT } from "@/lib/strategies/riskDefaults";
import { generateRawSignals, momentumBreakoutStrategy } from "@/lib/strategies/momentumBreakout";
import { labelTripleBarrier } from "@/lib/metaLabel/tripleBarrier";
import { computeFeatures } from "@/lib/metaLabel/features";
import {
  applyScaler,
  fitScaler,
  LogisticModel,
  predictProb,
  Scaler,
  trainLogisticRegression,
} from "@/lib/metaLabel/logisticRegression";

// Same low-sample disqualification as lib/backtest/optimize.ts — a threshold that
// happens to leave only a handful of trades can show a great-looking but meaningless
// Sharpe on validation.
const MIN_TRADES = 10;
// Below this many labeled (feature, outcome) pairs, a logistic regression fit isn't
// trustworthy — report "insufficient data" rather than fitting noise.
const MIN_LABELED_ENTRIES = 30;
// A total count above the line above isn't enough on its own: an asset whose momentum-
// breakout entries never (or almost never) hit take-profit before stop/max-hold has
// nothing for the classifier to learn "what a winning entry looks like" from — it
// degenerates to predicting a near-constant low probability for everything, which still
// technically trains without error but is meaningless. Require both classes represented.
const MIN_CLASS_COUNT = 5;

// Fraction of raw entries to keep, ranked by predicted P(win) — NOT fixed absolute
// probability cutoffs. The triple-barrier win rate varies a lot by asset (a strategy
// with a genuine edge can still have a base win rate well under 50%, since take-profit
// vs. stop-loss/max-hold isn't a coin flip baseline), so a well-calibrated model's
// predicted probabilities can cluster entirely below 0.5 even for its best entries —
// a fixed 0.45-0.65 grid silently rejected every single BTC entry in testing because the
// model never predicted above ~0.36. Keeping the top-N% by rank is base-rate-agnostic.
// 1.0 (keep everything) is included so "the filter doesn't help" is a valid outcome.
const CANDIDATE_KEEP_FRACTIONS = [1, 0.8, 0.6, 0.4, 0.2];

function quantile(sorted: number[], p: number): number {
  if (sorted.length === 0) return -Infinity;
  const idx = p * (sorted.length - 1);
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  return lo === hi ? sorted[lo] : sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
}

interface LabeledExample {
  features: number[];
  label: number;
}

function buildLabeledExamples(
  candles: Candle[],
  params: Record<string, number>
): LabeledExample[] {
  const lookback = Math.max(2, Math.round(params.lookback ?? 6));
  const maxHoldHours = Math.max(1, Math.round(params.maxHoldHours ?? 12));
  const rawSignals = generateRawSignals(candles, params);
  const labels = labelTripleBarrier(candles, rawSignals, {
    maxHoldHours,
    stopLossPct: STOP_LOSS_PCT,
    takeProfitPct: TAKE_PROFIT_PCT,
  });

  const examples: LabeledExample[] = [];
  for (const { entryIndex, label } of labels) {
    const features = computeFeatures(candles, entryIndex, lookback);
    if (features !== null) examples.push({ features, label });
  }
  return examples;
}

// Applies the trained filter to a split's own raw signals (suppressing a buy the model
// scores below threshold), then runs the normal trailing-risk-exit + backtest pipeline —
// the same pipeline the strategy uses unfiltered, so the only difference measured is
// which entries were taken.
function backtestWithFilter(
  asset: AssetDefinition,
  candles: Candle[],
  params: Record<string, number>,
  model: LogisticModel,
  scaler: Scaler,
  threshold: number,
  initialCapital: number,
  feePct: number,
  slippageBps: number
): BacktestResult {
  const lookback = Math.max(2, Math.round(params.lookback ?? 6));
  const maxHoldHours = Math.max(1, Math.round(params.maxHoldHours ?? 12));
  const rawSignals = generateRawSignals(candles, params);

  const filtered = rawSignals.map((signal, i) => {
    if (signal.action !== "buy") return signal;
    const features = computeFeatures(candles, i, lookback);
    if (features === null) return { ...signal, action: "hold" as const };
    const prob = predictProb(model, applyScaler(scaler, features));
    return prob >= threshold ? signal : { ...signal, action: "hold" as const };
  });

  const signals = applyTrailingRiskExits(candles, filtered, {
    maxHoldHours,
    stopLossPct: STOP_LOSS_PCT,
    takeProfitPct: TAKE_PROFIT_PCT,
  });

  return runBacktest({
    asset,
    strategyId: momentumBreakoutStrategy.id,
    strategyName: momentumBreakoutStrategy.name,
    params,
    candles,
    signals,
    initialCapital,
    feePct,
    slippageBps,
  });
}

export interface MetaLabelResult {
  status: "ok" | "insufficient-data";
  trainExampleCount: number;
  model?: LogisticModel;
  scaler?: Scaler;
  threshold?: number;
  validation?: BacktestResult;
  testUnfiltered?: BacktestResult;
  testFiltered?: BacktestResult;
}

export function runMetaLabel(
  asset: AssetDefinition,
  split: CandleSplit,
  bestParams: Record<string, number>,
  initialCapital: number,
  feePct: number,
  slippageBps: number
): MetaLabelResult {
  const trainExamples = buildLabeledExamples(split.train, bestParams);
  const positiveCount = trainExamples.filter((e) => e.label === 1).length;
  const negativeCount = trainExamples.length - positiveCount;
  if (
    trainExamples.length < MIN_LABELED_ENTRIES ||
    positiveCount < MIN_CLASS_COUNT ||
    negativeCount < MIN_CLASS_COUNT
  ) {
    return { status: "insufficient-data", trainExampleCount: trainExamples.length };
  }

  const X = trainExamples.map((e) => e.features);
  const y = trainExamples.map((e) => e.label);
  const scaler = fitScaler(X);
  const scaledX = X.map((x) => applyScaler(scaler, x));
  const model = trainLogisticRegression(scaledX, y);

  // Thresholds are quantiles of the model's OWN predicted probabilities on its train
  // set — keeping the top `fraction` of entries by rank — rather than fixed absolute
  // cutoffs, so this works regardless of the triple-barrier win rate's base rate.
  const trainProbsSorted = [...scaledX.map((x) => predictProb(model, x))].sort((a, b) => a - b);
  const candidateThresholds = CANDIDATE_KEEP_FRACTIONS.map((fraction) =>
    fraction >= 1 ? -Infinity : quantile(trainProbsSorted, 1 - fraction)
  );

  // Pick the threshold on VALIDATION (data the model never trained on), mirroring how
  // lib/backtest/optimize.ts picks strategy params on validation rather than train — the
  // same discipline applied to this one extra knob.
  let bestThreshold = candidateThresholds[0];
  let bestValidation = backtestWithFilter(
    asset,
    split.validation,
    bestParams,
    model,
    scaler,
    bestThreshold,
    initialCapital,
    feePct,
    slippageBps
  );
  let bestScore = bestValidation.numTrades >= MIN_TRADES ? bestValidation.sharpeRatio : -1000;

  for (const threshold of candidateThresholds.slice(1)) {
    const result = backtestWithFilter(
      asset,
      split.validation,
      bestParams,
      model,
      scaler,
      threshold,
      initialCapital,
      feePct,
      slippageBps
    );
    const score = result.numTrades >= MIN_TRADES ? result.sharpeRatio : -1000;
    if (score > bestScore) {
      bestThreshold = threshold;
      bestValidation = result;
      bestScore = score;
    }
  }

  const testUnfiltered = runBacktest({
    asset,
    strategyId: momentumBreakoutStrategy.id,
    strategyName: momentumBreakoutStrategy.name,
    params: bestParams,
    candles: split.test,
    signals: applyTrailingRiskExits(split.test, generateRawSignals(split.test, bestParams), {
      maxHoldHours: Math.max(1, Math.round(bestParams.maxHoldHours ?? 12)),
      stopLossPct: STOP_LOSS_PCT,
      takeProfitPct: TAKE_PROFIT_PCT,
    }),
    initialCapital,
    feePct,
    slippageBps,
  });

  const testFiltered = backtestWithFilter(
    asset,
    split.test,
    bestParams,
    model,
    scaler,
    bestThreshold,
    initialCapital,
    feePct,
    slippageBps
  );

  return {
    status: "ok",
    trainExampleCount: trainExamples.length,
    model,
    scaler,
    threshold: bestThreshold,
    validation: bestValidation,
    testUnfiltered,
    testFiltered,
  };
}
