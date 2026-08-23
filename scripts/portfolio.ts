// CLI wrapper around lib/backtest/portfolio.ts's shared computation — see that file for
// the actual logic (also used by app/api/portfolio/route.ts, the app's Step 4 page).
// Run with `npm run portfolio` after `npm run optimize` has produced a fresh
// .data/optimize-result.json.
import { readOptimizeCache } from "@/lib/data/optimizeCache";
import { computePortfolio } from "@/lib/backtest/portfolio";

async function main() {
  const cache = readOptimizeCache();
  if (!cache) {
    console.error("No .data/optimize-result.json found — run `npm run optimize` first.");
    process.exit(1);
  }

  const portfolio = await computePortfolio(cache);
  if (!portfolio) {
    console.log(
      "No (strategy, asset) pairs currently clear DSR >= 0.95 AND PBO <= 0.5 — nothing to " +
        "allocate to. This is the honest state of the evidence (see GOAL.md), not an error."
    );
    return;
  }

  console.log(`Qualifying pairs (${portfolio.qualifying.length}):`);
  for (const q of portfolio.qualifying) {
    console.log(
      `  ${q.assetSymbol} / ${q.strategyName} — Sharpe ${q.sharpeRatio.toFixed(2)}, ` +
        `DSR ${q.deflatedSharpe.toFixed(2)}, PBO ${q.pbo.toFixed(2)}`
    );
  }

  const windowLabel = `${new Date(portfolio.windowStart).toISOString().slice(0, 10)} → ${new Date(portfolio.windowEnd).toISOString().slice(0, 10)}`;
  for (const c of portfolio.components) {
    console.log(
      `\n${c.pair.assetSymbol} / ${c.pair.strategyName} over the shared window (${windowLabel}): ` +
        `${c.totalReturnPct.toFixed(2)}% return, Sharpe ${c.sharpeRatio.toFixed(2)}, ${c.numTrades} trades`
    );
  }

  console.log(
    `\nCombined portfolio (equal-weight, $${portfolio.perPairCapital.toFixed(0)} per pair): ` +
      `${portfolio.totalReturnPct.toFixed(2)}% return, Sharpe ${portfolio.sharpeRatio.toFixed(2)}, ` +
      `max drawdown ${portfolio.maxDrawdownPct.toFixed(2)}%`
  );
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
