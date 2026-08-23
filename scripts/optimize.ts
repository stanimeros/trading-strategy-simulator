// Runs the full grid-search + walk-forward optimization for every asset x strategy
// combination and writes the result matrix to .data/optimize-result.json. Run explicitly
// with `npm run optimize` — never triggered by the app itself. Downloads/refreshes each
// asset's history first (via downloadFullHistory) so results are always current.
//
// Supports flags so a fast multi-core host can shard the run across processes instead of
// looping over all 20 assets serially in one process (scripts/remote/run-on-aida.sh: one
// process per asset, run in parallel, then merged by scripts/merge-optimize-results.ts):
//   --assets=id1,id2   only run these asset ids (default: all of them)
//   --out=path         write the matrix here instead of .data/optimize-result.json
//   --only-missing     skip any (asset, strategy) cell that already has a result in the
//                      existing output file — e.g. after adding 1-2 new strategies, this
//                      computes just the new cells instead of re-running the full matrix.
//                      An asset whose active strategies are all already cached skips the
//                      candle download/split entirely, not just the search.
import { ASSETS, getAsset } from "@/lib/data/assets";
import { downloadFullHistory } from "@/lib/data/market";
import { STRATEGIES, getStrategy } from "@/lib/strategies";
import { optimizeStrategy, OptimizeResult } from "@/lib/backtest/optimize";
import { splitCandles } from "@/lib/backtest/split";
import { readOptimizeCache, writeOptimizeCache, OptimizeMatrixEntry } from "@/lib/data/optimizeCache";

const INITIAL_CAPITAL = 1000;
const FEE_PCT = 0.1;
// Orphaned strategies (StrategyStatus, literature/README.md round 2) are skipped by
// default — they're kept in the codebase for comparison, not as live tuning candidates.
// Pass --all to re-check them anyway (e.g. after a change to the shared exit/cost model
// that might affect every strategy, not just the active ones).
const INCLUDE_ORPHANED = process.argv.includes("--all");
const ONLY_MISSING = process.argv.includes("--only-missing");

function argValue(flag: string): string | undefined {
  const arg = process.argv.find((a) => a.startsWith(`${flag}=`));
  return arg?.slice(flag.length + 1);
}

const ASSET_FILTER = argValue("--assets")?.split(",").map((s) => s.trim());
const OUT_PATH = argValue("--out");

async function main() {
  const matrix: OptimizeMatrixEntry[] = [];
  const assetIds = ASSET_FILTER ?? ASSETS.map((a) => a.id);
  const existingCache = ONLY_MISSING ? readOptimizeCache(OUT_PATH) : null;
  const strategiesToRun = STRATEGIES.filter((s) => INCLUDE_ORPHANED || s.status === "active");

  for (const assetId of assetIds) {
    const asset = getAsset(assetId);
    if (!asset) continue;

    const existingEntry = existingCache?.matrix.find((e) => e.assetId === assetId);
    const existingByStrategy = new Map<string, OptimizeResult>(
      (existingEntry?.results ?? []).map((r) => [r.strategyId, r])
    );

    if (ONLY_MISSING && strategiesToRun.every((s) => existingByStrategy.has(s.id))) {
      console.log(`${asset.symbol}: every active strategy already cached, skipping entirely.`);
      if (existingEntry) matrix.push(existingEntry);
      continue;
    }

    console.log(`${asset.symbol}: syncing history…`);
    const candles = await downloadFullHistory(assetId);
    console.log(`${asset.symbol}: ${candles.length.toLocaleString()} hourly candles ready.`);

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

    // Pushed now and mutated in place below, so every write to disk reflects exactly
    // what's finished so far — a mid-run crash loses at most the one result currently
    // being computed, not the whole run. Seeded from the existing cached results (if
    // --only-missing) so untouched strategies survive the run unchanged.
    const entry: OptimizeMatrixEntry = {
      assetId: asset.id,
      assetSymbol: asset.symbol,
      assetName: asset.name,
      splitRanges,
      results: [...existingByStrategy.values()],
    };
    matrix.push(entry);

    for (const strategyId of strategiesToRun.map((s) => s.id)) {
      const strategy = getStrategy(strategyId);
      if (!strategy) continue;

      if (ONLY_MISSING && existingByStrategy.has(strategyId)) {
        console.log(`${asset.symbol}: ${strategy.name} — already cached, skipping.`);
        continue;
      }

      console.log(`${asset.symbol}: optimizing ${strategy.name}…`);

      const result = optimizeStrategy(asset, strategy, candles, INITIAL_CAPITAL, FEE_PCT);
      if (result) {
        const idx = entry.results.findIndex((r) => r.strategyId === strategyId);
        if (idx >= 0) entry.results[idx] = result;
        else entry.results.push(result);
        writeOptimizeCache(matrix, Date.now(), OUT_PATH);
        console.log(
          `${asset.symbol}: ${strategy.name} — test Sharpe ${result.test.sharpeRatio.toFixed(2)} ` +
            `(DSR ${result.deflatedSharpe.toFixed(2)}, PBO ${result.pbo === null ? "n/a" : result.pbo.toFixed(2)})`
        );
      } else {
        console.log(
          `${asset.symbol}: ${strategy.name} skipped — not enough data for a split, or every ` +
            `finalist candidate had too few trades on validation (MIN_TRADES floor).`
        );
      }
    }
  }

  console.log("Done.");
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
