// Downloads/refreshes every asset's hourly OHLCV history from Binance and caches it to
// disk (.data/candles/*.json). Run explicitly with `npm run download-data` whenever you
// want fresh data — never triggered automatically by the app itself.
import { ASSETS } from "@/lib/data/assets";
import { downloadFullHistory } from "@/lib/data/market";

async function main() {
  for (const asset of ASSETS) {
    process.stdout.write(`${asset.symbol}: downloading… `);
    const start = Date.now();
    const candles = await downloadFullHistory(asset.id);
    const seconds = ((Date.now() - start) / 1000).toFixed(1);
    console.log(`${candles.length.toLocaleString()} candles (${seconds}s)`);
  }
  console.log("Done.");
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
