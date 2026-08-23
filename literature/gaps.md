# Gaps — techniques not in the current strategy set at all

### Supertrend and Ichimoku Cloud — closed, implemented
**Was a gap, now `lib/strategies/supertrend.ts` and `lib/strategies/ichimoku.ts`.** Researched
as candidates mechanically distinct from the 11 already implemented. Supertrend (ATR-trailing
band, flips above/below price) has a real BTC-specific backtest ([Boring Edge](https://boringedge.com/bitcoin-supertrend-strategy-backtest/)):
33.0% CAGR vs. buy-and-hold's 37.6%, but max drawdown -61.5% vs. -83.2% and only 49.5%
time-in-market — meaningfully better capital protection than pure buy-and-hold, a different
risk profile than this codebase's existing trend strategies. Ichimoku Cloud (5-line
tenkan/kijun/senkou-span system) is the most mechanically distinct addition — no other
multi-line confirmation system exists in the set — with a practitioner 8-year BTC backtest
showing +182% total return on just 12 trades / 22% time-in-market ([Coinquant](https://www.coinquant.ai/blog/ichimoku-cloud-strategy-on-bitcoin-8-years-of-backtest-results)),
low enough trade frequency to plausibly survive realistic fees the way several higher-frequency
strategies here didn't. Both sourced from practitioner backtests, not peer-reviewed papers —
treat their empirical claims with the same skepticism as the original 8's "849.8% ROI" SMA
claim until re-verified against this project's own DSR/PBO machinery.

**ADX/DI trend-strength gate — still a gap, better as a filter than a standalone strategy.**
Mixed evidence: some sources report ADX filtering meaningfully improves trend-strategy Sharpe by
excluding ranging-market whipsaws, but `chart-analysis-techniques.md` already flags a
counter-example where ADX filtering *hurt* elsewhere. Not implemented as its own strategy —
better scoped as an optional gate parameter on an existing trend strategy (momentum-breakout or
weekly-momentum) and tested empirically, not assumed to help.

**Not recommended: day-of-week/weekend seasonality.** Recent evidence is skeptical — one 2024+
study found any day-of-week effect concentrated entirely in a narrow Sunday 23:00-00:00 UTC
window that vanishes once intraday fixed effects are controlled for, and a separate paper found
Bitcoin's historical Monday effect didn't persist past 2015.

### Statistical arbitrage / pairs trading (cointegration)
**Strong literature support, but doesn't fit this codebase's architecture without material new infrastructure.** Real academic backing: an arXiv paper (*Evaluation of Dynamic Cointegration-Based Pairs Trading*) and an Erasmus thesis (*Pairs Trading in the Cryptocurrency Market*) both use Engle-Granger/Johansen cointegration on crypto pairs. Cited results (internally consistent across sources, not independently verified): Sharpe 1.58-2.45, low beta (0.09-0.18) — genuinely market-neutral, a structurally different risk profile than anything in the current set (100% single-asset directional). **Why it's a real gap, not "just add a 9th strategy":** the `StrategyDefinition` interface, engine, and optimizer are all built around one asset's own candle history (`generateSignals(candles, params)`); pairs trading needs two correlated price series, a rolling cointegration/spread test, and simultaneous long+short execution — none of which exists. Worth it only if/when the project moves toward genuinely multi-asset strategies.

### Funding-rate / basis arbitrage (delta-neutral)
**Real, well-documented edge, but entirely inapplicable to this codebase as built.** A high-frequency study (35.7M one-minute observations, 26 exchanges) found ~17% of observations show ≥20bps arbitrage spread, but only 40% of top opportunities remain profitable after costs and reversals — thinner than marketing claims, though real. **Hard blocker:** requires simultaneous spot + perpetual futures positions and funding-rate data — this codebase has neither perpetual futures execution nor funding-rate ingestion (only spot OHLCV via `lib/data/binance.ts`). A new asset class and data pipeline, not a parameter change.

### Meta-labeling (López de Prado triple-barrier + ML filter)
**Best-fitting gap candidate on paper — implemented and tested against Momentum Breakout, and the empirical result is a mild loss-mitigation effect, not a breakthrough.** A classifier that doesn't predict direction but estimates P(the primary rule-based signal hits profit target before stop-loss) — a layer *on top of* an existing rule-based signal, which is what all 8 strategies already are. The triple-barrier method maps cleanly onto the existing `applyTrailingRiskExits` structure (`lib/metaLabel/tripleBarrier.ts` labels each real entry by which barrier it hit first). The one ML technique here that doesn't fight the project's overfitting-averse discipline — it adds one more model to validate on the same held-out test split, rather than replacing the strategy with an opaque policy (correctly rejected for RL/LSTM previously).

**Implementation notes (`lib/metaLabel/`):** hand-rolled logistic regression (no ML dependency added, matching this codebase's style — `lib/backtest/deflatedSharpe.ts` similarly hand-rolls its own stats), 3 simple interpretable features (recent volatility, trend position, breakout strength — `lib/metaLabel/features.ts`), threshold picked on the validation split by keep-top-N% quantiles of the model's own predicted probabilities (not fixed absolute cutoffs — an early version used a fixed 0.45-0.65 grid and it silently rejected every single BTC entry, because a real base win rate under 50% means well-calibrated probabilities can cluster entirely below any fixed cutoff in that range). Also required a minimum count of *both* classes in the training labels, not just a total count — one asset (XAU) had **zero** winning entries in its 50 labeled training trades, which produces a degenerate classifier that still "trains" without error but has learned nothing.

**Result across all 20 assets** (Momentum Breakout's already-optimized params, test-split Sharpe before vs. after the filter): 4 assets had too little labeled data to train at all (XAU, PEPE, SUI, ARB — momentum-breakout trades infrequently at this schema's now-wide `maxHoldHours`, so even a full train split can yield under 30 real entries). Of the 16 with enough data: 6 improved (XRP, ADA, LTC, LINK, DOT, SOL) but all were already solidly negative and **stayed negative** after filtering — the effect was cutting losses, not creating edge. 3 got worse (ETH, AVAX, FET). 7 — including both of the strategy's actual standouts, BTC and UNI — had validation prefer *not filtering at all*, meaning the classifier found nothing in its 3 features that reliably separated better entries from worse ones for the assets that already had a real signal.

**Verdict: the mechanism is sound and worth keeping in the toolkit, but 3 simple features and per-asset independent training aren't enough to improve on an already-working signal, only to trim losses on failing ones.** Reasonable next steps if pursued further: richer features (e.g. multi-timeframe trend confirmation, an ADX-style trend-strength feature per `chart-analysis-techniques.md`), or pooling training data across assets rather than fitting one classifier per asset (BTC's 66 and UNI's 46 labeled examples are a thin basis for a 3-parameter logistic fit) — but neither is justified without first seeing whether the smaller, cheaper interventions elsewhere in this project (wider Momentum Breakout search, per-asset investigation) are exhausted.

### Regime detection (HMM) to switch between existing strategies
**Second-best-fitting gap candidate, moderate new infrastructure, clear literature support — but weaker sourcing and currently premature.** Multiple sources describe HMMs classifying trending/ranging/high-volatility regimes and routing capital to the strategy family suited to each. This project already has both families (trend: sma-crossover, momentum-breakout, intraday-momentum; reversion: rsi, bollinger, vwap), so a regime switcher is a meta-layer over strategies that already exist. **Caveat:** every source found (QuantifiedStrategies, LuxAlgo, Medium, QuantStart) is practitioner-grade, not peer-reviewed. Worth prototyping only after confirming the underlying per-regime strategies have genuine edges to switch between — given 6 of 8 are net negative out-of-sample, an HMM router built on top today would just be routing between mostly-losing options.

### Weighted-signal ensemble with per-regime weighting (MoniGoMani-style)
**Structurally distinct from every strategy in the current set, but not worth building yet — parameter count works against DSR/PBO at a time when a much simpler search is already showing overfitting.** Sourced from `Rikj000/MoniGoMani` (github-prior-art.md §5), a Freqtrade community framework: instead of one indicator triggering a signal, it assigns a tunable weight to each of 8 buy/8 sell signals (MACD, MFI, Parabolic SAR, SMA golden/death cross, Stochastic, TEMA, VWAP), sums the weights of whichever are currently active, and fires only once the cumulative weight crosses a tunable threshold — a weighted-vote ensemble, not a single-indicator or boolean-AND rule. It also detects Up/Down/Sideways regimes first and keeps a *separate* weight table per regime, then hyperopts weights + threshold per regime. This differs from the HMM-regime-switching gap above: that one *routes between whole strategies*; this one *reweights signal importance within a single strategy, conditioned on regime*. **Why it's premature:** 8 weights × 3 regimes × a threshold is a much larger search space than momentum-breakout's current few-parameter grid, and that smaller grid already carries a mean PBO of 0.83 (`README.md`) — more free parameters make DSR/PBO harder to clear, not easier, unless the extra flexibility buys a correspondingly larger genuine edge (unverified: this is a practitioner framework, no independent backtest source). Worth prototyping only after the project's cheaper, already-identified next steps (widen momentum-breakout further, chase the SOL/UNI/SHIB near-misses, pool meta-labeling training data across assets) are exhausted.

## Sources
- [Evaluation of Dynamic Cointegration-Based Pairs Trading (arXiv)](https://arxiv.org/pdf/2109.10662/1000)
- [Pairs Trading in the Cryptocurrency Market: An Empirical study (Erasmus thesis repository)](https://thesis.eur.nl/pub/67552/Thesis-Pairs-trading-.pdf)
- [Statistical Arbitrage Strategies Using Cointegration Analysis in Cryptocurrency Markets (IJSRA)](https://ijsra.net/content/statistical-arbitrage-strategies-using-cointegration-analysis-cryptocurrency-markets)
- [Copula-based trading of cointegrated cryptocurrency pairs (Financial Innovation / Springer)](https://link.springer.com/article/10.1186/s40854-024-00702-7)
- [Designing funding rates for perpetual futures in cryptocurrency markets (MDPI)](https://www.mdpi.com/2227-7390/14/2/346)
- [Exploring risk and return profiles of funding rate arbitrage on CEX and DEX (ScienceDirect)](https://www.sciencedirect.com/science/article/pii/S2096720925000818)
- [The Triple Barrier Labeling of Marco López de Prado (Quantreo)](https://www.newsletter.quantreo.com/p/the-triple-barrier-labeling-of-marco)
- [Does Meta Labeling Add to Signal Efficacy? (Hudson & Thames)](https://hudsonthames.org/does-meta-labeling-add-to-signal-efficacy-triple-barrier-method/)
- [Market Regime Detection using Hidden Markov Models in QSTrader (QuantStart)](https://www.quantstart.com/articles/market-regime-detection-using-hidden-markov-models-in-qstrader/)
- [Hidden Markov Model Market Regimes (QuantifiedStrategies)](https://www.quantifiedstrategies.com/hidden-markov-model-market-regimes-how-hmm-detects-market-regimes-in-trading-strategies/)
- [Bitcoin Supertrend Strategy Backtest (Boring Edge)](https://boringedge.com/bitcoin-supertrend-strategy-backtest/)
- [The Supertrend Indicator Backtested (Quantified Strategies)](https://quantifiedstrategies.substack.com/p/supertrend-indicator)
- [ADX Trading Strategy: How to Filter Weak Trends (quant-signals.com)](https://quant-signals.com/adx-trading-strategy/)
- [ADX Indicator in Crypto Trading (BingX Academy)](https://bingx.com/en/learn/how-to-use-adx-indicator-in-crypto-trading)
- [Ichimoku Cloud Strategy on Bitcoin: 8 Years of Backtest Results (Coinquant)](https://www.coinquant.ai/blog/ichimoku-cloud-strategy-on-bitcoin-8-years-of-backtest-results)
- [Are Day-of-the-Week Effects in Cryptocurrencies Real? (mlquants)](https://mlquants.substack.com/p/are-day-of-the-week-effects-in-cryptocurrencies)
- [Bitcoin's Weekend Effect: Returns, Volatility, and Volume 2014-2024 (ResearchGate)](https://www.researchgate.net/publication/396418897_Bitcoin's_Weekend_Effect_Returns_Volatility_and_Volume_2014-2024)
- [Rikj000/MoniGoMani (GitHub)](https://github.com/Rikj000/MoniGoMani)
