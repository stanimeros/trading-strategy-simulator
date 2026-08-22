# Trading Strategy Simulator

A paper-trading sandbox for testing trading strategies against real historical prices — no real money involved. Pick an asset (gold, BTC, ETH, or meme coins like DOGE/SHIB), pick a strategy, tune its parameters, and backtest it over the last N days.

## Stack

- Next.js (App Router, TypeScript) — single app for both API and UI
- Live/historical price data from [CoinGecko](https://www.coingecko.com/en/api) (free, no API key)
  - Gold is tracked via the PAXG token (Pax Gold), which is pegged 1:1 to spot gold and has full historical data on CoinGecko — there is no free, no-key API for spot gold history.

## Structure

```
lib/
  types/           shared types (Candle, Signal, Strategy, BacktestResult, ...)
  data/
    assets.ts       list of supported assets
    coingecko.ts     raw CoinGecko fetchers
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
  dashboard/page.tsx    the UI: pick asset/strategy/params, run, see results
  components/EquityChart.tsx
```

## Adding a new strategy

1. Create `lib/strategies/yourStrategy.ts` implementing `StrategyDefinition` from `lib/types` (a `generateSignals(candles, params)` function plus a `paramSchema` describing tunable inputs — the dashboard renders inputs for these automatically).
2. Register it in `lib/strategies/index.ts`.

## Adding a new asset

Add an entry to `lib/data/assets.ts` with its CoinGecko id (search on coingecko.com — any coin with historical market-chart data works, including most meme coins).

## Running locally

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) — it redirects to `/dashboard`.

## Notes / limitations

- This is a **simulation only** — no real orders are ever placed, no exchange account is connected.
- Backtests use daily closes and assume you can always buy/sell at the exact close price, minus a configurable flat fee %. Real slippage/liquidity isn't modeled.
- CoinGecko's free tier is rate-limited; the app caches responses for 60s per asset/period to stay under limits.
