import { NextRequest } from "next/server";
import { ASSETS, getAsset } from "@/lib/data/assets";
import { getHistoricalCandles, peekFullHistoryCache } from "@/lib/data/market";
import { STRATEGIES, getStrategy } from "@/lib/strategies";
import { optimizeStrategy, OptimizeResult } from "@/lib/backtest/optimize";
import { splitCandles } from "@/lib/backtest/split";
import { fullHistoryWindow } from "@/lib/time";

// Route handlers can otherwise get statically optimized/cached; this response is a live
// stream and must never be.
export const dynamic = "force-dynamic";

// Grid search + VNS refinement is CPU-bound with no `await` in between, so without an
// explicit yield here Node never gets a turn to actually flush queued chunks to the
// socket — logs would arrive in one end-of-request burst instead of live. This hands
// control back to the event loop after every send() so each line goes out immediately.
function yieldToEventLoop(): Promise<void> {
  return new Promise((resolve) => setImmediate(resolve));
}

// Streams newline-delimited JSON progress events while it works, rather than one big
// blocking response — a fresh coin's history download (~20-30s) would otherwise look
// identical to a hang. Downloading missing history happens automatically here (via
// getHistoricalCandles's fallback to Binance); this just narrates it.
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
  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      const send = async (event: Record<string, unknown>) => {
        controller.enqueue(encoder.encode(JSON.stringify(event) + "\n"));
        await yieldToEventLoop();
      };

      try {
        const matrix: {
          assetId: string;
          assetSymbol: string;
          assetName: string;
          splitRanges: unknown;
          results: OptimizeResult[];
        }[] = [];

        for (const assetId of resolvedAssetIds) {
          const asset = getAsset(assetId);
          if (!asset) continue;

          if (peekFullHistoryCache(assetId)) {
            await send({ type: "log", message: `${asset.symbol}: history already cached.` });
          } else {
            await send({
              type: "log",
              message: `${asset.symbol}: no cached history, downloading since 2020 from Binance…`,
            });
          }

          const candles = await getHistoricalCandles(assetId, start, end);
          await send({
            type: "log",
            message: `${asset.symbol}: ${candles.length.toLocaleString()} hourly candles ready.`,
          });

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
            await send({
              type: "log",
              message: `${asset.symbol}: optimizing ${strategy.name} (primary split + walk-forward folds)…`,
            });

            const result = optimizeStrategy(asset, strategy, candles, resolvedCapital, resolvedFee);
            if (result) {
              results.push(result);
              await send({
                type: "log",
                message: `${asset.symbol}: ${strategy.name} → ${result.folds.length} folds, mean test return ${result.fullStats.mean.toFixed(1)}% (median ${result.fullStats.median.toFixed(1)}%)`,
              });
            } else {
              await send({
                type: "log",
                message: `${asset.symbol}: ${strategy.name} skipped — not enough data for a train/validation/test split.`,
              });
            }
          }

          matrix.push({
            assetId: asset.id,
            assetSymbol: asset.symbol,
            assetName: asset.name,
            splitRanges,
            results,
          });
        }

        await send({ type: "done", matrix });
      } catch (err) {
        await send({
          type: "error",
          message: err instanceof Error ? err.message : "Optimization failed",
        });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
