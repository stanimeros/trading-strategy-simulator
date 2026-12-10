# Prior art: existing open-source crypto trading bots/frameworks

This project's DSR (`lib/backtest/deflatedSharpe.ts`) and PBO/CSCV (`lib/backtest/pbo.ts`)
significance testing, verified against the source papers earlier this session, raises an
obvious question: is that level of rigor normal in the open-source trading-bot ecosystem, or
is this project unusually careful? Researched the three most-cited open-source frameworks
(Freqtrade, Jesse, Hummingbot) plus general community discussion of backtest-vs-live gaps.

**Verdict: this project's DSR/PBO gating is well ahead of what the popular open-source
ecosystem does by default, and the ecosystem's own bug trackers independently confirm the
exact failure mode (backtest looks great, live doesn't match) that DSR/PBO exist to catch.**
Nothing found suggests a strategy or architecture change — this is a validation of the
project's existing skepticism, not a source of new strategy ideas.

## 1. Overfitting correction: rare to absent in the popular frameworks

- **Freqtrade** ships a full backtesting engine (total return, profit factor, max drawdown,
  Sharpe) and a "Hyperopt" parameter search, with *some* support for walk-forward analysis via
  manual time-based data splitting — but nothing DSR- or PBO-equivalent is built in. No
  multiple-testing correction is applied to Hyperopt's own search process by default; a user
  optimizing dozens of parameter combinations gets a raw best-Sharpe number, exactly the
  uncorrected-multiple-comparisons pattern this project's own `deflatedSharpe.ts` exists to
  correct for.
- **Jesse** is positioned around backtest *precision* (accurate simulation mechanics — fees,
  candle-close fills) rather than statistical significance testing. Precision and significance
  are different concerns; Jesse's strength is the former, not the latter.
- **Hummingbot** is scoped to market-making/liquidity provision, a different problem than this
  project's directional single-asset strategies — not a useful comparison point for DSR/PBO.
- General backtesting-overfitting commentary found alongside these tools states the same thing
  this project already learned the hard way (`literature/README.md`'s round-1-to-round-2 DSR
  correction): "running just three trials is often enough to produce a strategy that looks
  statistically significant but holds no real edge," and a raw Sharpe of 2.0 across 100 tested
  variants can deflate to ~0.5 once corrected — the exact shape of this project's own DSR
  story, just described generically rather than implemented as a reusable check in any of these
  frameworks by default.

## 2. Strategy ideas: nothing new found worth adding

Freqtrade's official strategy examples (`freqtrade/freqtrade-strategies` on GitHub —
Strategy001/004/005 etc.) are indicator-crossover and oscillator-threshold strategies built on
`ta-lib` / the `technical` companion library — the same mechanism family already covered by
this project's SMA Crossover, RSI Mean Reversion, MACD Trend, and Bollinger Mean Reversion.
Community strategy repos (e.g. `nateemma/strategies`) follow the same pattern. **No strategy
mechanism was found across these repos that isn't already represented in this project's 13.**
This is a negative result worth recording: the open-source ecosystem isn't a source of missed
strategy ideas here, just more implementations of the same handful of classic indicators —
consistent with `literature/gaps.md`'s own finding that the genuinely distinct ideas (Supertrend,
Ichimoku, weekly time-series momentum, short-term reversal) came from academic/practitioner
research, not bot-framework code.

## 3. Architecture: nothing to import, one thing to actively avoid

Freqtrade/Jesse's strategy-definition pattern (a class with indicator-population and
buy/sell-signal methods, config-driven ROI/stoploss) is structurally similar in spirit to this
project's `StrategyDefinition.generateSignals(candles, params) => Signal[]` — no architectural
upgrade suggested itself. The one thing worth actively avoiding: none of these frameworks
appear to gate a strategy's "readiness" behind a significance test the way this project's
`app/optimize/page.tsx` `best`-row logic and the README's "works" definition do — a user can run
Hyperopt, get a good-looking Sharpe, and deploy live with no equivalent of this project's
DSR≥0.80 (probable) / DSR≥0.95 (confirmed) gate. That gap in the popular tooling is exactly
what produces the failure mode in point 4 below.

## 4. Reality check: backtest-vs-live gap is a known, recurring community complaint

Freqtrade's own GitHub issue tracker has direct reports of this: [issue #8248](https://github.com/freqtrade/freqtrade/issues/8248)
documents a user whose live profit/loss ratio was "completely different" from backtest results
even after Hyperopt-tuning stoploss/ROI/trailing-stop parameters — with no significance
correction applied anywhere in that tuning loop. Broader community commentary around these
tools states plainly that "backtests assume perfect entries, exits, and fills, while real
markets have slippage, spreads, and volatility spikes that can distort those results," and that
over-tweaking a system to fit historical data "may look great on paper but is often useless in
the future" — describing, without naming it, exactly the overfitting problem DSR/PBO exist to
catch. This is independent, real-world confirmation (not just theoretical literature) that this
project's skeptical-by-default posture — treating a single good backtest as insufficient,
requiring both a distributional check (DSR) and a resampling check (PBO) before calling
anything "confirmed" — is justified by what happens to people using popular tools without that
discipline, not overcautious relative to the ecosystem norm.

## 5. Second pass: github.com/topics/freqtrade-strategies (sorted by stars)

Re-checked prior art directly against the topic page's full top-20 list (not just the
already-known `freqtrade/freqtrade-strategies` repo) to see if anything mechanically distinct
was missed. Most of the list is the same pattern already dismissed in section 2 — Docker/deploy
wrappers (`Ph3nol/FT-Trading-Bot`, `freqstart/freqstart`, `joaorafaelm/freqtrade-heroku`) or
personal collections of the same indicator-crossover strategies (`brookmiles/freqtrade-stuff`,
`TheoBrigitte/freqtrade`, `Foxel05/freqtrade-stuff`, `mikedigriz/freqtrade-strategy-mikedigriz`).
Three looked potentially distinct and were checked directly:

- **`Rikj000/MoniGoMani` (1k stars) — genuinely distinct mechanism, worth recording as a gap.**
  Instead of one indicator triggering a signal, it assigns a *weight* to each of 8 buy/8 sell
  signals (MACD, MFI, Parabolic SAR, SMA golden/death cross, Stochastic, TEMA, VWAP), sums the
  weights of whichever signals are currently active, and fires only once the cumulative weight
  crosses a tunable threshold — a weighted-vote ensemble instead of a single-indicator or
  boolean-AND rule. It also detects Up/Down/Sideways trend regimes first and keeps a
  *separate* weight table per regime, then hyperopts the weights and threshold. This is
  structurally different from both this project's existing single-signal strategies and from
  `gaps.md`'s HMM-regime-switching idea (that gap *routes between whole strategies*; this
  *reweights signal importance within one strategy, conditioned on regime*). Worth adding to
  `gaps.md` as a candidate if the project revisits ensemble/voting mechanisms — but note it's a
  practitioner framework, not backed by an independent backtest source here, so treat any
  performance claims with the same skepticism applied to Supertrend/Ichimoku above.
- **`HeyMrRobot/Freqtrade-Adaptive-Renko-Strategy` (12 stars) and `miwtoo/ft-action-zone`
  (23 stars, CDC-ActionZone) — not verifiable, not recommended yet.** Both repos are thin
  wrappers with no working documentation: the Renko repo's own README explicitly lists backtest
  results and a sample config as "not yet provided" and warns it's "not for live running"; the
  CDC-ActionZone repo has no technical description in-repo or on its linked TradingView source.
  Renko charts (price-only bricks, ignoring time, meant to filter noise) and CDC-ActionZone
  (a dual-EMA zone-coloring system) are real, independently-known TA concepts, but neither claim
  here is independently sourced — would need a proper backtest writeup (like the Supertrend/
  Ichimoku entries in `gaps.md`) before treating as a real candidate, not just a starred repo.
- **`iterativv/NostalgiaForInfinity`** — large, actively maintained, widely used, but its
  strategy logic lives outside the repo's landing page (in versioned `.py` files + external
  docs site) and wasn't fetched here; its popularity is well-established already via
  `keryc/crypto-bot` depending on it, but no new mechanism was confirmed.

**Net effect: one addition to the backlog (MoniGoMani's weighted-signal-ensemble/per-regime
weighting), nothing that changes `README.md`'s round-2 findings or the project's current
priority ordering.**

## Sources
- [freqtrade/freqtrade-strategies (GitHub)](https://github.com/freqtrade/freqtrade-strategies)
- [freqtrade/technical — indicator library companion project (GitHub)](https://github.com/freqtrade/technical)
- [Freqtrade Strategy Customization docs](https://www.freqtrade.io/en/stable/strategy-customization/)
- [Freqtrade Backtesting docs](https://www.freqtrade.io/en/stable/backtesting/)
- [Discrepancy of backtest results with live trades — freqtrade/freqtrade issue #8248](https://github.com/freqtrade/freqtrade/issues/8248)
- [nateemma/strategies (GitHub)](https://github.com/nateemma/strategies)
- [github.com/topics/freqtrade-strategies (sorted by stars)](https://github.com/topics/freqtrade-strategies?o=desc&s=stars)
- [Rikj000/MoniGoMani (GitHub)](https://github.com/Rikj000/MoniGoMani)
- [HeyMrRobot/Freqtrade-Adaptive-Renko-Strategy (GitHub)](https://github.com/HeyMrRobot/Freqtrade-Adaptive-Renko-Strategy)
- [miwtoo/ft-action-zone (GitHub)](https://github.com/miwtoo/ft-action-zone)
- [Trading Bots & Quant Tools 2026 Deep Dive — Lean, Backtrader, Zipline, freqtrade, Hummingbot, NautilusTrader, vectorbt, Jesse](https://www.youngju.dev/blog/culture/2026-05-16-trading-bots-quant-tools-2026-lean-quantconnect-backtrader-zipline-freqtrade-hummingbot-nautilus-vectorbt-deep-dive.en)
- [Overfitting in Backtests: Why Most Strategies Fail Live (Alpha Suite)](https://alpha-suite.org/blog/overfitting-backtesting)
- [Walk-Forward Optimization: Why Most Backtests Fail (PickMyTrade)](https://blog.pickmytrade.trade/walk-forward-optimization-backtesting/)
