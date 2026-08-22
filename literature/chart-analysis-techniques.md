# Chart-analysis techniques not yet tried

All below are single-asset indicators computed from one asset's own candle history — they'd fit the existing `StrategyDefinition`/`generateSignals(candles, params)` interface directly, unlike the [gaps.md](gaps.md) candidates which need new infrastructure.

### MACD
**Worth prototyping — real academic signal, not just practitioner lore.** A comparative RSI-vs-MACD study across ten cryptocurrencies (2020-2022) found MACD real but *less accurate than RSI* at calling turns; separately, MACD as one input feature to a Random Forest classifier on Bitcoin achieved 86% classification accuracy (not a trading Sharpe, and likely benefits from combining indicators). A master's thesis (ETH Zürich, Glücksmann 2019) backtested plain MACD crossover/zero-line signals on BTC 2012-2019 as a baseline. MACD is a trend/momentum signal, not mean-reversion — a different bet than what "RSI beat MACD" implies for the existing rsi-mean-reversion strategy. Reasonable to prototype as a momentum-family alternative to sma-crossover.

### Ichimoku Cloud
**Plausible trend-following edge, but only practitioner backtests found, no peer-reviewed study.** One retail backtest (Coinquant) reports 1.95 profit factor on daily BTC over 8 years, driven by a small number of large trend captures rather than high win rate, with severe intervening drawdowns. Given this codebase already has three trend-following variants that are 2-for-3 losing out-of-sample, an Ichimoku variant is more of the same underlying trend-persistence bet, likely to succeed or fail for the same structural reasons as momentum-breakout.

### ADX / Supertrend (trend-strength filter)
**Interesting mainly as a filter, not a strategy — and the evidence on filters is mixed, not uniformly positive.** One comparative backtest found ADX+EMA filtering *underperformed* standalone EMA crossover in most scenarios: cut trade frequency 70-80% with no corresponding lift in risk-adjusted returns. This complicates the volatility-squeeze-breakout finding in [existing-strategies.md](existing-strategies.md) ("adding ADX raised profit factor 1.15→1.89") — the effect appears asset/regime dependent, not a free win. Worth testing empirically as a signal-quality gate on existing strategies (e.g. only take momentum-breakout signals when ADX > threshold) rather than as a standalone 9th strategy — cheap to test since it's just an added condition in `generateSignals`, but don't assume it helps without checking.

### Fibonacci retracement/extension
**Skip as a standalone signal — no rigorous evidence, and what exists says it's not viable alone.** Multiple sources state plainly there's no scientific basis for crypto respecting Fibonacci ratios; the one quantitative finding of substance is conditional — levels that coincide with independently-identified prior support/resistance perform ~23% better than isolated Fibonacci levels, i.e. the confluence with real support/resistance does the work, not the ratio itself. Not worth building; if pursued at all, only as a confluence filter on a support/resistance signal this codebase doesn't currently compute.

### Candlestick pattern recognition
**Skip — the best available evidence says most patterns don't work in crypto.** A direct study ("Do Candlestick Patterns Work in Cryptocurrency Trading?") found most classic patterns show low/negative success rates, attributed to crypto's higher volatility relative to the equity markets candlestick theory was developed on. Two exceptions (reversed Harami, reversed Kicker) were flagged profitable in isolated studies, but read as cherry-picked from a much larger tested set — the kind of multiple-comparisons result this codebase's own train/val/test discipline exists to catch.

### Volume Profile / Point of Control (POC)
**Mechanically incompatible with this codebase's current data — needs intrabar/tick data it doesn't have.** All sources agree an accurate volume profile requires intrabar or tick-level trade data to bucket volume by price; `lib/data/binance.ts` fetches hourly OHLCV only. A degraded proxy is possible but materially weaker than what the sources describe — a data-pipeline gap, same category as funding-rate arb.

### Parabolic SAR
**Mixed — real evidence, but not as a standalone signal.** An SSRN study (Mesíček) on BTC/USDT hourly and daily found it "requires contextual filters (time-of-day, trend confirmation, volatility regime) to achieve sustainable profitability" — continuous standalone use is unstable, selective/filtered use is "viable and risk-efficient." One practitioner source reports a calibrated buy-only variant reaching Sharpe 1.35. Lines up with the ADX-filter finding above: SAR alone is probably a similar bet to what's already failing (sma-crossover, momentum-breakout). Only worth trying as a trailing-stop mechanism on an existing strategy's exit logic — it's originally a stop-and-reverse indicator, mapping onto `riskExits.ts` more naturally than onto `generateSignals` as an entry signal.

### Stochastic oscillator
**Same failure mode as this codebase's RSI mean-reversion strategy — skip as standalone, low priority.** A mechanical cousin of RSI (overbought/oversold oscillator); no source shows it beats RSI or resolves RSI's documented crypto weakness (see [existing-strategies.md](existing-strategies.md)). Every source recommends combining it with a trend filter rather than using it alone — the same "needs a regime filter this codebase doesn't have" pattern already identified for vwap-reversion and bollinger-mean-reversion.

### Elliott Wave / harmonic patterns
**Skip — theoretically ungrounded and not systematically backtestable as commonly practiced.** Sources are explicit: Elliott Wave suffers from "inherent subjectivity that allows multiple interpretations of identical market data," reported prediction accuracy of 50-72% is only modestly better than a coin flip. The one concrete backtest found (ZigZag + Fibonacci wave proxies on BTC/USDT, 57.4% win rate, 1.82 profit factor, only 47 trades) is flagged by its own source as underpowered, and its authors attribute the edge to "confluence and quality gating, not wave counting" — even the most favorable evidence doesn't credit the theory itself. If a structural/swing-based filter is wanted, a plain ZigZag swing detector without the Elliott Wave labeling apparatus would be the honest version of the idea.

## Summary
Of eight techniques reviewed, only **MACD** has reasonably direct academic backing as a standalone momentum signal worth a prototype. **ADX/Supertrend and Parabolic SAR** are best treated as filters/exit-mechanisms on existing strategies, not new strategies — and the filter evidence itself is mixed. **Ichimoku** is plausible but just more trend-persistence exposure this codebase already has three losing variants of. **Fibonacci, candlestick patterns, and Elliott Wave** have weak-to-negative evidence and shouldn't be built. **Volume Profile** is blocked on missing intrabar data. **Stochastic** is redundant with the already-failing RSI approach.

## Sources
- [A comparative study between RSI and MACD to predict opportunities in cryptocurrency market from 2020 to 2022 (ResearchGate)](https://www.researchgate.net/publication/377921778_a-comparative-study-between-rsi-and-macd-to-predict-opportunities-in-cryptocurrency-market-from-2020-to-2022_1)
- [Bitcoin Price Prediction using Machine Learning and Technical Indicators (ResearchGate)](https://www.researchgate.net/profile/Abdelatif-Hafid/publication/366191879_Bitcoin_Price_Prediction_using_Machine_Learning_and_Technical_Indicators/links/6396f069e42faa7e75b80a27/Bitcoin-Price-Prediction-using-Machine-Learning-and-Technical-Indicators.pdf)
- [Master Thesis: Backtesting of Trading Strategies for Bitcoin (Glücksmann, ETH Zürich)](https://ethz.ch/content/dam/ethz/special-interest/mtec/chair-of-entrepreneurial-risks-dam/documents/dissertation/master%20thesis/Master_Thesis_Gl%C3%BCcksmann_13June2019.pdf)
- [Ichimoku Cloud Strategy on Bitcoin: 8 Years of Backtest Results (Coinquant)](https://www.coinquant.ai/blog/ichimoku-cloud-strategy-on-bitcoin-8-years-of-backtest-results)
- [Triple Supertrend with EMA and ADX strategy backtests (TradeSearcher)](https://tradesearcher.ai/strategies/2429-triple-supertrend-with-ema-and-adx-strategy)
- [ADX Trading Strategy: How to Filter Weak Trends (quant-signals.com)](https://quant-signals.com/adx-trading-strategy/)
- [Fibonacci Retracement Trading Strategy backtest (QuantifiedStrategies)](https://www.quantifiedstrategies.com/fibonacci-trading-strategy/)
- [Candlestick Pattern Recognition in Cryptocurrency Price Time-Series Data Using Rule-Based Data Analysis Methods (MDPI)](https://www.mdpi.com/2079-3197/12/7/132)
- [Do Candlestick Patterns Work in Cryptocurrency Trading? (ResearchGate)](https://www.researchgate.net/publication/355991813_Do_Candlestick_Patterns_Work_in_Cryptocurrency_Trading)
- [Test of the mini-POC Level: A Trading Strategy Based on Volume Profile (ATAS)](https://atas.net/blog/a-trading-strategy-based-on-volume-profile/)
- [An Algorithmic Exploration of Enhanced Volume Profile with Python and Backtrader (PyQuantLab)](https://www.pyquantlab.com/article.php?file=An+Algorithmic+Exploration+of+Enhanced+Volume+Profile+with+Python+and+Backtrader.html)
- [Evaluating the Parabolic SAR Strategy on Bitcoin (Mesíček, SSRN)](https://papers.ssrn.com/sol3/papers.cfm?abstract_id=5598690)
- [Parabolic SAR Backtesting Strategies: The Ultimate Guide (Vestinda)](https://www.vestinda.com/academy/parabolic-sar-backtesting-strategies-the-ultimate-guide)
- [Backtesting Stochastic Oscillator, SMA, and WMA Trading Strategy with Bitcoin (The Trading Muse)](https://thetradingmuse.com/backtesting-stochastic-oscillator-sma-and-wma-trading-strategy-with-bitcoin/)
- [Elliott Wave Backtesting: Can It Be Tested Systematically? (StratBase.ai)](https://stratbase.ai/en/blog/elliott-wave-backtesting)
