# Literature — index

Research grounded against the real codebase, not generic crypto-bot surveys. Replaces the old `notes/ideas.md` / `notes/bibliography.md`.

**Architecture:** 8 single-asset technical strategies (`lib/strategies/`), 20 assets (`lib/data/assets.ts` — gold + 19 crypto, incl. 3 memecoins), hourly candles, long-only (no shorting/futures), fixed 10% stop-loss / 20% take-profit (`riskDefaults.ts`), 60/20/20 train/validation/test split (`split.ts`), grid search + Variable Neighborhood Search picked on validation Sharpe, confirmed once on test (`optimize.ts`, `vns.ts`), plus a neighbor-stability spike check.

**Internal evidence** (`.data/optimize-result.json`, mean out-of-sample test Sharpe across 20 assets):

| Strategy | Mean test Sharpe | % assets positive |
|---|---|---|
| intraday-momentum | 0.02 | 55% |
| vwap-reversion | 0.01 | 45% |
| obv-trend | -0.45 | 20% |
| rsi-mean-reversion | -0.77 | 20% |
| volatility-squeeze-breakout | -0.75 | 25% |
| sma-crossover | -0.81 | 15% |
| bollinger-mean-reversion | -0.89 | 15% |
| momentum-breakout | -1.14 | 5% |

Only 2 of 8 breakeven; the rest net negative. Every verdict below is read against this baseline.

## Files

- [existing-strategies.md](existing-strategies.md) — literature verdict on each of the 8 implemented strategies
- [risk-exit-design.md](risk-exit-design.md) — the shared fixed 10%/20% stop/TP, and whether exit design is a bigger lever than entry signals
- [fee-slippage-realism.md](fee-slippage-realism.md) — whether the backtest engine's cost model is realistic across the asset universe
- [backtest-methodology.md](backtest-methodology.md) — whether the split/optimizer discipline itself is sound, incl. multiple-testing correction
- [portfolio-angle.md](portfolio-angle.md) — whether per-asset-averaged Sharpe is the right unit of analysis
- [gaps.md](gaps.md) — techniques not in the codebase at all (stat-arb, funding arb, meta-labeling, regime detection)
- [chart-analysis-techniques.md](chart-analysis-techniques.md) — other TA indicators not yet tried (MACD, Ichimoku, ADX, Fibonacci, candlesticks, etc.)

## Priority read (highest leverage first)

1. **Deflate the "2 of 8 breakeven" headline** — no multiple-testing correction across ~150-300 configs × 160 (asset, strategy) cells means a 0.02 Sharpe is statistically noise, not confirmed edge. See [backtest-methodology.md](backtest-methodology.md).
2. **Add slippage to `engine.ts`** — currently zero, applied identically to BTC and to memecoins/thin alts. Any strategy that looks good only on low-cap names is suspect. See [fee-slippage-realism.md](fee-slippage-realism.md).
3. **Exit shape doesn't match strategy family** — same fixed stop/TP used for trend and mean-reversion strategies, which the literature says want opposite exit shapes. See [risk-exit-design.md](risk-exit-design.md).
4. **momentum-breakout's -1.14 mean Sharpe may hide a narrow real edge** — per-asset averaging can't tell "broken everywhere" from "works on 5%, drowned out." Cheap to check directly in `.data/optimize-result.json`. See [portfolio-angle.md](portfolio-angle.md).

All four are cheaper and lower-risk than rewriting entry signals.
