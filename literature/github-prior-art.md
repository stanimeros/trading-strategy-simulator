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
`app/optimize/page.tsx` `best`-row logic and `GOAL.md`'s "works" definition do — a user can run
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

## Sources
- [freqtrade/freqtrade-strategies (GitHub)](https://github.com/freqtrade/freqtrade-strategies)
- [freqtrade/technical — indicator library companion project (GitHub)](https://github.com/freqtrade/technical)
- [Freqtrade Strategy Customization docs](https://www.freqtrade.io/en/stable/strategy-customization/)
- [Freqtrade Backtesting docs](https://www.freqtrade.io/en/stable/backtesting/)
- [Discrepancy of backtest results with live trades — freqtrade/freqtrade issue #8248](https://github.com/freqtrade/freqtrade/issues/8248)
- [nateemma/strategies (GitHub)](https://github.com/nateemma/strategies)
- [Trading Bots & Quant Tools 2026 Deep Dive — Lean, Backtrader, Zipline, freqtrade, Hummingbot, NautilusTrader, vectorbt, Jesse](https://www.youngju.dev/blog/culture/2026-05-16-trading-bots-quant-tools-2026-lean-quantconnect-backtrader-zipline-freqtrade-hummingbot-nautilus-vectorbt-deep-dive.en)
- [Overfitting in Backtests: Why Most Strategies Fail Live (Alpha Suite)](https://alpha-suite.org/blog/overfitting-backtesting)
- [Walk-Forward Optimization: Why Most Backtests Fail (PickMyTrade)](https://blog.pickmytrade.trade/walk-forward-optimization-backtesting/)
