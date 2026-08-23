// Combines every (strategy, asset) pair that clears the "confirmed" significance tier —
// into a single equal-weighted portfolio equity curve, instead of treating all active
// strategies as equally trustworthy (literature/gaps.md already argued against an
// ensemble/regime-router over mostly-losing components; this only ever includes pairs
// that individually earned their place). "Probable"-tier pairs (see
// lib/backtest/significance.ts, literature/dsr-pbo-threshold-calibration.md) are
// surfaced separately as a watchlist, not funded — real capital only goes to the
// stronger bar. Grows automatically as more pairs qualify on future `npm run optimize`
// runs. Shared by scripts/portfolio.ts (CLI) and app/api/portfolio/route.ts (the app's
// Step 4 page) so both read the exact same result.
import { AssetDefinition, StrategyDefinition } from "@/lib/types";
import { getAsset } from "@/lib/data/assets";
import { downloadFullHistory } from "@/lib/data/market";
import { getStrategy } from "@/lib/strategies";
import { runBacktest } from "@/lib/backtest/engine";
import { SLIPPAGE_BPS_BY_TIER } from "@/lib/backtest/slippageDefaults";
import { OptimizeCache } from "@/lib/data/optimizeCache";
import { classifySignificance, RELAXED_MAX_PBO, RELAXED_MIN_DSR } from "@/lib/backtest/significance";
import { HOUR_MS } from "@/lib/time";

const TOTAL_CAPITAL = 1000;
const FEE_PCT = 0.1;

interface SplitRange {
  startTime: number;
  endTime: number;
}
interface SplitRanges {
  train: SplitRange;
  validation: SplitRange;
  test: SplitRange;
}

export interface QualifyingPair {
  assetId: string;
  assetSymbol: string;
  strategyId: string;
  strategyName: string;
  bestParams: Record<string, number>;
  testRange: SplitRange;
  sharpeRatio: number;
  deflatedSharpe: number;
  pbo: number;
}

export interface PortfolioComponentResult {
  pair: QualifyingPair;
  totalReturnPct: number;
  sharpeRatio: number;
  numTrades: number;
}

export interface PortfolioResult {
  qualifying: QualifyingPair[];
  watchlist: QualifyingPair[]; // "probable" tier — surfaced, not funded
  windowStart: number;
  windowEnd: number;
  components: PortfolioComponentResult[];
  equityCurve: { date: string; equity: number }[];
  totalReturnPct: number;
  sharpeRatio: number;
  maxDrawdownPct: number;
  perPairCapital: number;
}

function collectPairs(
  cache: OptimizeCache,
  passes: (deflatedSharpe: number, pbo: number | null) => boolean
): QualifyingPair[] {
  const pairs: QualifyingPair[] = [];
  for (const entry of cache.matrix) {
    const splitRanges = entry.splitRanges as SplitRanges | null;
    if (!splitRanges) continue;
    for (const r of entry.results) {
      if (passes(r.deflatedSharpe, r.pbo)) {
        pairs.push({
          assetId: entry.assetId,
          assetSymbol: entry.assetSymbol,
          strategyId: r.strategyId,
          strategyName: r.strategyName,
          bestParams: r.bestParams,
          testRange: splitRanges.test,
          sharpeRatio: r.test.sharpeRatio,
          deflatedSharpe: r.deflatedSharpe,
          pbo: r.pbo as number,
        });
      }
    }
  }
  return pairs;
}

export function findQualifyingPairs(cache: OptimizeCache): QualifyingPair[] {
  return collectPairs(cache, (dsr, pbo) => classifySignificance(dsr, pbo) === "confirmed");
}

export function findWatchlistPairs(cache: OptimizeCache): QualifyingPair[] {
  return collectPairs(cache, (dsr, pbo) => classifySignificance(dsr, pbo) === "probable");
}

function findRelaxedPairs(cache: OptimizeCache): QualifyingPair[] {
  return collectPairs(
    cache,
    (dsr, pbo) => pbo !== null && dsr > RELAXED_MIN_DSR && pbo < RELAXED_MAX_PBO
  );
}

// Returns null when there's nothing to allocate to (no qualifying pairs at the chosen
// threshold) or the qualifying pairs' test windows don't overlap (possible once pairs
// come from assets with very different history lengths) — both are honest, expected
// states, not errors. Callers that also want the watchlist when this returns null should
// call findWatchlistPairs(cache) separately (app/api/portfolio/route.ts does this).
export async function computePortfolio(
  cache: OptimizeCache,
  opts: { strict?: boolean } = {}
): Promise<PortfolioResult | null> {
  const strict = opts.strict ?? true;
  const qualifying = strict ? findQualifyingPairs(cache) : findRelaxedPairs(cache);
  const watchlist = findWatchlistPairs(cache);
  if (qualifying.length === 0) return null;

  // All components share the overlapping window across their (possibly different, since
  // each asset's split is proportional to its own history) test ranges — combining bars
  // outside that overlap would mean summing an equity curve against nothing on the other
  // side for whichever component doesn't have data there.
  const windowStart = Math.max(...qualifying.map((q) => q.testRange.startTime));
  const windowEnd = Math.min(...qualifying.map((q) => q.testRange.endTime));
  if (windowStart >= windowEnd) return null;

  const perPairCapital = TOTAL_CAPITAL / qualifying.length;
  const componentCurves: { date: string; equity: number }[][] = [];
  const components: PortfolioComponentResult[] = [];

  for (const q of qualifying) {
    const asset = getAsset(q.assetId) as AssetDefinition | undefined;
    const strategy = getStrategy(q.strategyId) as StrategyDefinition | undefined;
    if (!asset || !strategy) continue;

    const allCandles = await downloadFullHistory(q.assetId);
    const windowCandles = allCandles.filter(
      (c) => c.timestamp >= windowStart && c.timestamp <= windowEnd
    );
    if (windowCandles.length < 10) continue;

    const signals = strategy.generateSignals(windowCandles, q.bestParams);
    const result = runBacktest({
      asset,
      strategyId: strategy.id,
      strategyName: strategy.name,
      params: q.bestParams,
      candles: windowCandles,
      signals,
      initialCapital: perPairCapital,
      feePct: FEE_PCT,
      slippageBps: SLIPPAGE_BPS_BY_TIER[asset.liquidityTier],
    });
    componentCurves.push(result.equityCurve);
    components.push({
      pair: q,
      totalReturnPct: result.totalReturnPct,
      sharpeRatio: result.sharpeRatio,
      numTrades: result.numTrades,
    });
  }

  if (componentCurves.length === 0) return null;

  // Bars are hourly and every asset shares the same HOUR_MS grid (lib/data/binance.ts),
  // so aligning by absolute hour index (not by array position) is safe even if two
  // assets' histories have different gaps within the window.
  const equityByHour = new Map<number, number>();
  for (const curve of componentCurves) {
    for (const point of curve) {
      const hour = Math.floor(new Date(point.date.replace(" ", "T") + ":00Z").getTime() / HOUR_MS);
      equityByHour.set(hour, (equityByHour.get(hour) ?? 0) + point.equity);
    }
  }
  const hours = [...equityByHour.keys()].sort((a, b) => a - b);
  const equityCurve = hours.map((h) => ({
    date: new Date(h * HOUR_MS).toISOString().slice(0, 16).replace("T", " "),
    equity: equityByHour.get(h) as number,
  }));
  const values = equityCurve.map((p) => p.equity);

  const startEquity = values[0];
  const endEquity = values[values.length - 1];
  const totalReturnPct = ((endEquity - startEquity) / startEquity) * 100;

  let peak = -Infinity;
  let maxDrawdownPct = 0;
  for (const equity of values) {
    peak = Math.max(peak, equity);
    if (peak > 0) maxDrawdownPct = Math.min(maxDrawdownPct, ((equity - peak) / peak) * 100);
  }

  const periodReturns: number[] = [];
  for (let i = 1; i < values.length; i++) {
    const prev = values[i - 1];
    if (prev > 0) periodReturns.push((values[i] - prev) / prev);
  }
  const meanReturn = periodReturns.reduce((a, b) => a + b, 0) / (periodReturns.length || 1);
  const variance =
    periodReturns.reduce((a, b) => a + (b - meanReturn) ** 2, 0) / (periodReturns.length || 1);
  const stdDev = Math.sqrt(variance);
  const sharpeRatio = stdDev > 0 ? (meanReturn / stdDev) * Math.sqrt(365 * 24) : 0;

  return {
    qualifying,
    watchlist,
    windowStart,
    windowEnd,
    components,
    equityCurve,
    totalReturnPct,
    sharpeRatio,
    maxDrawdownPct,
    perPairCapital,
  };
}
