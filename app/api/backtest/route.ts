import { NextRequest, NextResponse } from "next/server";
import { getAsset } from "@/lib/data/assets";
import { getHistoricalCandles } from "@/lib/data/market";
import { getStrategy } from "@/lib/strategies";
import { runBacktest } from "@/lib/backtest/engine";

const HOUR_MS = 60 * 60 * 1000;
const MAX_RANGE_MS = 90 * 24 * HOUR_MS; // ~2160 hourly candles, a few paginated Binance calls

export async function POST(req: NextRequest) {
  const body = await req.json();
  const { assetId, strategyId, params, startTime, endTime, initialCapital, feePct } = body ?? {};

  const asset = getAsset(assetId);
  if (!asset) {
    return NextResponse.json({ error: `Unknown asset: ${assetId}` }, { status: 400 });
  }
  const strategy = getStrategy(strategyId);
  if (!strategy) {
    return NextResponse.json({ error: `Unknown strategy: ${strategyId}` }, { status: 400 });
  }

  const now = Date.now();
  const resolvedEnd = Math.min(Number(endTime) || now, now);
  const requestedStart = Number(startTime) || resolvedEnd - 30 * 24 * HOUR_MS;
  if (requestedStart >= resolvedEnd) {
    return NextResponse.json({ error: "startTime must be before endTime" }, { status: 400 });
  }
  const resolvedStart = Math.max(requestedStart, resolvedEnd - MAX_RANGE_MS);

  const resolvedParams: Record<string, number> = {};
  for (const schema of strategy.paramSchema) {
    resolvedParams[schema.key] = params?.[schema.key] ?? schema.default;
  }

  try {
    const candles = await getHistoricalCandles(assetId, resolvedStart, resolvedEnd);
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
    });

    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Backtest failed" },
      { status: 502 }
    );
  }
}
