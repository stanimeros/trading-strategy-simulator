# Existing strategies vs. literature

See [README.md](README.md) for architecture and the internal evidence table these verdicts are read against.

### Intraday Momentum
**Best-supported strategy, and the internal numbers agree.** Matches a real published finding: *Bitcoin intraday time-series momentum* (Reading, 2021) — intraday momentum profitability in BTC on half-hourly data, surviving fees, strongest during down-markets. A companion strand documents intraday predictability as *both* momentum and reversal, explaining why the edge is real but thin (mean Sharpe 0.02): a genuine but small effect, not a robust one. It still barely breaks even here because the codebase's version has no leverage and eats the same 10%/20% stop/TP as everything else.

### VWAP Reversion
**Plausible mechanism, no strong academic backing — practitioner material only.** "Fade extension from VWAP, target reversion" is standard intraday theory, but sources found were trading blogs, not peer-reviewed. One practitioner claim: without a trend/regime filter (ADX, session timing), win rate drops from 55-65% to ~45% — "reversion fails badly on trend days." Matches this codebase exactly: no regime filter exists, and the near-zero mean Sharpe (0.01) is consistent with edge cancelled out by unfiltered trend days.

### Bollinger Band Mean Reversion
**Literature says it needs a regime filter this codebase doesn't have — and the numbers show it.** One SSRN paper (Efe Arda, *Bollinger Bands under Varying Market Regimes: Breakout and Mean-Reversion in BTC/USDT*) studies exactly this dichotomy. Consistent with the general mean-reversion finding here: crypto trends persistently enough that naive reversion averages into ongoing moves. Second-worst mean Sharpe (-0.89) — squarely the predicted failure mode.

### RSI Mean Reversion
**Literature is split on RSI as reversion vs. momentum signal — this codebase's poor result (-0.77) sides with the negative case.** QuantifiedStrategies: "RSI as a momentum indicator shows real promise in crypto, but the traditional mean-reversion approach... doesn't work on Bitcoin and cryptos" — a direct hit against this strategy's premise. Countervailing anecdotal backtests (74-84% win rate) read as cherry-picked single-run claims that don't survive out-of-sample testing.

A head-to-head RSI-vs-MACD study found RSI the *more* accurate of the two at calling turns in crypto — so the RSI signal itself isn't inherently weak; it's specifically this codebase's *mean-reversion* framing that the literature argues against. RSI-as-momentum (matching direction, not fading it) is the more literature-supported use and isn't implemented here — a possible reframe, not a reason to add a 9th strategy.

### SMA Crossover
**Works in academic backtests before costs; degrades badly after realistic frictions — matches this codebase's -0.81.** A 2020 study found 14-18% excess return over buy-and-hold for Dash (2016-18) but not for a 10-coin portfolio — asset-specific, not general. A separate ETH backtest claiming 849.8% ROI vs 12% buy-and-hold almost certainly excludes transaction costs; the literature explicitly flags that these studies "outperform... when excluding costs" and "once you do [walk-forward/out-of-sample testing], the results are usually less impressive." The clearest literature confirmation of what this project's own train/val/test discipline already found independently.

### Momentum Breakout (Donchian-style N-period high/low)
**Genuinely crypto-favorable mechanism in the literature, yet the worst-performing strategy here (-1.14, 5% of assets positive) — a real anomaly.** Crypto trends persist for weeks/months (BTC/ETH/SOL "routinely running 30-50% before the exit signal triggers"), and one quant study found an optimal ~43-hour lookback with profit factor 1.04. This codebase's lookback is far shorter (default 6h, range 2-24h) with a 12-48h max hold. **Strongest actionable lead: widen the lookback range (e.g. to 100-200h) and re-run the optimizer** to test whether the poor result is a strategy flaw or a search-space-too-narrow problem. (See also [portfolio-angle.md](portfolio-angle.md) — the per-asset average may also be hiding a narrow real edge.)

### OBV Volume-Flow Trend
**Weakest evidentiary support of the eight — almost no peer-reviewed literature, and it underperforms too (-0.45).** Every source was a trading-education site; no academic paper evaluates OBV standalone. Universal caveat: "OBV is less effective in ranging markets" and "should not be used in isolation" — exactly this codebase's setup (crossover alone, no price-trend confirmation).

### Volatility Squeeze Breakout
**Best-matched mechanism to real backtest data among the volatility strategies, but still net negative (-0.75).** Practitioner backtests found squeeze breakouts profitable in 58% of runs, with crypto (BTC/ETH) the best-performing asset class. Sources note confirmation filters help: RSI<30 lifted one study's profit factor 1.15→1.52, ADX to 1.89. This codebase has no such confirmation (squeeze + breakout only) — a candidate explanation for underperformance.

*Caveat:* a separate comparative backtest found ADX filtering *underperformed* unfiltered EMA crossover elsewhere, cutting trade frequency 70-80% with no matching lift in risk-adjusted returns. The "adding ADX helps" claim above isn't universal — treat it as a hypothesis to test on this strategy specifically, not an assumed fix. (More on this in [chart-analysis-techniques.md](chart-analysis-techniques.md).)

## Sources
- [Bitcoin intraday time series momentum (ResearchGate)](https://www.researchgate.net/publication/355603160_Bitcoin_intraday_time_series_momentum)
- [Bitcoin Intraday Time-Series Momentum (accepted manuscript, Reading)](https://centaur.reading.ac.uk/100181/3/21Sep2021Bitcoin%20Intraday%20Time-Series%20Momentum.R2.pdf)
- [Intraday return predictability in cryptocurrency markets: momentum, reversal, or both (ScienceDirect)](https://www.sciencedirect.com/science/article/abs/pii/S1062940822000833)
- [Time Series Momentum Trading Strategy for Cryptocurrencies (Springer)](https://link.springer.com/chapter/10.1007/978-981-99-6441-3_17)
- [Dynamic time series momentum of cryptocurrencies (ScienceDirect)](https://www.sciencedirect.com/science/article/abs/pii/S1062940821000590)
- [Bollinger Bands under Varying Market Regimes: Breakout and Mean-Reversion in BTC/USDT (SSRN, Efe Arda)](https://papers.ssrn.com/sol3/papers.cfm?abstract_id=5775962)
- [Short Term Trading Models — Mean Reversion Trading Strategies and the Black Swan Events (SSRN)](https://papers.ssrn.com/sol3/Delivery.cfm/SSRN_ID3538891_code3996485.pdf?abstractid=3538891&mirid=1)
- [Bitcoin RSI Trading Strategy backtest (QuantifiedStrategies)](https://www.quantifiedstrategies.com/bitcoin-rsi-trading-strategy/)
- [A comparative study between RSI and MACD to predict opportunities in cryptocurrency market from 2020 to 2022 (ResearchGate)](https://www.researchgate.net/publication/377921778_a-comparative-study-between-rsi-and-macd-to-predict-opportunities-in-cryptocurrency-market-from-2020-to-2022_1)
- [Bitcoin Financial Forecasting: Impact of Moving Average Strategies (ResearchGate)](https://www.researchgate.net/publication/389395534_Bitcoin_Financial_Forecasting_Analyzing_the_Impact_of_Moving_Average_Strategies_on_Trading_Performance)
- [Testing moving average trading strategies on ETFs (ScienceDirect)](https://www.sciencedirect.com/science/article/abs/pii/S0927539819300830)
- [Testing a price breakout strategy using Donchian Channels (Academia.edu)](https://www.academia.edu/68475740/Testing_a_price_breakout_strategy_using_Donchian_Channels)
- [Donchian Channel Breakout Strategy: A Quantitative Trading Approach (report PDF)](https://ethan.science/Resources/Donchian_Project_Report.pdf)
- [Bollinger Band Squeeze Strategy backtest (QuantifiedStrategies)](https://www.quantifiedstrategies.com/bollinger-band-squeeze-strategy/)
