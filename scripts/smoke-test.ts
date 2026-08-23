// Fast sanity check for every strategy before committing to the full 20-asset optimizer
// matrix (locally or on a remote host): runs each active strategy's default params
// through a real backtest against a couple of assets — one with full history (gold) and
// one with the shortest history in the universe (pepe, ~29k candles) to catch edge cases
// around short windows — and reports whether it produced signals/trades without throwing,
// rather than running the full grid+VNS search. Doesn't touch .data/optimize-result.json.
import { getAsset } from "@/lib/data/assets";
import { downloadFullHistory } from "@/lib/data/market";
import { STRATEGIES } from "@/lib/strategies";
import { runBacktest } from "@/lib/backtest/engine";
import { SLIPPAGE_BPS_BY_TIER } from "@/lib/backtest/slippageDefaults";

const SMOKE_ASSET_IDS = ["gold", "pepe"];
const INITIAL_CAPITAL = 1000;
const FEE_PCT = 0.1;

async function main() {
  let failures = 0;

  for (const assetId of SMOKE_ASSET_IDS) {
    const asset = getAsset(assetId);
    if (!asset) {
      console.log(`SKIP ${assetId}: unknown asset id`);
      continue;
    }

    console.log(`\n${asset.symbol}: syncing history…`);
    const candles = await downloadFullHistory(assetId);
    console.log(`${asset.symbol}: ${candles.length.toLocaleString()} hourly candles ready.`);

    for (const strategy of STRATEGIES) {
      const params: Record<string, number> = {};
      for (const p of strategy.paramSchema) params[p.key] = p.default;

      try {
        const signals = strategy.generateSignals(candles, params);
        if (signals.length !== candles.length) {
          throw new Error(`signals.length (${signals.length}) !== candles.length (${candles.length})`);
        }

        const result = runBacktest({
          asset,
          strategyId: strategy.id,
          strategyName: strategy.name,
          params,
          candles,
          signals,
          initialCapital: INITIAL_CAPITAL,
          feePct: FEE_PCT,
          slippageBps: SLIPPAGE_BPS_BY_TIER[asset.liquidityTier],
        });

        if (!Number.isFinite(result.sharpeRatio) || !Number.isFinite(result.totalReturnPct)) {
          throw new Error(`non-finite result (sharpe=${result.sharpeRatio}, return=${result.totalReturnPct})`);
        }

        console.log(
          `  OK   ${strategy.id.padEnd(24)} ${asset.symbol.padEnd(5)} trades=${String(result.numTrades).padStart(5)} ` +
            `sharpe=${result.sharpeRatio.toFixed(2).padStart(7)} return=${result.totalReturnPct.toFixed(1).padStart(8)}%`
        );
      } catch (err) {
        failures++;
        console.log(`  FAIL ${strategy.id.padEnd(24)} ${asset.symbol.padEnd(5)} -- ${(err as Error).message}`);
      }
    }
  }

  console.log(`\n${failures === 0 ? "All strategies ran cleanly." : `${failures} strategy/asset combination(s) failed.`}`);
  process.exit(failures === 0 ? 0 : 1);
}

main();
