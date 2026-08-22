import { NextRequest, NextResponse } from "next/server";
import { getAsset } from "@/lib/data/assets";
import { getHistoricalCandles } from "@/lib/data/market";
import { getStrategy } from "@/lib/strategies";
import { runBacktest } from "@/lib/backtest/engine";

export async function POST(req: NextRequest) {
  const body = await req.json();
  const { assetId, strategyId, params, days, initialCapital, feePct, granularity } = body ?? {};

  const asset = getAsset(assetId);
  if (!asset) {
    return NextResponse.json({ error: `Unknown asset: ${assetId}` }, { status: 400 });
  }
  const strategy = getStrategy(strategyId);
  if (!strategy) {
    return NextResponse.json({ error: `Unknown strategy: ${strategyId}` }, { status: 400 });
  }

  const resolvedGranularity: "daily" | "hourly" = granularity === "hourly" ? "hourly" : "daily";
  // Binance klines are paginated 1000 at a time; cap hourly at 90 days (2160 candles,
  // ~3 requests) so a backtest doesn't balloon into dozens of chained API calls.
  const requestedDays = Number(days) || 30;
  const resolvedDays =
    resolvedGranularity === "hourly" ? Math.min(90, Math.max(2, requestedDays)) : requestedDays;

  const resolvedParams: Record<string, number> = {};
  for (const schema of strategy.paramSchema) {
    resolvedParams[schema.key] = params?.[schema.key] ?? schema.default;
  }

  try {
    const candles = await getHistoricalCandles(assetId, resolvedDays, resolvedGranularity);
    if (candles.length < 3) {
      return NextResponse.json(
        { error: "Not enough historical data returned to run a backtest" },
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
      granularity: resolvedGranularity,
    });

    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Backtest failed" },
      { status: 502 }
    );
  }
}
