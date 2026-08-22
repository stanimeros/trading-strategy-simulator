# Trading Strategy Simulator

A paper-trading sandbox for testing trading strategies against real historical prices — no real money involved. Pick an asset (gold, BTC, ETH, or meme coins like DOGE/SHIB), pick a strategy, tune its parameters, and backtest it over the last N days at daily or hourly resolution.

## Stack

- Next.js (App Router, TypeScript) — single app for both API and UI
- Live/historical price data from [Binance's public market-data API](https://developers.binance.com/docs/binance-spot-api-docs/rest-api/market-data-endpoints) — `klines` for OHLC history, `ticker/price` for the current price. These are unauthenticated, read-only endpoints; **no API key or account credentials are used or needed**, since this app never places real orders.
  - Gold is tracked via the PAXG/USDT pair (Pax Gold), a token pegged 1:1 to spot gold — there's no free spot-gold history API, but PAXG trades directly on Binance.

## Structure

```
lib/
  types/           shared types (Candle, Signal, Strategy, BacktestResult, ...)
  data/
    assets.ts       list of supported assets (id, symbol, Binance pair)
    binance.ts       raw Binance fetchers (klines + ticker), handles pagination for wide hourly ranges
    market.ts        cached wrapper used by the API routes
  strategies/
    buyHold.ts
    smaCrossover.ts
    rsiMeanReversion.ts
    momentumBreakout.ts
    index.ts         strategy registry
  backtest/
    engine.ts         simulates trades from signals, computes P&L/drawdown/Sharpe/win rate
app/
  api/
    assets/route.ts    GET  -> list of assets + strategies (with param schemas)
    history/route.ts   GET  -> historical candles + current price for one asset
    backtest/route.ts  POST -> run a backtest, returns full BacktestResult
  dashboard/page.tsx    the UI: pick asset/strategy/params/candle size, run, see results
  components/EquityChart.tsx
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

## Notes / limitations

- This is a **simulation only** — no real orders are ever placed, no exchange account is connected, no API keys are used.
- Backtests assume you can always buy/sell at the exact candle close price, minus a configurable flat fee %. Real slippage/liquidity isn't modeled.
- Daily candles have no practical history limit; hourly candles are capped at 90 days in the UI (2,160 candles, paginated across a few requests) to keep backtests fast.
- Historical candle responses are cached in-memory for 5 minutes per asset/period/granularity to avoid hammering Binance on repeat backtests.
