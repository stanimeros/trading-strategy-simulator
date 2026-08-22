import { NextRequest, NextResponse } from "next/server";
import { getAsset } from "@/lib/data/assets";
import { getHistoricalCandles } from "@/lib/data/market";
import { getStrategy } from "@/lib/strategies";
import { runBacktest } from "@/lib/backtest/engine";
import { SLIPPAGE_BPS_BY_TIER } from "@/lib/backtest/slippageDefaults";
import { fullHistoryWindow } from "@/lib/time";

// Runs a strategy over an asset's history. With no startTime/endTime, that's the full
// history since 2020. With an explicit range (e.g. the optimizer's held-out test period),
// candles are filtered to that range BEFORE signals are generated — matching exactly how
// lib/backtest/optimize.ts scores its train/validation/test splits — so the numbers here
// reproduce the optimizer's result rather than approximating it.
export async function POST(req: NextRequest) {
  const body = await req.json();
  const { assetId, strategyId, params, initialCapital, feePct, startTime, endTime } = body ?? {};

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
    let candles = getHistoricalCandles(assetId, start, end);
    if (startTime != null && endTime != null) {
      candles = candles.filter(
        (c) => c.timestamp >= Number(startTime) && c.timestamp <= Number(endTime)
      );
    }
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
      slippageBps: SLIPPAGE_BPS_BY_TIER[asset.liquidityTier],
    });

    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Backtest failed" },
      { status: 502 }
    );
  }
}
