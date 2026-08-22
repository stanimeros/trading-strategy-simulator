# Project goal

Build a diverse set of trading strategies, test them across a diverse set of coins, and look for genuine (strategy, coin) pairs that actually work — not force one strategy to generalize across the whole 20-asset universe, and not optimize a cross-asset average.

## What "works" means

A single (strategy, coin) cell that clears the deflated-Sharpe significance bar (`deflatedSharpe >= 0.95`, `lib/backtest/deflatedSharpe.ts`) on the held-out test split, with a large enough real, un-gamed win — not a coincidental high raw Sharpe on a handful of trades. Finding **one or two such cells** is success. It's fine, expected even, for most (strategy, coin) combinations to not work.

## Why this framing, not "make every strategy work everywhere"

Early rounds of this project chased mean Sharpe across all 20 assets per strategy — that produced a lot of effort (widening search ranges, fixing the cost model, adding significance correction) that improved the *average*, but the average was never the right target. Some strategies suit some coins and not others; a strategy that's a clear loser on 18 assets but a genuine, significant winner on 2 is still a success by this project's actual goal, and shouldn't be judged (or discarded) by its cross-asset mean.

## Process

1. Build/keep a diverse strategy set (`lib/strategies/`) — trend-following and mean-reversion, different mechanisms, not just variations on one idea.
2. Run every active strategy against every coin (`npm run optimize`, `.data/optimize-result.json`) with a proper train/validation/test split (no peeking) and a realistic cost model (fees + liquidity-tiered slippage, `lib/backtest/slippageDefaults.ts`).
3. Scan the resulting matrix for individual cells that clear significance — not the row/column averages.
4. Strategies with no significant cells anywhere get orphaned (`StrategyStatus`, `lib/types/index.ts`) — kept in the codebase for reference/comparison, de-emphasized in the UI, excluded from default optimizer runs — rather than deleted or endlessly re-tuned.
5. For a cell that does clear significance, that's the actual deliverable: a specific strategy, on a specific coin, with specific params, that survives realistic costs and an honest significance check.

## Current status

See `literature/README.md` for the full evidence table and history. As of the last full run, scanning all 3 active strategies × 20 coins (60 cells): **exactly one cell clears the significance bar — Momentum Breakout on XAU (gold): Sharpe 2.09, DSR 0.987.** This is the kind of result the project is actually looking for — not "does Momentum Breakout work on all 20 coins" (it doesn't, and doesn't need to).

Caveats worth remembering before treating this as final: it's only 10 test trades (the `MIN_TRADES` floor — DSR already discounts for how many configs were searched, but a small absolute trade count is still inherently noisier than a larger one), and widening Momentum Breakout's search range a third time actually *weakened* the next-best candidate (UNI: DSR 0.90 → 0.83) — widening isn't free, it can dilute a previously-good result by shifting which config validation ends up preferring. Next-best, for context: SHIB Momentum Breakout (Sharpe 0.98, DSR 0.85), UNI Momentum Breakout (0.85, 0.83), LINK VWAP Reversion (0.79, 0.84) — none clear 0.95, but worth revisiting rather than discarding.
