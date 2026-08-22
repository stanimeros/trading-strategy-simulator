# Trading Strategy Simulator

A paper-trading sandbox for testing trading strategies against real hourly historical prices — no real money involved. Pick an asset (gold, BTC, ETH, or meme coins like DOGE/SHIB), pick a strategy, tune its parameters, and Monte Carlo test it: run it over many random windows from the trailing 90 days and see the distribution of outcomes, not just one lucky (or unlucky) run.

## Stack

- Next.js (App Router, TypeScript) — single app for both API and UI
- Live/historical price data from [Binance's public market-data API](https://developers.binance.com/docs/binance-spot-api-docs/rest-api/market-data-endpoints) — `klines` (1h candles) for history, `ticker/price` for the current price. These are unauthenticated, read-only endpoints; **no API key or account credentials are used or needed**, since this app never places real orders.
  - Gold is tracked via the PAXG/USDT pair (Pax Gold), a token pegged 1:1 to spot gold — there's no free spot-gold history API, but PAXG trades directly on Binance.

## Structure

```
lib/
  types/           shared types (Candle, Signal, Strategy, BacktestResult, MonteCarloResult, ...)
  time.ts           HOUR_MS/DAY_MS/MAX_RANGE_MS + fullHistoryWindow() (rounds "now" to the hour for stable caching)
  data/
    assets.ts       list of supported assets (id, symbol, Binance pair)
    binance.ts       raw Binance fetchers (klines + ticker), handles pagination for wide ranges
    market.ts        cached wrapper used by the API routes
  strategies/
    buyHold.ts
    smaCrossover.ts
    rsiMeanReversion.ts
    momentumBreakout.ts
    index.ts         strategy registry
  backtest/
    engine.ts         simulates trades from signals, computes P&L/drawdown/Sharpe/win rate
    stats.ts          mean/median/min/max summary helper for Monte Carlo aggregation
app/
  api/
    assets/route.ts          GET  -> list of assets + strategies (with param schemas)
    history/route.ts         GET  -> historical candles + current price for one asset
    history/preload/route.ts POST -> pre-fetches & caches the trailing 90-day dataset for one asset
    backtest/batch/route.ts  POST -> runs the strategy over N random windows, returns per-run results + avg/median/min/max summary
  dashboard/page.tsx    the UI: pick asset/strategy/params, set window duration + # of runs, run
  components/
    BacktestSummary.tsx  shared stat-cards + equity chart + trade log view (used for both the aggregate view and per-run preview)
    EquityChart.tsx
```

## Adding a new strategy

1. Create `lib/strategies/yourStrategy.ts` implementing `StrategyDefinition` from `lib/types` (a `generateSignals(candles, params)` function plus a `paramSchema` describing tunable inputs — the dashboard renders inputs for these automatically).
2. Register it in `lib/strategies/index.ts`.

## Adding a new asset

Add an entry to `lib/data/assets.ts` with its Binance trading pair symbol (e.g. `"SOLUSDT"`) — any pair that exists on Binance works.

## Running locally

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) — it redirects to `/dashboard`.

## How a run works

1. Pick asset, strategy, params, initial capital, and trading fee.
2. Pick a window duration (e.g. 7 days) and a number of random windows (e.g. 20).
3. Hit "Run N random backtests". The server fetches the trailing 90 days of hourly candles for that asset **once** (cached ~30 min), then slices out N random contiguous windows from that single in-memory array and backtests each — no per-run Binance calls.
4. You get an aggregate summary (avg/median/min/max for return, drawdown, Sharpe, win rate, final balance) plus a sortable list of every individual run. Click any run to preview its equity curve and trade log, and step through them with Previous/Next.
5. The "Download 90-day history" button next to the asset picker lets you pre-warm that cache explicitly (useful before running several strategies/params back to back on the same asset).

## Notes / limitations

- This is a **simulation only** — no real orders are ever placed, no exchange account is connected, no API keys are used.
- All candles are hourly, and each random window is capped at 90 days wide.
- Backtests assume you can always buy/sell at the exact candle close price, minus a trading fee. The fee defaults to Binance/KuCoin's standard 0.1% taker fee, or set a custom %. Real slippage/liquidity isn't modeled.
- The trailing 90-day candle set is cached in-memory per asset for ~30 minutes; only the current, still-forming hourly candle can go stale within that window.
