# Is DSR ≥ 0.95 AND PBO ≤ 0.5 (required jointly) too strict?

With the strategy roster grown to 11 (20 assets × 11 strategies = 220 cells), exactly one cell
clears the README's "works" bar — DSR ≥ 0.95 AND PBO ≤ 0.5, both required — XAU / Weekly
Time-Series Momentum. This file asks whether that scarcity reflects genuinely how hard
profitable short-horizon crypto trading is (the honest, expected result), or whether the bar
itself compounds two independently-conservative checks into something stricter than either
paper's own authors evaluate.

**Verdict: too strict, on two independent grounds — neither addressed by the current
implementation.**

## 1. The thresholds themselves are conventions, not derived bars

Neither original paper — Bailey & López de Prado's DSR/PSR work, or Bailey, Borwein, López de
Prado & Zhu's PBO/CSCV paper — prescribes 0.95 or 0.5 as *the* correct cutoff. Practitioner
sources treat DSR as a graded scale, not binary: above 0.95 reads as "strong evidence," but
**0.80–0.95 is explicitly labeled "probable edge, but borderline"** ([quanterlab.com](https://quanterlab.com/articles/foundations-dsr))
— not noise, not something to auto-reject. PBO's story is the same: multiple sources state
"no universal threshold... where to draw the line is a risk-tolerance decision," with some
guidance treating 0.5–0.7 as "acceptable with monitoring" rather than a hard fail exactly at
0.5. Both numbers were imported from a generic p<0.05-style convention, not derived from either
paper's own methodology.

## 2. Requiring both simultaneously is this project's own compounding choice, not a literature requirement

No source found treats DSR and PBO as a joint AND-gate. They're consistently described as two
complementary, differently-constructed lenses (one distributional, one resampling-based) a
researcher weighs together — not a conjunction where failing either voids the other's evidence.
the README's own framing already gets this half-right ("The two checks are differently
constructed and can disagree... which is why PBO was added rather than treated as redundant")
but then still gates on both passing, which is stricter than "disagree, so weigh both" implies.
Stacking two independently-conservative bars multiplies the overall strictness beyond what
either paper's authors ever evaluated as a pair.

## 3. DSR is specifically unreliable — not just conservative — at this project's sample sizes

With T < 50 observations, the Sharpe ratio estimator's standard error is large enough that DSR
becomes statistically unreliable regardless of the observed value — this project's `MIN_TRADES`
floor is 30, squarely inside that zone (most test-split trade counts across the matrix are in
the 20-90 range). Separately, DSR has documented low statistical power with small samples,
meaning "failing to reject the null is almost guaranteed" even for a real but modest edge — a
genuine false-negative (Type II error) risk, not appropriate caution.

## 4. A concrete implementation gap makes DSR more conservative here than intended

The literature notes that when trial strategies are highly correlated, raw trial count `N` can
overstate the effective number of independent trials — correlation-adjusted effective-trial-
count methods (Marchenko-Pastur, clustering) exist precisely for this. This project's grid
search (`lib/backtest/optimize.ts`, `buildParamGrid`) evaluates many highly correlated
neighboring parameter combinations (e.g. `lookback=100` vs `101`) and `deflatedSharpe.ts`'s
`numTrials` counts each as an independent trial — inflating the expected-max-Sharpe benchmark
beyond the effective independent search width, making DSR harder to clear than it should be.
Not re-litigated or fixed here (a real future improvement), just noted as one more reason 0.95
specifically is a harder bar than the paper's own trial-count assumption anticipates.

## What changed as a result

Rather than replacing the 0.95/0.5 bar outright, this project now uses a two-tier read,
matching the literature's own graded framing instead of collapsing it to one pass/fail line:

- **Confirmed** (unchanged): DSR ≥ 0.95 AND PBO ≤ 0.5 — still the gold-standard bar, still what
  the portfolio allocator (`lib/backtest/portfolio.ts`) allocates real weight to.
- **Probable** (new): DSR ≥ 0.80 AND PBO ≤ 0.6 — literature-supported as "real, borderline
  evidence," surfaced in the UI and included when scanning for candidates, but not
  auto-allocated capital the same way as a confirmed pair.

See `lib/backtest/significance.ts` for the shared classification logic, used by
`app/optimize/page.tsx`'s row highlighting and `lib/backtest/portfolio.ts`.

## Sources
- [Foundations of the Deflated Sharpe Ratio (QuanterLab)](https://quanterlab.com/articles/foundations-dsr)
- [Deflated Sharpe ratio (Wikipedia)](https://en.wikipedia.org/wiki/Deflated_Sharpe_Ratio)
- [The Deflated Sharpe Ratio — Bailey & López de Prado (davidhbailey.com PDF)](https://www.davidhbailey.com/dhbpapers/deflated-sharpe.pdf) / [SSRN 2460551](https://papers.ssrn.com/sol3/papers.cfm?abstract_id=2460551)
- [The Probability of Backtest Overfitting — Bailey, Borwein, López de Prado & Zhu (davidhbailey.com PDF)](https://www.davidhbailey.com/dhbpapers/backtest-prob.pdf) / [SSRN 2326253](https://papers.ssrn.com/sol3/papers.cfm?abstract_id=2326253)
- [Deflated Sharpe Ratio diagnostic docs (ML4Trading)](https://www.ml4trading.io/docs/diagnostic/methods/deflated-sharpe-ratio/)
