# Trading Strategy Simulator

A paper-trading sandbox for testing trading strategies against real hourly historical prices — no real money involved. Pick an asset (gold, BTC, ETH, or meme coins like DOGE/SHIB), pick a strategy, tune its parameters, and run it candle-by-candle across the last 90 days to see exactly when it would have bought and sold — using only data available at that point in time (no lookahead).

## Stack

- Next.js (App Router, TypeScript) — single app for both API and UI
- Live/historical price data from [Binance's public market-data API](https://developers.binance.com/docs/binance-spot-api-docs/rest-api/market-data-endpoints) — `klines` (1h candles) for history, `ticker/price` for the current price. These are unauthenticated, read-only endpoints; **no API key or account credentials are used or needed**, since this app never places real orders.
  - Gold is tracked via the PAXG/USDT pair (Pax Gold), a token pegged 1:1 to spot gold — there's no free spot-gold history API, but PAXG trades directly on Binance.

## Structure

```
lib/
  types/           shared types (Candle, Signal, Strategy, BacktestResult, ...)
  time.ts           HOUR_MS/DAY_MS/MAX_RANGE_MS + fullHistoryWindow() (rounds "now" to the hour for stable caching)
  data/
    assets.ts       list of supported assets (id, symbol, Binance pair)
    binance.ts       raw Binance fetchers (klines + ticker), handles pagination for wide ranges
    market.ts        cached wrapper used by the API routes; exposes peekFullHistoryCache() for cache-status checks
  strategies/
    buyHold.ts
    intradayMomentum.ts   momentum burst entry + stop-loss + max hold time
    smaCrossover.ts
    rsiMeanReversion.ts
    momentumBreakout.ts
    maxHold.ts             shared helper: forces a sell once a position is held past maxHoldHours
    index.ts               strategy registry
  backtest/
    engine.ts         simulates trades from signals, computes P&L/drawdown/Sharpe/win rate
app/
  api/
    assets/route.ts            GET  -> list of assets + strategies (with param schemas)
    history/route.ts           GET  -> historical candles + current price for one asset
    history/preload/route.ts   GET  -> check whether the 90-day dataset is cached (no fetch); POST -> fetch & cache it
    backtest/route.ts          POST -> runs a strategy over the full cached 90-day history, returns BacktestResult
  dashboard/page.tsx    the UI: pick asset (top right) + download its history, then pick strategy/params and run
  components/
    BacktestSummary.tsx  stat cards + equity chart + trade log view
    EquityChart.tsx
```

## Adding a new strategy

1. Create `lib/strategies/yourStrategy.ts` implementing `StrategyDefinition` from `lib/types` (a `generateSignals(candles, params)` function plus a `paramSchema` describing tunable inputs — the dashboard renders inputs for these automatically). Wrap the returned signals with `capHoldingPeriod()` from `lib/strategies/maxHold.ts` if the strategy should respect a max hold time (most should — see the existing strategies for the pattern).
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

1. Pick an asset (top right) and click "Download 90-day history" — this fetches the trailing 90 days of hourly candles for that asset once and caches them in-memory (~30 min). Running a backtest is disabled until this is done. The cache is checked (not blindly assumed) on every page load/asset switch, so a "downloaded" state correctly persists across a browser refresh as long as the server process and cache are still warm.
2. Pick a strategy, tune its parameters (initial capital, trading fee, and strategy-specific knobs), and hit "Run backtest". The server runs the strategy's `generateSignals` over the full cached history — each signal is computed using only candles up to that point, so there's no lookahead into future prices.
3. You get final balance, total return, max drawdown, Sharpe ratio, win rate, and trade count, plus an equity curve with buy/sell markers and a full trade log.

## Notes / limitations

- This is a **simulation only** — no real orders are ever placed, no exchange account is connected, no API keys are used.
- All candles are hourly, covering the trailing 90 days (about 2,160 candles).
- Every built-in strategy enforces a max hold time (a few hours up to 48h) so trades reflect genuine intraday positions rather than riding a trend for days — see `lib/strategies/maxHold.ts`.
- Backtests assume you can always buy/sell at the exact candle close price, minus a trading fee (Binance/KuCoin's standard 0.1% taker fee). Real slippage/liquidity isn't modeled.
- The 90-day candle set is cached in-memory per asset for ~30 minutes; only the current, still-forming hourly candle can go stale within that window.
