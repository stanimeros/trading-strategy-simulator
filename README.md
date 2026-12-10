# Trading Strategy Simulator

A paper-trading sandbox for testing trading strategies against real hourly historical prices — no real money involved. Three steps: download each coin's history, optimize every strategy's parameters against it with a proper train/validation/test split, then apply the winning config in a simulator to inspect the actual equity curve and trade log on the held-out test period.

## Goal and findings so far

The aim is not one strategy that works everywhere, but specific (strategy, coin) pairs that hold up. A pair counts only
if it passes two independent overfitting checks on the held-out test period:

- **Deflated Sharpe Ratio** (`lib/backtest/deflatedSharpe.ts`): is the Sharpe better than the best of all the trials
  the search itself ran?
- **Probability of Backtest Overfitting** (`lib/backtest/pbo.ts`, combinatorially symmetric cross-validation): does the
  winner still rank well on a different, equally valid slicing of the data?

There are two tiers: **confirmed** (DSR ≥ 0.95 and PBO ≤ 0.5) and **probable** (DSR ≥ 0.80 and PBO ≤ 0.6). Most pairs are
expected to fail.

**Results across 205 valid cells (20 assets × 13 strategies): zero confirmed, one probable.** XAU (gold) with Ichimoku
Cloud reaches Sharpe 1.49, DSR 0.86, PBO 0.36 over 38 test trades, with near-identical configs from 5 independently
seeded searches. Earlier "wins" disappeared once the checks were tightened: a 30-trade minimum, the true search width
in DSR, and seeded, reproducible search. The details and sources are in [`literature/`](literature/).

## Stack

- Next.js (App Router, TypeScript) — single app for both API and UI
- Live/historical price data from [Binance's public market-data API](https://developers.binance.com/docs/binance-spot-api-docs/rest-api/market-data-endpoints) — `klines` (1h candles) for history, `ticker/price` for the current price. These are unauthenticated, read-only endpoints; **no API key or account credentials are used or needed**, since this app never places real orders.
  - Gold is tracked via the PAXG/USDT pair (Pax Gold), a token pegged 1:1 to spot gold — there's no free spot-gold history API, but PAXG trades directly on Binance.
  - History is requested from 2016-01-01 (before Binance itself existed), so every pair just returns from its own actual first candle — legacy coins (BTC, ETH, LTC, XRP, ADA, DOGE) get their full history including the 2018 bear market, and newer listings (e.g. SHIB in 2021, PEPE in 2023) cost nothing extra.
  - 20 assets: BTC, ETH, SOL, XRP, ADA, LTC, DOGE, SHIB, PEPE, BNB, LINK, DOT, AVAX, UNI, SUI, AAVE, ARB, FET, SAND, and gold (PAXG).
- Optional password gate: if `SITE_PASSWORD` is set, `proxy.ts` (Next.js 16's rename of `middleware.ts`) redirects unauthenticated requests to a shadcn-styled `/login` page; the app is open if unset.
- UI copy is in Greek (simplified for non-expert users); trading/metric terminology (buy, sell, trades, Sharpe, PBO, DSR, P&L, etc.) is kept in English.

## The three steps

1. **`/data`** — Download. Fetches each coin's full hourly history since 2016 from Binance and caches it to disk (`.data/candles/*.json`, gitignored). First download per coin takes ~20-30s; instant after that, including across server restarts.
2. **`/optimize`** — Optimize. For every coin × every strategy, searches parameters with a proper train/validation/test split and streams a live log while it works (including auto-downloading any coin that isn't cached yet — you don't strictly have to start at `/data`). Results are cached to disk (`.data/optimize-result.json`) so re-visiting the page doesn't re-run the whole search. Shows both the full-test-period result and weekly/biweekly/monthly averages, since one great stretch can carry an otherwise mediocre full-period number.
3. **`/simulator`** — Apply. Click the "Apply" link on any optimizer row to load that exact coin/strategy/params, then run it (by default over the full test period, or randomize down to a shorter window within it) to see the equity curve, buy/sell markers, and trade log in detail.

## How the optimizer actually searches (`/optimize`)

For every coin × every strategy:

1. **Split** each coin's own history *proportionally* — 60% train / 20% validation / 20% test, most-recent chunk last — not by fixed calendar dates. A calendar cutoff would give short-history coins like PEPE (listed 2023) a tiny, noisy train set and no real validation/test signal; splitting by fraction of each asset's own history instead gives every asset a comparable, meaningful three-way split, with test still held out and never touched during parameter search.
2. **Grid search** the strategy's parameters on train only, ranking by Sharpe ratio. Configs with fewer than `MIN_TRADES` (30) trades are disqualified (scored -1000) rather than compared honestly — otherwise a lucky low-sample config, or a config that never traded (Sharpe=0), can look deceptively good next to a real, higher-volume edge.
3. **Refine** the top few grid candidates with Variable Neighborhood Search: an annealed local search (single-parameter nudges, occasionally accepting a worse move with a probability that shrinks over the run — this generalizes plain hill climbing) wrapped in a "shake" step that widens how many parameters it perturbs at once whenever it stalls, then resets back down the moment it finds an improvement. That widening is what lets it escape a local optimum that hill climbing or annealing alone would settle for.
4. **Select by validation**: every candidate from steps 2-3 is re-evaluated on validation (data untouched until now, same trade-count floor applied), and whichever one generalizes best there wins — not just whichever scored highest on train. This is the step that actually catches overfitting.
5. **Score on test**: the one chosen config runs once on test — full period, plus independent backtests over every 7/14/30-day chunk within it, averaged — for an honest, never-tuned-against read on real performance.
6. **Stability check**: every immediate one-step neighbor of the winning params is also scored on validation. If the winner beats every neighbor by a wide margin (>0.5 Sharpe), it's flagged as a "spike" — an isolated peak rather than a robust plateau, suggesting the edge may be fragile or the param space too thin.
7. **Deflated Sharpe Ratio (DSR)** (`lib/backtest/deflatedSharpe.ts`, Bailey & López de Prado): corrects the test Sharpe for how many configs were actually searched, giving a probability in [0, 1] that it reflects real skill rather than the luckiest of the search's own trials. Below ~0.95 is conventionally read as "not yet distinguishable from noise."
8. **Probability of Backtest Overfitting (PBO)** (`lib/backtest/pbo.ts`, Combinatorially Symmetric Cross-Validation): a second, differently-constructed overfitting check that resamples the finalists' own validation data instead of assuming a trial-Sharpe distribution — how often the in-sample winner would rank in the bottom half out-of-sample under a different, equally-valid slicing of the same data. `null` when there wasn't enough validation data/finalists to run it; > 0.5 conventionally reads as "more likely overfit than not."

Risk exits (max hold time, stop-loss, take-profit — some strategies use a trailing-stop variant, `applyTrailingRiskExits`) are a fixed policy applied on top of every strategy's own signals, not a searched parameter — letting the optimizer tune them blew up the grid's dimensionality and let the search pick fragile, curve-fit values instead of covering the signal params that actually matter. Fills also apply asset-tier slippage (`lib/backtest/slippageDefaults.ts`: 5bps major / 20bps mid / 75bps thin) on top of the trading fee, so thinner assets aren't scored as if they fill as cleanly as Bitcoin.

The results table is sorted by a 0-100 "score" — trades/DSR/PBO gate the score, then Sharpe/return scale what's left (see the Score column's tooltip in `/optimize`) — with rows that had zero test trades pushed to the bottom. The actual definition of "works" is DSR >= 0.95 AND PBO <= 0.5, checked exactly to pick the highlighted "best fit" row; the 0-100 score is just for scanning the table at a glance. Expect most naive strategies to fail this — that's the point of the exercise.

## Structure

```
lib/
  types/            shared types (Candle, Signal, Strategy, BacktestResult, ...)
  time.ts            HOUR_MS/DAY_MS/HISTORY_SINCE_MS, fullHistoryWindow()
  auth.ts            HMAC token for the optional password gate (used by proxy.ts + /api/login)
  format.ts, utils.ts
  data/
    assets.ts        list of supported coins (id, symbol, Binance pair, liquidity tier)
    binance.ts        raw Binance fetchers (klines + ticker), handles pagination for wide ranges
    fileCache.ts       reads/writes each coin's full candle history to .data/candles/*.json
    market.ts          getFullHistory() — disk cache + in-memory cache + incremental fetch (only
                       pulls the gap since the last saved candle, not the whole history again)
    optimizeCache.ts   reads/writes the optimizer's full result matrix to .data/optimize-result.json
  strategies/
    intradayMomentum.ts       momentum burst entry
    smaCrossover.ts
    rsiMeanReversion.ts
    momentumBreakout.ts
    bollingerMeanReversion.ts
    vwapReversion.ts
    obvTrend.ts
    volatilitySqueezeBreakout.ts
    helpers.ts                shared indicator math (sma, rsi, vwap, stddev, crossoverSignals, ...)
    riskDefaults.ts            fixed STOP_LOSS_PCT / TAKE_PROFIT_PCT applied to every strategy
    riskExits.ts                applyRiskExits() — enforces max hold time, stop-loss, take-profit
    index.ts                    strategy registry
  backtest/
    engine.ts          simulates trades from signals, computes P&L/drawdown/Sharpe/win rate, applies fee + slippage
    slippageDefaults.ts liquidity-tier -> slippage bps used by engine.ts
    split.ts            proportional (60/20/20) train/validation/test split per asset
    chunk.ts             splits a candle series into fixed-duration chunks (for weekly/biweekly/monthly averaging)
    stats.ts              min/max/median/mean over a set of chunk returns
    grid.ts               builds a parameter grid from a strategy's paramSchema
    vns.ts                 Variable Neighborhood Search (shake + annealed local search)
    deflatedSharpe.ts       Deflated Sharpe Ratio (DSR) — corrects Sharpe for how many configs were searched
    pbo.ts                   Probability of Backtest Overfitting (PBO) via CSCV — a second, independent overfitting check
    optimize.ts               orchestrates grid search -> VNS refinement -> validation selection -> test scoring -> stability/DSR/PBO checks
app/
  api/
    assets/route.ts            GET  -> list of coins + strategies (with param schemas)
    history/route.ts           GET  -> historical candles + current price for one coin
    history/preload/route.ts   GET  -> check whether a coin's history is cached (no fetch); POST -> fetch & cache it
    backtest/route.ts          POST -> runs one strategy over one coin (full history, or an explicit start/end range)
    optimize/route.ts          POST -> streams NDJSON progress events, ends with the full train/validation/test matrix
    login/route.ts             POST -> verifies SITE_PASSWORD, sets the auth cookie
  page.tsx              redirects to /data
  login/page.tsx         password entry page (shadcn UI), shown when the proxy gate rejects a request
  data/page.tsx          Step 1: download & cache each coin's history
  optimize/page.tsx      Step 2: the train/validation/test matrix, with a live log while it runs
  simulator/page.tsx     Step 3: apply a chosen coin/strategy/params, pick a window, see the detail view
  components/
    BacktestSummary.tsx  stat cards + equity chart + trade log view
    EquityChart.tsx
    PeriodSelector.tsx
    PageLoading.tsx
proxy.ts                 Next.js 16 proxy (replaces middleware.ts) — gates the app behind SITE_PASSWORD
```

## Adding a new strategy

1. Create `lib/strategies/yourStrategy.ts` implementing `StrategyDefinition` from `lib/types` (a `generateSignals(candles, params)` function plus a `paramSchema` describing tunable inputs — both the simulator's inputs and the optimizer's parameter grid are generated from this automatically). Wrap the returned signals with `applyRiskExits()` (or the trailing-stop variant, `applyTrailingRiskExits()`) from `lib/strategies/riskExits.ts` so the strategy respects the shared max-hold/stop-loss/take-profit policy (see the existing strategies for the pattern).
2. Register it in `lib/strategies/index.ts`.

## Adding a new coin

Add an entry to `lib/data/assets.ts` with its Binance trading pair symbol (e.g. `"SOLUSDT"`) — any pair that exists on Binance works.

## Running locally

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) — it redirects to `/data`.

Set `SITE_PASSWORD` in the environment to gate the whole app behind a login page; leave it unset to run without auth.

## Notes / limitations

- This is a **simulation only** — no real orders are ever placed, no exchange account is connected, no API keys are used.
- All candles are hourly, covering full history since 2016 where available (i.e. each asset's actual full listing history).
- Every built-in strategy enforces a max hold time (a few hours up to 48h for most; `momentum-breakout` has been widened to 1200h based on backtest evidence — see the comment in `lib/strategies/momentumBreakout.ts`), plus a shared stop-loss/take-profit (some strategies use a trailing-stop variant), so trades reflect a bounded risk policy rather than an unbounded drawdown.
- Backtests fill at the candle close price, adjusted for a trading fee (Binance/KuCoin's standard 0.1% taker fee) and asset-tier slippage (5/20/75bps for major/mid/thin liquidity — see `lib/backtest/slippageDefaults.ts`). Real order-book depth/liquidity isn't modeled beyond that flat per-tier estimate.
- `.data/candles/*.json` and `.data/optimize-result.json` (gitignored) hold each coin's cached history and the optimizer's cached results; delete a file to force a re-fetch/re-run.

## License

MIT. Paper trading only: this is a research tool, not financial advice.
