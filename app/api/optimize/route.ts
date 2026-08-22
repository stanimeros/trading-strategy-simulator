import { NextRequest, NextResponse } from "next/server";
import { ASSETS, getAsset } from "@/lib/data/assets";
import { getHistoricalCandles } from "@/lib/data/market";
import { STRATEGIES, getStrategy } from "@/lib/strategies";
import { optimizeStrategy, OptimizeResult } from "@/lib/backtest/optimize";
import { splitCandles } from "@/lib/backtest/split";
import { fullHistoryWindow } from "@/lib/time";

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const { assetIds, strategyIds, initialCapital, feePct } = body ?? {};

  const resolvedAssetIds: string[] =
    Array.isArray(assetIds) && assetIds.length > 0 ? assetIds : ASSETS.map((a) => a.id);
  const resolvedStrategyIds: string[] =
    Array.isArray(strategyIds) && strategyIds.length > 0
      ? strategyIds
      : STRATEGIES.map((s) => s.id);
  const resolvedCapital = Number(initialCapital) || 1000;
  const resolvedFee = Number(feePct) || 0.1;

  const { start, end } = fullHistoryWindow();

  try {
    const matrix = await Promise.all(
      resolvedAssetIds.map(async (assetId) => {
        const asset = getAsset(assetId);
        if (!asset) return null;

        const candles = await getHistoricalCandles(assetId, start, end);
        const split = splitCandles(candles);
        const splitRanges =
          split.train.length > 0 && split.validation.length > 0 && split.test.length > 0
            ? {
                train: {
                  startTime: split.train[0].timestamp,
                  endTime: split.train[split.train.length - 1].timestamp,
                },
                validation: {
                  startTime: split.validation[0].timestamp,
                  endTime: split.validation[split.validation.length - 1].timestamp,
                },
                test: {
                  startTime: split.test[0].timestamp,
                  endTime: split.test[split.test.length - 1].timestamp,
                },
              }
            : null;

        const results: OptimizeResult[] = [];
        for (const strategyId of resolvedStrategyIds) {
          const strategy = getStrategy(strategyId);
          if (!strategy) continue;
          const result = optimizeStrategy(asset, strategy, split, resolvedCapital, resolvedFee);
          if (result) results.push(result);
        }

        return {
          assetId: asset.id,
          assetSymbol: asset.symbol,
          assetName: asset.name,
          splitRanges,
          results,
        };
      })
    );

    return NextResponse.json({
      matrix: matrix.filter((m): m is NonNullable<typeof m> => m !== null),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Optimization failed" },
      { status: 502 }
    );
  }
}
