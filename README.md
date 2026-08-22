# Trading Strategy Simulator

A paper-trading sandbox for testing trading strategies against real hourly historical prices — no real money involved. Pick an asset (gold, BTC, ETH, or meme coins like DOGE/SHIB), pick a strategy, and either run it across its full history since 2020 to see exactly when it would have bought and sold (`/dashboard`), or grid-search every strategy's parameters per coin with a proper train/validation/test split to see what actually generalizes (`/optimize`).

## Stack

- Next.js (App Router, TypeScript) — single app for both API and UI
- Live/historical price data from [Binance's public market-data API](https://developers.binance.com/docs/binance-spot-api-docs/rest-api/market-data-endpoints) — `klines` (1h candles) for history, `ticker/price` for the current price. These are unauthenticated, read-only endpoints; **no API key or account credentials are used or needed**, since this app never places real orders.
  - Gold is tracked via the PAXG/USDT pair (Pax Gold), a token pegged 1:1 to spot gold — there's no free spot-gold history API, but PAXG trades directly on Binance.
  - History starts 2020-01-01; pairs listed later on Binance (e.g. SHIB, PAXG) just return from whatever their earliest candle is.

## Structure

```
lib/
  types/           shared types (Candle, Signal, Strategy, BacktestResult, ...)
  time.ts           HOUR_MS/DAY_MS/HISTORY_SINCE_MS + fullHistoryWindow()
  data/
    assets.ts       list of supported assets (id, symbol, Binance pair)
    binance.ts       raw Binance fetchers (klines + ticker), handles pagination for wide ranges
    fileCache.ts     reads/writes each asset's full candle history to .data/candles/*.json
    market.ts        getFullHistory() — disk cache + in-memory cache + incremental fetch (only
                      pulls the gap since the last saved candle, not the whole history again)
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
    split.ts          chronological 3-way split: train / validation / test
    grid.ts            builds a parameter grid from a strategy's paramSchema
    optimize.ts         grid-searches on train, selects by validation, scores on test
app/
  api/
    assets/route.ts            GET  -> list of assets + strategies (with param schemas)
    history/route.ts           GET  -> historical candles + current price for one asset
    history/preload/route.ts   GET  -> check whether a coin's history is cached (no fetch); POST -> fetch & cache it
    backtest/route.ts          POST -> runs one strategy over one coin's full history, returns BacktestResult
    optimize/route.ts          POST -> runs the train/validation/test optimizer across coins & strategies
  dashboard/page.tsx    single-strategy backtester: pick asset (top right) + download its history, then run
  optimize/page.tsx     the train/validation/test matrix across every coin & strategy
  components/
    BacktestSummary.tsx  stat cards + equity chart + trade log view
    EquityChart.tsx
```

## Adding a new strategy

1. Create `lib/strategies/yourStrategy.ts` implementing `StrategyDefinition` from `lib/types` (a `generateSignals(candles, params)` function plus a `paramSchema` describing tunable inputs — both the dashboard's inputs and the optimizer's parameter grid are generated from this automatically). Wrap the returned signals with `capHoldingPeriod()` from `lib/strategies/maxHold.ts` if the strategy should respect a max hold time (most should — see the existing strategies for the pattern).
2. Register it in `lib/strategies/index.ts`.

## Adding a new asset

Add an entry to `lib/data/assets.ts` with its Binance trading pair symbol (e.g. `"SOLUSDT"`) — any pair that exists on Binance works.

## Running locally

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) — it redirects to `/dashboard`. The optimizer lives at `/optimize`.

## How a single backtest works (`/dashboard`)

1. Pick an asset (top right) and click "Download full history" — this fetches every hourly candle for that asset since 2020 (first time only takes ~20-30s per coin; ~58k candles for BTC/ETH) and caches it to disk plus in-memory. Running a backtest is disabled until this is done. The cache is checked (not assumed) on every page load/asset switch, and persists across both browser refreshes and server restarts.
2. Pick a strategy, tune its parameters, and hit "Run backtest". The server runs the strategy's `generateSignals` over the full history — each signal is computed using only candles up to that point, so there's no lookahead into future prices.
3. You get final balance, total return, max drawdown, Sharpe ratio, win rate, and trade count, plus an equity curve with buy/sell markers and a full trade log.

## How the optimizer works (`/optimize`)

For every coin × every strategy:

1. Split that coin's full history chronologically into three equal parts: **train** (oldest), **validation** (middle), **test** (most recent).
2. Grid-search the strategy's parameters on **train** only, ranking candidates by Sharpe ratio (configs that never trade are disqualified in favor of any that do, since a 0%-return/0-Sharpe "do nothing" config would otherwise look deceptively good next to a losing one).
3. Take the top 5 train candidates and re-evaluate each on **validation** — pick whichever one actually generalizes there, not just whichever won on train. This is the step that catches overfitting before it reaches the final score.
4. Run that one chosen config on **test** — data untouched by steps 2–3 — for an honest, out-of-sample read on real performance.

The results table is sorted by test-period Sharpe ratio (the only column that isn't tunable after the fact) and flags strategies that shine on train but lose money on test as "overfit". Expect most naive strategies to fail this — that's the point of the exercise.

## Notes / limitations

- This is a **simulation only** — no real orders are ever placed, no exchange account is connected, no API keys are used.
- All candles are hourly, covering full history since 2020 where available.
- Every built-in strategy enforces a max hold time (a few hours up to 48h) so trades reflect genuine intraday positions rather than riding a trend for days.
- Backtests assume you can always buy/sell at the exact candle close price, minus a trading fee (Binance/KuCoin's standard 0.1% taker fee). Real slippage/liquidity isn't modeled.
- `.data/candles/*.json` (gitignored) holds each asset's cached history; delete a file to force a full re-fetch for that asset.
