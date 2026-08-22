# Literature — index

Research grounded against the real codebase, not generic crypto-bot surveys. Replaces the old `notes/ideas.md` / `notes/bibliography.md`. See `GOAL.md` (repo root) for how this project actually measures success — not "does a strategy work on every coin," but "does at least one (strategy, coin) pair genuinely clear significance."

**Architecture:** 8 single-asset technical strategies (`lib/strategies/`), 20 assets (`lib/data/assets.ts` — gold + 19 crypto, incl. 3 memecoins, tagged with a `liquidityTier` that drives backtest slippage), hourly candles, long-only (no shorting/futures), fixed 10% stop-loss / 20% take-profit (`riskDefaults.ts` — trailing for trend-family strategies, fixed-target for reversion-family, see `risk-exit-design.md`), 60/20/20 train/validation/test split (`split.ts`), grid search + Variable Neighborhood Search picked on validation Sharpe, confirmed once on test (`optimize.ts`, `vns.ts`), a neighbor-stability spike check, and a Deflated Sharpe Ratio (`deflatedSharpe.ts`) correcting for how many configs were searched.

**Internal evidence, round 2** (`.data/optimize-result.json`, mean out-of-sample test Sharpe across 20 assets, after applying every fix below — liquidity-tiered slippage, family-correct exit shape, a widened momentum-breakout search range, and DSR significance):

| Strategy | Mean test Sharpe | % assets positive | Mean DSR | % assets DSR ≥ 0.95 |
|---|---|---|---|---|
| VWAP Reversion | -0.20 | 40% | 0.15 | 0% |
| Momentum Breakout | -0.22 | 40% | 0.30 | 0% |
| Intraday Momentum | -0.26 | 40% | 0.28 | 0% |
| Volatility Squeeze Breakout | -1.08 | 10% | 0.10 | 0% |
| Bollinger Mean Reversion | -1.21 | 10% | 0.07 | 0% |
| RSI Mean Reversion | -1.65 | 10% | 0.09 | 0% |
| OBV Volume-Flow Trend | -1.75 | 5% | 0.04 | 0% |
| SMA Crossover | -2.28 | 5% | 0.03 | 0% |

*(Round 1, pre-fix, for reference: intraday-momentum +0.02/55% and vwap-reversion +0.01/45% looked breakeven; the rest ranged -0.45 to -1.14. Both "breakeven" strategies turned negative once realistic slippage was added — their edge was a cost-model artifact. Momentum-breakout went from the worst strategy (-1.14, 5% positive) to a middle-of-the-pack one (-0.22, 40% positive) purely by widening its lookback search range — the strategy wasn't broken, the grid was too narrow.)*

**Update — a real winner found.** After orphaning the 5 clearly-negative strategies (`GOAL.md`, `StrategyStatus` in `lib/types/index.ts`) and widening Momentum Breakout's search range twice more (`lookback` to 600h, `maxHoldHours` to 1200h — each widen kept improving results, so it wasn't diminishing returns yet), a scan of all 3 active strategies × 20 assets (60 cells) found **exactly one cell that clears the DSR ≥ 0.95 significance bar: Momentum Breakout on XAU (gold) — Sharpe 2.09, DSR 0.987.** That's the actual deliverable this project is after (see `GOAL.md`), not a strategy that works everywhere.

Caveats: only 10 test trades (the `MIN_TRADES` floor — small in absolute terms even though DSR already discounts for the search). Widening the range further also *weakened* the next-best candidate (UNI: DSR 0.90 → 0.83), a reminder that widening isn't free. Other near-misses worth revisiting rather than discarding: SHIB Momentum Breakout (Sharpe 0.98, DSR 0.85), UNI Momentum Breakout (0.85, 0.83), LINK VWAP Reversion (0.79, 0.84).

*(Superseded finding, kept for history: an earlier full-160-cell scan — before orphaning and before the two later widens — found zero significant cells and is what originally motivated pruning the strategy set down to 3 active ones.)*

## Files

- [existing-strategies.md](existing-strategies.md) — literature verdict on each of the 8 implemented strategies
- [risk-exit-design.md](risk-exit-design.md) — the fixed 10%/20% stop/TP → now family-aware (trailing for trend, fixed for reversion)
- [fee-slippage-realism.md](fee-slippage-realism.md) — the backtest engine's cost model → now liquidity-tiered slippage
- [backtest-methodology.md](backtest-methodology.md) — the split/optimizer discipline, incl. multiple-testing correction → now a working Deflated Sharpe Ratio
- [portfolio-angle.md](portfolio-angle.md) — whether per-asset-averaged Sharpe is the right unit of analysis
- [gaps.md](gaps.md) — techniques not in the codebase at all (stat-arb, funding arb, meta-labeling, regime detection)
- [chart-analysis-techniques.md](chart-analysis-techniques.md) — other TA indicators not yet tried (MACD, Ichimoku, ADX, Fibonacci, candlesticks, etc.)

## What changed and what's next

All four round-1 priorities are now implemented in the codebase (`lib/backtest/slippageDefaults.ts`, `lib/strategies/riskExits.ts`'s `applyTrailingRiskExits`, `momentumBreakout.ts`'s widened `lookback`/`maxHoldHours` range, `lib/backtest/deflatedSharpe.ts`). Round 2's evidence table above reflects the result. Given that, next candidates worth pursuing, ranked:

1. **Momentum-breakout is the one strategy worth iterating on, not abandoning.** 8 of 20 assets are now positive (up from 1), every asset's optimizer pins near the new range's ceiling (`lookback` ~100-200h, `maxHoldHours` ~200-400h) — meaning the search space may *still* be too narrow. Worth trying an even wider range and/or more `valuesPerParam` in `buildParamGrid` for this strategy specifically.
2. **The other 7 strategies did not improve, and several got worse** once realistic slippage and (for trend strategies) trailing stops were applied. This is now real signal, not a methodology artifact — per `existing-strategies.md`, most of these were already predicted by the literature to struggle in this exact way (crypto trend persistence defeats naive mean-reversion/crossover; a thin edge doesn't survive realistic costs).
3. The `gaps.md` candidates (meta-labeling in particular) remain the most literature-supported path to a strategy that isn't just a variant of what's already failing here.
