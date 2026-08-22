import { NextRequest, NextResponse } from "next/server";
import { getAsset } from "@/lib/data/assets";
import { getHistoricalCandles } from "@/lib/data/market";
import { getStrategy } from "@/lib/strategies";
import { runBacktest } from "@/lib/backtest/engine";
import { summarize } from "@/lib/backtest/stats";
import { MonteCarloRun } from "@/lib/types";
import { DAY_MS, HOUR_MS, MAX_RANGE_MS, fullHistoryWindow } from "@/lib/time";

const MAX_RUNS = 50;

export async function POST(req: NextRequest) {
  const body = await req.json();
  const { assetId, strategyId, params, durationMs, runs, initialCapital, feePct } = body ?? {};

  const asset = getAsset(assetId);
  if (!asset) {
    return NextResponse.json({ error: `Unknown asset: ${assetId}` }, { status: 400 });
  }
  const strategy = getStrategy(strategyId);
  if (!strategy) {
    return NextResponse.json({ error: `Unknown strategy: ${strategyId}` }, { status: 400 });
  }

  const resolvedDuration = Math.min(MAX_RANGE_MS, Math.max(HOUR_MS, Number(durationMs) || DAY_MS));
  const resolvedRuns = Math.min(MAX_RUNS, Math.max(1, Math.round(Number(runs) || 20)));
  const durationCandles = Math.max(2, Math.round(resolvedDuration / HOUR_MS));

  const resolvedParams: Record<string, number> = {};
  for (const schema of strategy.paramSchema) {
    resolvedParams[schema.key] = params?.[schema.key] ?? schema.default;
  }

  try {
    // Fetch the trailing 90 days once (cached), then slice every random window out of
    // this single in-memory array — no per-run Binance calls.
    const { start, end } = fullHistoryWindow();
    const fullCandles = await getHistoricalCandles(assetId, start, end);
    if (fullCandles.length <= durationCandles) {
      return NextResponse.json(
        { error: "Not enough historical data for that window duration" },
        { status: 502 }
      );
    }

    const maxStartIdx = fullCandles.length - durationCandles;
    const runResults: MonteCarloRun[] = Array.from({ length: resolvedRuns }, () => {
      const startIdx = Math.floor(Math.random() * (maxStartIdx + 1));
      const windowCandles = fullCandles.slice(startIdx, startIdx + durationCandles);

      const signals = strategy.generateSignals(windowCandles, resolvedParams);
      const result = runBacktest({
        asset,
        strategyId: strategy.id,
        strategyName: strategy.name,
        params: resolvedParams,
        candles: windowCandles,
        signals,
        initialCapital: Number(initialCapital) || 1000,
        feePct: Number(feePct) || 0,
      });

      return {
        startTime: windowCandles[0].timestamp,
        endTime: windowCandles[windowCandles.length - 1].timestamp,
        totalReturnPct: result.totalReturnPct,
        maxDrawdownPct: result.maxDrawdownPct,
        sharpeRatio: result.sharpeRatio,
        winRate: result.winRate,
        numTrades: result.numTrades,
        finalBalance: result.finalBalance,
        trades: result.trades,
        transactions: result.transactions,
        equityCurve: result.equityCurve,
      };
    });

    return NextResponse.json({
      asset,
      strategyId: strategy.id,
      strategyName: strategy.name,
      params: resolvedParams,
      runs: runResults,
      summary: {
        totalReturnPct: summarize(runResults.map((r) => r.totalReturnPct)),
        maxDrawdownPct: summarize(runResults.map((r) => r.maxDrawdownPct)),
        sharpeRatio: summarize(runResults.map((r) => r.sharpeRatio)),
        winRate: summarize(runResults.map((r) => r.winRate)),
        finalBalance: summarize(runResults.map((r) => r.finalBalance)),
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Batch backtest failed" },
      { status: 502 }
    );
  }
}
