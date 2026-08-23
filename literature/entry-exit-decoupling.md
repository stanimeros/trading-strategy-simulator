# Decoupled entry/exit signals (different strategy for buy vs. sell)

Distinct from ensemble/voting across full strategies (`gaps.md` already argues against
combining mostly-weak components) — this asks about splitting *one trade's lifecycle*
into an entry decision made by one strategy's logic and an exit decision made by a
mechanically different strategy's logic, instead of each strategy owning both ends.

**Verdict: not worth prototyping now — thin evidence, and it actively works against this
project's core discipline.**

## 1. Strength of the underlying claim

No peer-reviewed or crypto-specific study was found directly comparing "same strategy for
entry+exit" against "different strategy for entry, different for exit" under realistic
costs. The most substantial relevant work is Kevin Davey's practitioner study (567,000
backtests, 40 markets, 5 bar sizes, 5 entry types × 15 exit types) — not peer-reviewed, but
large-scale and combinatorially exactly what's being asked about here. Its headline finding
cuts against sophistication: the simplest exit, **"Stop & Reverse"** (flip to the opposite
side on the entry signal itself, not a separately-tuned exit), beat every custom exit type
(ATR trailing, parabolic, technical-indicator exits) on risk-adjusted return. That's
evidence *for* keeping entry and exit coupled to the same simple signal, not for
hand-pairing exotic combinations.

## 2. Crypto-specific pairings

Searches for crypto-specific pairings ("trend entry + mean-reversion exit," etc.) only
turned up marketing-grade blog content (Coinquant, LuxAlgo, Altrady) — no backtested
comparison against a matched same-strategy baseline, no realistic cost modeling, no
significance testing. Not citable as evidence either way.

## 3. The overfitting-risk argument is real and directly relevant here

Multiple sources on PBO/CPCV/multiple-testing (the same literature this project's own
`lib/backtest/deflatedSharpe.ts`/`pbo.ts` are built from) make the general point explicit:
every additional entry-exit design choice is a new trial, and the search space explodes
combinatorially as more degrees of freedom are allowed. Pairing 13 entry strategies against
even a handful of alternative exit policies turns 13 trials into 13×N trials — directly
inflating `numTrials` in this project's own DSR calculation, making the significance bar
*harder* to clear, not easier, unless a real edge is actually there. Given only 1 of 205
current cells clears even the relaxed "probable" tier (XAU / Ichimoku Cloud), adding a
combinatorially larger search surface is the opposite of what the evidence supports doing
next.

## 4. Engineering note

Frameworks that do support this typically separate entry-signal and exit-signal as
independently injectable functions/policies rather than a monolithic per-pair combination
search. This project's own `applyRiskExits`/`applyTrailingRiskExits`
(`lib/strategies/riskExits.ts`) already implement a limited version of this — a shared
risk-based exit policy (stop-loss/take-profit/max-hold) layered on top of any strategy's
own entries — without needing a second strategy's full sell logic.

## Recommendation

Skip for now. The condition under which this becomes worth it: after finding 2-3+ more
confirmed/probable single-strategy edges, so there's a small, deliberate set of
already-validated entries and exits to pair — not a blind combinatorial sweep — and even
then, budget for the resulting DSR trial-count hit.

## Sources
- [What 567,000 Backtests Taught Me About Algo Trading Exits (KJ Trading Systems)](https://kjtradingsystems.com/algo-trading-exits.html)
- [The Probability of Backtest Overfitting (PBO) — Balaena Quant Insights](https://medium.com/balaena-quant-insights/the-probability-of-backtest-overfitting-pbo-9ba0ac7fb456)
- [Cross Validation in Finance: Purging, Embargoing, Combinatorial (QuantInsti)](https://blog.quantinsti.com/cross-validation-embargo-purging-combinatorial/)
- [Mean Reversion Crypto Strategy Backtested (Coinquant)](https://www.coinquant.ai/blog/mean-reversion-crypto-strategy-backtested-when-it-beats-trend-following) — practitioner-grade, not independently verified
- [Entry Exit Signals for Crypto Trend Following Strategy (Altrady)](https://www.altrady.com/crypto-trading/technical-analysis/entry-exit-signals-trend-traders) — practitioner-grade, not independently verified
