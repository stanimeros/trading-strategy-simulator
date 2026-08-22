// Trains a meta-labeling classifier (lib/metaLabel/) on top of Momentum Breakout's
// already-optimized params (from .data/optimize-result.json, produced by `npm run
// optimize`) for every asset, and reports test-split Sharpe with vs. without the filter.
// Run explicitly with `npm run metaLabel` — never triggered by the app itself.
import fs from "fs";
import path from "path";
import { ASSETS, getAsset } from "@/lib/data/assets";
import { downloadFullHistory } from "@/lib/data/market";
import { splitCandles } from "@/lib/backtest/split";
import { SLIPPAGE_BPS_BY_TIER } from "@/lib/backtest/slippageDefaults";
import { readOptimizeCache } from "@/lib/data/optimizeCache";
import { runMetaLabel } from "@/lib/metaLabel/metaLabel";

const INITIAL_CAPITAL = 1000;
const FEE_PCT = 0.1;
const STRATEGY_ID = "momentum-breakout";

interface MetaLabelSummary {
  assetId: string;
  assetSymbol: string;
  status: "ok" | "insufficient-data" | "no-baseline";
  trainExampleCount: number;
  threshold: number | null;
  unfiltered: { sharpeRatio: number; numTrades: number; winRate: number } | null;
  filtered: { sharpeRatio: number; numTrades: number; winRate: number } | null;
}

function summarize(result: {
  sharpeRatio: number;
  numTrades: number;
  winRate: number;
}): MetaLabelSummary["unfiltered"] {
  return { sharpeRatio: result.sharpeRatio, numTrades: result.numTrades, winRate: result.winRate };
}

async function main() {
  const optimizeCache = readOptimizeCache();
  if (!optimizeCache) {
    console.error("No .data/optimize-result.json found — run `npm run optimize` first.");
    process.exit(1);
  }

  const summaries: MetaLabelSummary[] = [];

  for (const assetId of ASSETS.map((a) => a.id)) {
    const asset = getAsset(assetId);
    if (!asset) continue;

    const entry = optimizeCache.matrix.find((e) => e.assetId === assetId);
    const baseline = entry?.results.find((r) => r.strategyId === STRATEGY_ID);
    if (!baseline) {
      console.log(`${asset.symbol}: no Momentum Breakout baseline in optimize-result.json — skipped.`);
      summaries.push({
        assetId,
        assetSymbol: asset.symbol,
        status: "no-baseline",
        trainExampleCount: 0,
        threshold: null,
        unfiltered: null,
        filtered: null,
      });
      continue;
    }

    console.log(`${asset.symbol}: syncing history…`);
    const candles = await downloadFullHistory(assetId);
    const split = splitCandles(candles);

    const result = runMetaLabel(
      asset,
      split,
      baseline.bestParams,
      INITIAL_CAPITAL,
      FEE_PCT,
      SLIPPAGE_BPS_BY_TIER[asset.liquidityTier]
    );

    if (result.status === "insufficient-data") {
      console.log(
        `${asset.symbol}: insufficient labeled entries (${result.trainExampleCount} < 30) — skipped.`
      );
      summaries.push({
        assetId,
        assetSymbol: asset.symbol,
        status: "insufficient-data",
        trainExampleCount: result.trainExampleCount,
        threshold: null,
        unfiltered: null,
        filtered: null,
      });
      continue;
    }

    const unfiltered = summarize(result.testUnfiltered!);
    const filtered = summarize(result.testFiltered!);
    console.log(
      `${asset.symbol}: threshold=${result.threshold} unfiltered sharpe=${unfiltered!.sharpeRatio.toFixed(2)} ` +
        `(${unfiltered!.numTrades} trades) → filtered sharpe=${filtered!.sharpeRatio.toFixed(2)} ` +
        `(${filtered!.numTrades} trades)`
    );

    summaries.push({
      assetId,
      assetSymbol: asset.symbol,
      status: "ok",
      trainExampleCount: result.trainExampleCount,
      threshold: result.threshold!,
      unfiltered,
      filtered,
    });
  }

  const cacheDir = path.join(process.cwd(), ".data");
  fs.mkdirSync(cacheDir, { recursive: true });
  fs.writeFileSync(
    path.join(cacheDir, "metalabel-result.json"),
    JSON.stringify({ strategyId: STRATEGY_ID, summaries, savedAt: Date.now() })
  );

  console.log("Done.");
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
