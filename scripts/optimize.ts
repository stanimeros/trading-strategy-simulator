// Runs the full grid-search + walk-forward optimization for every asset x strategy
// combination and writes the result matrix to .data/optimize-result.json. Run explicitly
// with `npm run optimize` — never triggered by the app itself. Downloads/refreshes each
// asset's history first (via downloadFullHistory) so results are always current.
//
// Supports two flags so a fast multi-core host can shard the run across processes
// instead of looping over all 20 assets serially in one process (scripts/remote/
// run-on-aida.sh: one process per asset, run in parallel, then merged by
// scripts/merge-optimize-results.ts):
//   --assets=id1,id2   only run these asset ids (default: all of them)
//   --out=path         write the matrix here instead of .data/optimize-result.json
import { ASSETS, getAsset } from "@/lib/data/assets";
import { downloadFullHistory } from "@/lib/data/market";
import { STRATEGIES, getStrategy } from "@/lib/strategies";
import { optimizeStrategy } from "@/lib/backtest/optimize";
import { splitCandles } from "@/lib/backtest/split";
import { writeOptimizeCache, OptimizeMatrixEntry } from "@/lib/data/optimizeCache";

const INITIAL_CAPITAL = 1000;
const FEE_PCT = 0.1;
// Orphaned strategies (StrategyStatus, literature/README.md round 2) are skipped by
// default — they're kept in the codebase for comparison, not as live tuning candidates.
// Pass --all to re-check them anyway (e.g. after a change to the shared exit/cost model
// that might affect every strategy, not just the active ones).
const INCLUDE_ORPHANED = process.argv.includes("--all");

function argValue(flag: string): string | undefined {
  const arg = process.argv.find((a) => a.startsWith(`${flag}=`));
  return arg?.slice(flag.length + 1);
}

const ASSET_FILTER = argValue("--assets")?.split(",").map((s) => s.trim());
const OUT_PATH = argValue("--out");

async function main() {
  const matrix: OptimizeMatrixEntry[] = [];
  const assetIds = ASSET_FILTER ?? ASSETS.map((a) => a.id);

  for (const assetId of assetIds) {
    const asset = getAsset(assetId);
    if (!asset) continue;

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
    // being computed, not the whole run.
    const entry: OptimizeMatrixEntry = {
      assetId: asset.id,
      assetSymbol: asset.symbol,
      assetName: asset.name,
      splitRanges,
      results: [],
    };
    matrix.push(entry);

    const strategiesToRun = STRATEGIES.filter((s) => INCLUDE_ORPHANED || s.status === "active");

    for (const strategyId of strategiesToRun.map((s) => s.id)) {
      const strategy = getStrategy(strategyId);
      if (!strategy) continue;
      console.log(`${asset.symbol}: optimizing ${strategy.name}…`);

      const result = optimizeStrategy(asset, strategy, candles, INITIAL_CAPITAL, FEE_PCT);
      if (result) {
        entry.results.push(result);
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
