# Trading Strategy Simulator

A paper-trading sandbox for testing trading strategies against real hourly historical prices — no real money involved. Three steps: download each coin's history, optimize every strategy's parameters against it with a proper train/validation/test split, then apply the winning config in a simulator to inspect the actual equity curve and trade log on the held-out test period.

## Stack

- Next.js (App Router, TypeScript) — single app for both API and UI
- Live/historical price data from [Binance's public market-data API](https://developers.binance.com/docs/binance-spot-api-docs/rest-api/market-data-endpoints) — `klines` (1h candles) for history, `ticker/price` for the current price. These are unauthenticated, read-only endpoints; **no API key or account credentials are used or needed**, since this app never places real orders.
  - Gold is tracked via the PAXG/USDT pair (Pax Gold), a token pegged 1:1 to spot gold — there's no free spot-gold history API, but PAXG trades directly on Binance.
  - History starts 2020-01-01; pairs listed later on Binance (e.g. SHIB in 2021, PEPE in 2023) just return from whatever their earliest candle is.
  - 10 coins: BTC, ETH, SOL, XRP, ADA, LTC, DOGE, SHIB, PEPE, and gold (PAXG).

## The three steps

1. **`/data`** — Download. Fetches each coin's full hourly history since 2020 from Binance and caches it to disk (`.data/candles/*.json`, gitignored). First download per coin takes ~20-30s; instant after that, including across server restarts.
2. **`/optimize`** — Optimize. For every coin × every strategy, searches parameters with a proper train/validation/test split and streams a live log while it works (including auto-downloading any coin that isn't cached yet — you don't strictly have to start at `/data`). Shows both the full-test-period result and weekly/biweekly/monthly averages, since one great stretch can carry an otherwise mediocre full-period number.
3. **`/simulator`** — Apply. Click "Apply in Simulator" on any optimizer row to load that exact coin/strategy/params, then run it (by default over the full test period, or randomize down to a shorter window within it) to see the equity curve, buy/sell markers, and trade log in detail.

## How the optimizer actually searches (`/optimize`)

For every coin × every strategy:

1. **Split** the coin's history by calendar date, not by fraction of however much data exists: **train** = before 2024, **validation** = all of 2024, **test** = 2025 onward.
2. **Grid search** the strategy's parameters on train only (3 sample values per parameter), ranking by Sharpe ratio. A config that never trades scores Sharpe=0, which would otherwise look deceptively good next to a losing config — so any config that actually traded is ranked above any that didn't.
3. **Refine** the top few grid candidates with Variable Neighborhood Search: an annealed local search (single-parameter nudges, occasionally accepting a worse move with a probability that shrinks over the run — this generalizes plain hill climbing) wrapped in a "shake" step that widens how many parameters it perturbs at once whenever it stalls, then resets back down the moment it finds an improvement. That widening is what lets it escape a local optimum that hill climbing or annealing alone would settle for.
4. **Select by validation**: every candidate from steps 2-3 is re-evaluated on validation (data untouched until now), and whichever one generalizes best there wins — not just whichever scored highest on train. This is the step that actually catches overfitting.
5. **Score on test**: the one chosen config runs once on test — full period, plus independent backtests over every 7/14/30-day chunk within it, averaged — for an honest, never-tuned-against read on real performance.

The results table is sorted by test-period Sharpe ratio and flags strategies that shine on train but lose money on test as "overfit". Expect most naive strategies to fail this — that's the point of the exercise.

## Structure

```
lib/
  types/           shared types (Candle, Signal, Strategy, BacktestResult, ...)
  time.ts           HOUR_MS/DAY_MS/HISTORY_SINCE_MS, TRAIN_VALIDATION_BOUNDARY_MS/VALIDATION_TEST_BOUNDARY_MS, fullHistoryWindow()
  data/
    assets.ts       list of supported coins (id, symbol, Binance pair)
    binance.ts       raw Binance fetchers (klines + ticker), handles pagination for wide ranges
    fileCache.ts     reads/writes each coin's full candle history to .data/candles/*.json
    market.ts        getFullHistory() — disk cache + in-memory cache + incremental fetch (only
                      pulls the gap since the last saved candle, not the whole history again)
  strategies/
    intradayMomentum.ts   momentum burst entry + stop-loss + max hold time
    smaCrossover.ts
    rsiMeanReversion.ts
    momentumBreakout.ts
    maxHold.ts             shared helper: forces a sell once a position is held past maxHoldHours
    index.ts               strategy registry
  backtest/
    engine.ts         simulates trades from signals, computes P&L/drawdown/Sharpe/win rate
    split.ts          calendar-based train/validation/test split
    chunk.ts           splits a candle series into fixed-duration chunks (for weekly/biweekly/monthly averaging)
    grid.ts            builds a parameter grid from a strategy's paramSchema
    vns.ts             Variable Neighborhood Search (shake + annealed local search)
    optimize.ts         orchestrates grid search -> VNS refinement -> validation selection -> test scoring
app/
  api/
    assets/route.ts            GET  -> list of coins + strategies (with param schemas)
    history/route.ts           GET  -> historical candles + current price for one coin
    history/preload/route.ts   GET  -> check whether a coin's history is cached (no fetch); POST -> fetch & cache it
    backtest/route.ts          POST -> runs one strategy over one coin (full history, or an explicit start/end range)
    optimize/route.ts          POST -> streams NDJSON progress events, ends with the full train/validation/test matrix
  data/page.tsx         Step 1: download & cache each coin's history
  optimize/page.tsx     Step 2: the train/validation/test matrix, with a live log while it runs
  simulator/page.tsx    Step 3: apply a chosen coin/strategy/params, pick a window, see the detail view
  components/
    BacktestSummary.tsx  stat cards + equity chart + trade log view
    EquityChart.tsx
```

## Adding a new strategy

1. Create `lib/strategies/yourStrategy.ts` implementing `StrategyDefinition` from `lib/types` (a `generateSignals(candles, params)` function plus a `paramSchema` describing tunable inputs — both the simulator's inputs and the optimizer's parameter grid are generated from this automatically). Wrap the returned signals with `capHoldingPeriod()` from `lib/strategies/maxHold.ts` if the strategy should respect a max hold time (most should — see the existing strategies for the pattern).
2. Register it in `lib/strategies/index.ts`.

## Adding a new coin

Add an entry to `lib/data/assets.ts` with its Binance trading pair symbol (e.g. `"SOLUSDT"`) — any pair that exists on Binance works.

## Running locally

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) — it redirects to `/data`.

## Notes / limitations

- This is a **simulation only** — no real orders are ever placed, no exchange account is connected, no API keys are used.
- All candles are hourly, covering full history since 2020 where available.
- Every built-in strategy enforces a max hold time (a few hours up to 48h) so trades reflect genuine intraday positions rather than riding a trend for days.
- Backtests assume you can always buy/sell at the exact candle close price, minus a trading fee (Binance/KuCoin's standard 0.1% taker fee). Real slippage/liquidity isn't modeled.
- `.data/candles/*.json` (gitignored) holds each coin's cached history; delete a file to force a full re-fetch for that coin.
