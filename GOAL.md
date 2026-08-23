# Project goal

Build a diverse set of trading strategies, test them across a diverse set of coins, and look for genuine (strategy, coin) pairs that actually work — not force one strategy to generalize across the whole 20-asset universe, and not optimize a cross-asset average.

## What "works" means

A (strategy, coin) cell that clears both of two independent overfitting checks on the held-out test split, with a large enough real, un-gamed win — not a coincidental high raw Sharpe on a handful of trades:

1. **Deflated Sharpe Ratio** (`lib/backtest/deflatedSharpe.ts`) — is the Sharpe distinguishable from the best of the search's own trials, assuming a trial-Sharpe distribution.
2. **Probability of Backtest Overfitting** (`lib/backtest/pbo.ts`, via Combinatorially Symmetric Cross-Validation) — does the validation winner also generalize under a different, equally-valid slicing of the same data, with no distributional assumption.

The two checks are differently constructed and can disagree, which is why PBO was added rather than treated as redundant.

**Update — two-tier bar, not a single strict AND-gate.** `literature/dsr-pbo-threshold-calibration.md` researched whether the original DSR ≥ 0.95 AND PBO ≤ 0.5 (required jointly) bar was defensibly calibrated or arbitrarily strict, and found: neither source paper prescribes those exact numbers as *the* cutoff (both describe graded scales — DSR 0.80-0.95 reads as "probable edge, borderline" in the literature, not noise); no source treats DSR and PBO as a joint AND-gate rather than two complementary lenses to weigh together; and DSR specifically has documented low statistical power (real false-negative risk) at the small sample sizes (T<50) common in this project's test splits. `lib/backtest/significance.ts` now implements two tiers:
- **Confirmed**: DSR ≥ 0.95 AND PBO ≤ 0.5 — the original bar, still the gold standard, still what `lib/backtest/portfolio.ts`'s allocator funds with real weight.
- **Probable**: DSR ≥ 0.80 AND PBO ≤ 0.6 — literature-supported as real, borderline evidence. Surfaced (optimize page badge, portfolio page watchlist) but not auto-allocated capital the same way.

Finding cells in either tier is progress. It's fine, expected even, for most (strategy, coin) combinations to not work.

## Why this framing, not "make every strategy work everywhere"

Early rounds of this project chased mean Sharpe across all 20 assets per strategy — that produced a lot of effort (widening search ranges, fixing the cost model, adding significance correction) that improved the *average*, but the average was never the right target. Some strategies suit some coins and not others; a strategy that's a clear loser on 18 assets but a genuine, significant winner on 2 is still a success by this project's actual goal, and shouldn't be judged (or discarded) by its cross-asset mean.

## Process

1. Build/keep a diverse strategy set (`lib/strategies/`) — trend-following and mean-reversion, different mechanisms, not just variations on one idea.
2. Run every active strategy against every coin (`npm run optimize`, `.data/optimize-result.json`) with a proper train/validation/test split (no peeking) and a realistic cost model (fees + liquidity-tiered slippage, `lib/backtest/slippageDefaults.ts`).
3. Scan the resulting matrix for individual cells that clear significance — not the row/column averages.
4. Strategies with no significant cells anywhere get orphaned (`StrategyStatus`, `lib/types/index.ts`) — kept in the codebase for reference/comparison, de-emphasized in the UI, excluded from default optimizer runs — rather than deleted or endlessly re-tuned.
5. For a cell that does clear significance, that's the actual deliverable: a specific strategy, on a specific coin, with specific params, that survives realistic costs and an honest significance check.

## Current status

See `literature/README.md` for the full evidence table and history. As of the last full run, scanning all 3 active strategies × 20 coins (60 cells) with both checks now in place: **zero cells clear both DSR ≥ 0.95 and PBO ≤ 0.5.** There is currently no confirmed (strategy, coin) win by this project's own definition of "works."

This is a real finding, not a bug — it corrects an earlier, DSR-only reading of the same data. **Momentum Breakout on XAU (gold)** clears DSR alone (Sharpe 2.06, DSR 0.97) but has a **PBO of 0.69**, above the "more likely overfit than not" reading — under CSCV resampling, the config that looked best on one slice of validation data more often than not ranked below-median on a different, equally-valid slice. It's still the closest thing to a candidate the project has (only cell to clear DSR at all), just not yet a confirmed one. It's also only 10 test trades (the `MIN_TRADES` floor), which is inherently noisy regardless of either check.

Momentum-breakout's next-best DSR candidates read the same way once PBO is applied: SHIB (Sharpe 0.98, DSR 0.85, PBO 1.00), UNI (0.64, DSR 0.76, PBO 1.00), FET (0.45, DSR 0.71, PBO 1.00) — every one at maximal CSCV overfitting risk. This is a systematic pattern for this strategy (mean PBO 0.83 across all 20 assets, 89% of cells above 0.5), not noise on one cell — consistent with the strategy's search range having been widened three times to find any positive signal at all (see `literature/existing-strategies.md`, `literature/backtest-methodology.md`). SOL Intraday Momentum is the closest miss on DSR (0.92, just under the bar) but does clear PBO comfortably (0.25) — worth watching if DSR nudges up on a future data refresh. LINK VWAP Reversion (Sharpe 0.79, DSR 0.84) has too little validation data for PBO to return anything (`null`) — neither confirmed nor contradicted.

Also surfaced by the PBO re-run, unrelated to overfitting per se: momentum-breakout on the three shortest-history assets (PEPE, SUI, ARB, ~29-30k candles vs. 50k-79k elsewhere) now picks a degenerate validation winner (`lookback=2h, maxHoldHours=601h`, ~750-850 test trades, test return ≈ -100%) — likely thin train/validation windows letting the search lock onto a fee/slippage-driven whipsaw corner of the grid. Not yet investigated further.

**Where this leaves the project:** back to zero confirmed wins, same as the pre-widening state `literature/README.md` describes as the original motivation for orphaning 5 of 8 strategies — except now with a materially more trustworthy bar, and a specific, named near-miss (XAU) to revisit rather than a blank slate. The honest next step is more search-range/strategy work aimed at clearing *both* checks, not declaring victory on DSR alone again.

**Update — the XAU near-miss didn't survive closing a related loophole.** The optimizer's own `MIN_TRADES` floor (`lib/backtest/optimize.ts`) was 10, looser than the UI's own 30-trade "thin" display threshold — meaning the search itself could still pick a 10-15-trade winner as "best," even though the UI would separately flag it as unreliable. Every one of the PBO-round near-misses (XAU, SHIB, UNI, FET, SOL) had under 30 test trades. Raised `MIN_TRADES` to 30 to match, and re-ran the full matrix: **the highest score of any cell is now 4/100** (LINK Intraday Momentum — see `literature/README.md` for the scoring rubric), and zero cells clear DSR >= 0.95 AND PBO <= 0.5. With a floor that forces a real sample, none of the 3 active strategies show a genuine edge on any of the 20 assets right now — this isn't noise from the new floor, it's what the earlier thin-sample results were hiding.
