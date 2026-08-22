# Ideas backlog — worth pursuing?

Running log of directions considered for this project, with a worth-it verdict and the reasoning/evidence behind it. Update in place as verdicts change.

## Coin universe — 20 assets, correlation is weak diversification

`lib/data/assets.ts`: 1 non-crypto (Gold/PAXG) + 19 crypto (BTC, ETH, BNB, SOL, ADA, DOT, AVAX, ATOM, XRP, LTC, TRX, XLM, BCH, ETC, UNI, LINK, DOGE, SHIB, PEPE).

**Verdict: fine for breadth-of-testing, not a diversified portfolio.** 19/20 share a crypto market-beta factor — correlations run 0.6–0.9 normally and converge toward 1 in drawdowns, exactly when diversification would matter. Real diversification only comes from Gold (PAXG) and the 3 memecoins (higher-beta, more narrative-driven). The other 16 (L1s/DeFi/legacy payment coins) are largely redundant from a correlation standpoint — good for "does the strategy generalize across many liquid pairs," not for "would a portfolio of these actually diversify risk."

**If pursued further:** adding a stablecoin-neutral/cash baseline or a second uncorrelated TradFi proxy would do more for diversification than adding coin #21.

## Strategy set — 4 strategies, 3 are the same idea

`lib/strategies/index.ts`: `intradayMomentum`, `smaCrossover`, `momentumBreakout`, `rsiMeanReversion`.

**Verdict: momentum-heavy, thin diversity.** 3 of 4 are trend/momentum variants; only 1 is mean-reversion. No volatility-targeting, stat-arb/pairs, volume/order-flow, or ML-pattern approach. These will tend to win and lose together in backtests (all bet on trend persistence), which can make walk-forward stability look better than it structurally is.

**If pursued further:** a second mean-reversion variant or a genuinely different-behavior strategy (pairs/stat-arb) would improve the ensemble more than a 5th momentum flavor.

## MiniZinc for parameter optimization

Considered replacing/supplementing `lib/backtest/optimize.ts` (grid search + Variable Neighborhood Search, picked on validation Sharpe, confirmed once on test, with a neighbor-stability spike check) with MiniZinc (constraint-programming/MIP modeling language).

**Verdict: not worth it — wrong tool for this objective.** MiniZinc needs the objective expressed as solvable math (linear/integer expressions, global constraints). The current objective is "run a full backtest simulation, read off Sharpe" — a noisy, non-convex, non-differentiable black box that can't be expressed inside a MiniZinc model. A CP/MIP solver can't call out to the backtest engine as its objective. Grid + VNS is the right family of tool for this and what's there is reasonable.

**Where it could fit instead:** a genuinely combinatorial problem with explicit constraints — e.g. given fixed capital and per-asset position limits, which of the 20 coins × 4 strategies to run simultaneously to maximize portfolio Sharpe subject to max-drawdown/correlation constraints. That's discrete allocation, not backtest simulation — different layer than today's optimizer, only worth it if/when moving toward multi-strategy portfolio construction.

## Reinforcement learning for trading policy

**Verdict: not worth it right now.** Recent (2024–2025) papers show mixed-to-negative results against plain buy-and-hold:
- A PPO-based crypto strategy scored Sharpe 1.23 vs. 1.46 for buy-and-hold — underperformed the naive baseline. ([MDPI](https://www.mdpi.com/2076-3417/15/17/9400))
- A DQN Bitcoin strategy-selector claimed gains, but only on a narrow single-asset window (BTC, 2022–2025). ([Taylor & Francis](https://www.tandfonline.com/doi/full/10.1080/23322039.2025.2594873))
- General pattern across the literature: performance is highly sensitive to reward-function design and transaction-cost modeling, and doesn't reliably beat simple heuristics out-of-sample. ([arXiv 2309.00626](https://arxiv.org/pdf/2309.00626), [arXiv 2511.20678](https://arxiv.org/html/2511.20678v1))

This project's current train/validation/test discipline plus a stability/spike diagnostic is hard to preserve with RL — an opaque policy needs much more out-of-sample data than 20 coins over a few years of crypto history can give, in a non-stationary market where the literature itself can't consistently beat buy-and-hold.

## LSTM / neural-net price prediction

**Verdict: not worth it for this project — the standard failure mode, well documented.**

- LSTMs are prone to overfitting, especially on small/volatile datasets, and are sensitive to random weight initialization — exactly the regime this project's per-asset, few-years-of-data backtests are in. ([MDPI](https://www.mdpi.com/2504-3110/7/2/203), [ResearchGate](https://www.researchgate.net/publication/393149064_crypto_price_prediction_using_lstmxgboost))
- Even in the best-documented case (equities, LSTM 1992–2009), the model showed real outperformance pre-fees (daily return 0.46%, Sharpe 5.8) — but profitability fluctuated around **zero once transaction costs were included**, and the edge was arbitraged away over time. ([arXiv 1902.03125](https://arxiv.org/pdf/1902.03125))
- Most of the published "LSTM beats X" results report prediction-error metrics (RMSE) on next-bar price, not trading P&L after fees/slippage — a smaller RMSE doesn't imply a profitable strategy, and none of the surveyed papers close that gap. ([IEEE](https://ieeexplore.ieee.org/document/10393319/), [MDPI](https://www.mdpi.com/2073-8994/18/1/32))
- Backtest overfitting is a known, separate hazard on top of model overfitting: strategies selected on good in-sample performance routinely fail to generalize, and this project's discipline (train/validation/test + stability check) exists specifically to catch that — an LSTM adds a second, larger layer of overfitting risk (model weights) on top of the existing one (strategy params). ([arXiv 2209.04895](https://arxiv.org/pdf/2209.04895))

**Bottom line:** the honest evidence is that LSTM/NN price prediction looks great pre-cost and evaporates post-cost, on data far larger than what's available here (20 coins, a few years). Given this project already fights overfitting carefully with grid+VNS and explicit train/val/test splits, adding a NN layer trades a transparent, inspectable search for a much harder-to-validate model with a published track record of not surviving contact with fees. Skip it unless a specific edge case makes prediction (not policy) genuinely necessary — and even then, budget for a real out-of-sample, after-fees evaluation before trusting any RMSE improvement.

Sources:
- [Cryptocurrency Futures Portfolio Trading System Using RL (MDPI)](https://www.mdpi.com/2076-3417/15/17/9400)
- [RL Bitcoin Trading Strategy Selection via DQN](https://www.tandfonline.com/doi/full/10.1080/23322039.2025.2594873)
- [Ensemble Deep RL for Automated Crypto Trading](https://arxiv.org/pdf/2309.00626)
- [RL Crypto Portfolio Management: SAC & DDPG](https://arxiv.org/html/2511.20678v1)
- [Forecasting Crypto Prices with LSTM/GRU/Bi-LSTM (MDPI)](https://www.mdpi.com/2504-3110/7/2/203)
- [Crypto Price Prediction using LSTM+XGBoost](https://www.researchgate.net/publication/393149064_crypto_price_prediction_using_lstmxgboost)
- [Deep learning with LSTM for financial market predictions (arXiv 1902.03125)](https://arxiv.org/pdf/1902.03125)
- [Crypto Price Prediction with LSTM/Transformer, Momentum & Volatility Indicators (IEEE)](https://ieeexplore.ieee.org/document/10393319/)
- [From LSTM to GPT-2: Architectures for Crypto Forecasting (MDPI)](https://www.mdpi.com/2073-8994/18/1/32)
- [Backtesting Trading Strategies with GAN To Avoid Overfitting](https://arxiv.org/pdf/2209.04895)
