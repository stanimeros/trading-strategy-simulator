import { NextRequest, NextResponse } from "next/server";
import { getAsset } from "@/lib/data/assets";
import { getHistoricalCandles } from "@/lib/data/market";
import { getStrategy } from "@/lib/strategies";
import { runBacktest } from "@/lib/backtest/engine";
import { fullHistoryWindow } from "@/lib/time";

// Runs a strategy over the full cached 90-day hourly history for one asset. Signals are
// generated candle-by-candle using only data up to that point (see lib/strategies/*), so
// this shows how the strategy would have actually called each buy/sell in real time.
export async function POST(req: NextRequest) {
  const body = await req.json();
  const { assetId, strategyId, params, initialCapital, feePct } = body ?? {};

  const asset = getAsset(assetId);
  if (!asset) {
    return NextResponse.json({ error: `Unknown asset: ${assetId}` }, { status: 400 });
  }
  const strategy = getStrategy(strategyId);
  if (!strategy) {
    return NextResponse.json({ error: `Unknown strategy: ${strategyId}` }, { status: 400 });
  }

  const resolvedParams: Record<string, number> = {};
  for (const schema of strategy.paramSchema) {
    resolvedParams[schema.key] = params?.[schema.key] ?? schema.default;
  }

  try {
    const { start, end } = fullHistoryWindow();
    const candles = await getHistoricalCandles(assetId, start, end);
    if (candles.length < 3) {
      return NextResponse.json(
        { error: "Not enough historical data to run a backtest" },
        { status: 502 }
      );
    }

    const signals = strategy.generateSignals(candles, resolvedParams);
    const result = runBacktest({
      asset,
      strategyId: strategy.id,
      strategyName: strategy.name,
      params: resolvedParams,
      candles,
      signals,
      initialCapital: Number(initialCapital) || 1000,
      feePct: Number(feePct) || 0,
    });

    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Backtest failed" },
      { status: 502 }
    );
  }
}
