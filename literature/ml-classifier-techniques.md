# Pretrained/off-the-shelf ML classifiers (HuggingFace and similar)

See [gaps.md](gaps.md) for the meta-labeling result this file builds on — that's the one ML technique
already implemented and empirically tested (`lib/metaLabel/`, hand-rolled 3-feature logistic regression,
tested against Momentum Breakout across all 20 assets: modest loss-mitigation on some, no help on the
two real winners BTC/UNI, 4 assets too data-thin to train). This file asks a narrower question: is there
a pretrained model on HuggingFace (or an equivalent off-the-shelf foundation model) that could plausibly
do better, either as a richer meta-label filter, a standalone buy/hold/sell classifier, or a regime
detector — and is prototyping one worth this project's time right now.

**Short answer up front: no, not at this stage.** The literature is consistently negative or marginal on
exactly the failure modes this project already cares about — out-of-sample decay and cost erosion — and
the HuggingFace listings that look purpose-built for this (buy/sell/hold classifiers, crypto-specific
transformers) are marketplace-grade, not peer-reviewed, with no independently verified backtest. Details
below, organized by the four questions asked.

## 1. What's actually on HuggingFace

**Financial sentiment models (real, but general-finance not crypto-native):**
- `ProsusAI/finbert` — BERT fine-tuned on the Financial PhraseBank, the closest thing to a credible,
  citable base model in this space. Widely used as a component in academic sentiment-trading papers, but
  it's a sentence-level positive/negative/neutral sentiment classifier, not a buy/sell/hold predictor —
  any trading signal built from it is a downstream strategy layered on top, with its own separate
  evaluation burden.
- `kk08/CryptoBERT` — FinBERT fine-tuned further on crypto social-media posts for pos/neg/neutral
  sentiment. No published backtest results on the model card; provenance is "fine-tuned on a Twitter/social
  corpus," not evaluated against price action. Useful as a sentiment feature source, unverified as an edge.

**Crypto-specific "trading" models (marketplace listings, not credible evaluation):**
- `agarkovv/CryptoTrader-LM` — LoRA-tuned Ministral-8B for a buy/sell/hold decision from BTC/ETH news +
  price, built for the FinNLP@COLING-2025 shared task. This is the most legitimate of the crypto-specific
  listings (a real academic competition backs it), but competition leaderboards optimize accuracy/return on
  a fixed, likely short, evaluation window — not the walk-forward, cost-inclusive, significance-corrected
  standard this project holds itself to. Treat any reported numbers as upper-bound / in-sample-flavored
  until independently re-tested.
- `cloudqi/crypto_trading_insights`, `JonusNattapong/xauusd-trading-ai-smc-v2`, and similar — model cards
  describe LSTM/transformer pipelines producing buy/sell/hold scores with no linked paper, no out-of-sample
  test, no cost model, no significance testing. These are hobbyist/marketing listings — the HuggingFace
  equivalent of the "849.8% ROI vs. buy-and-hold" SMA-crossover claim this project's own
  `existing-strategies.md` already flagged and found didn't survive costs. Same pattern, no reason to
  expect a different outcome.

**Time-series foundation models (real research direction, but evidence is currently negative for finance):**
- Chronos (Amazon), TimesFM (Google), Moirai (Salesforce) — genuine, well-published pretrained forecasters
  (T5-style tokenized regression, decoder-only transformer, masked-reconstruction encoder respectively),
  trained on ~10^11-10^10-scale general time-series points, not finance-specific.
- The most directly relevant paper, *Re(Visiting) Time Series Foundation Models in Finance* (Rahimikia,
  Ni, Wang, arXiv 2511.18578), is the first large-scale empirical study of exactly this question across
  global daily-return data. Its finding: **off-the-shelf pretrained TSFMs perform poorly in both zero-shot
  and fine-tuning settings**; models pretrained *from scratch* on financial data outperform them. This is
  close to a direct answer to "would a pretrained HF time-series model help here" — the paper's own
  answer is no, domain shift from general-time-series pretraining to financial returns is large enough
  that the pretraining doesn't transfer, and fine-tuning doesn't fully close the gap either.
- A second benchmarking paper (MDPI, *Benchmarking Foundation Models for Time-Series Forecasting*) reports
  the same pattern in a different framing: zero-shot TSFM forecasts of daily excess returns underperform
  ordinary gradient-boosted trees (CatBoost/LightGBM) — a much cheaper, much more interpretable baseline
  that is closer in spirit to this project's existing rule-based strategies than a multi-hundred-million-
  parameter transformer.

## 2. What the academic literature says about ML classifiers for crypto specifically

The pattern across every rigorous (cost-aware, out-of-sample, walk-forward) study found is consistent
with this project's own prior experience (SMA Crossover, Intraday Momentum, VWAP Reversion all looked
fine before realistic costs and collapsed after):

- **A Comprehensive Analysis of ML Models for Algorithmic Trading of Bitcoin** (arXiv 2407.18334) — the
  broadest single study, 41 models (21 classifiers, 20 regressors) evaluated with both ML metrics and
  trading metrics across backtest, forward-test, and live phases. Random Forest and SGD were the relative
  standouts, but the paper's honest framing (comparing 41 approaches and reporting which ones survive
  forward testing) is itself evidence that most classifiers here don't generalize — a "best of 41" result
  is exactly the kind of unadjusted multiple-comparisons finding this project's own DSR machinery exists
  to correct for. No DSR-equivalent correction is applied in the paper.
- **Machine Learning-Based Bitcoin Trading Under Transaction Costs: Evidence From Walk-Forward Forecasting**
  (arXiv 2606.00060) — closest methodological analog to this project: ~70k hourly BTC-USDT observations,
  XGBoost/LSTM/iTransformer, 27-fold walk-forward, explicit transaction-cost modeling. Result: **naive
  sign-based ML strategies failed once 10bps costs were imposed** — the same cost-erosion pattern this
  project found with SMA Crossover and Intraday Momentum. Profitability was only restored with a
  cost-aware execution filter (only trade when predicted magnitude clears the cost threshold) — a
  reasonable idea, but a rule bolted onto the model output, not evidence the classifier itself has edge.
  Best surviving config: long-only XGBoost, Sharpe just above 1 — respectable, but XGBoost on engineered
  features, not a pretrained deep model, and still nowhere near a DSR-type significance bar.
- **Predictive Extrema, Unprofitable Policies: An AI-Assisted Audit of Candle-Based Binance Spot Timing
  Models** (arXiv 2607.19453) — a negative-result paper in almost the exact register of this project's own
  `existing-strategies.md`. Explicitly framed as a "simulation-only negative empirical study" auditing
  whether candle-based ML models beat costed baselines on Binance spot; its strongest later-period result
  is a straightforwardly bad one (a fixed ten-pair selector *lost* 6.72% over 19 cycles at an assumed
  31bps cost, 3 wins vs. 16 losses). Worth citing here mainly as independent confirmation that this
  project's skepticism about ML-generated crypto timing signals is the mainstream honest finding, not an
  outlier.
- **FinBERT-based sentiment strategies** — genuinely mixed, and cost-sensitive in exactly the way this
  project already expects. One FX/rates study reported strong post-cost Sharpe (4.65-5.87), but another
  reported returns dropping 11.35% → 3.88% and Sharpe 1.24 → 0.42 once transaction costs were included —
  a ~66% degradation, the same order of magnitude as this project's own realistic-slippage pass turning
  Intraday Momentum and VWAP Reversion from marginally-positive to negative. A crypto-specific
  FinBERT-BiLSTM study reported sentiment timing (previous-day vs. same-day) mattered more than the
  sentiment signal itself — a fragility flag, not a robustness one. No sentiment study found tests
  significance-corrected out-of-sample performance the way this project's DSR does.
- **Backtesting Sentiment Signals for Trading: Evaluating the Viability of Alpha Generation from Sentiment
  Analysis** (arXiv 2507.03350) — directly tests whether sentiment-derived signals (including a FinBERT
  variant) beat buy-and-hold. Result: **plain buy-and-hold beat both a DualGCN and a FinBERT approach**;
  only a heavier RoBERTa+Transformer combination won on risk-adjusted metrics, and even then the paper
  flags in-sample Sharpe (3.1) meaningfully exceeding out-of-sample Sharpe (1.9), a ~40% haircut — again,
  the same shape of result this project has already learned to expect and correct for.

**Overall read:** across every source found, ML classifiers for crypto price/signal prediction show the
identical fragility pattern this project's own SMA Crossover section documents — promising pre-cost or
in-sample numbers that shrink or invert once realistic costs and true out-of-sample splits are applied.
Nothing found clears a bar comparable to this project's DSR ≥ 0.95, and no source applies a
multiple-testing correction as rigorous as this project's own.

## 3. Could a pretrained HF model beat the existing 3-feature logistic regression meta-labeler?

Three possible uses, assessed separately:

**(a) As a new primary strategy generating its own buy/hold/sell signals.** Weakest fit and weakest
evidence. This would reintroduce exactly the opaque-policy problem the project has "correctly rejected"
before for RL/LSTM (per the task brief) — a multi-hundred-million-parameter transformer is not more
interpretable than an LSTM, and the TSFM evidence above says pretrained-general-domain models specifically
underperform domain-specific-from-scratch models on financial returns. Not recommended.

**(b) As a richer meta-label filter, replacing the 3-feature logistic regression.** The most defensible
use in principle — it stays within the "thin ML layer on top of a rule-based signal" pattern gaps.md
already validated as not fighting the project's overfitting-averse discipline. But the existing result is
the load-bearing fact here: the 3-feature logistic regression already found *nothing* useful to filter on
BTC and UNI (the two assets that actually work), and gaps.md's own diagnosis is that richer features or
pooled training data are the plausible next steps — not necessarily a bigger model. A pretrained embedding
model (e.g., feeding OHLCV-derived text descriptions through FinBERT, or embeddings from a TSFM) swapped
in as a feature extractor is a bigger bet with far more parameters relative to BTC's 66 and UNI's 46
labeled training examples — moving from a 3-parameter logistic fit to something with orders of magnitude
more capacity, on the same tiny label count, is a much easier way to overfit, not a more robust one.
Section 2's evidence (in-sample-to-out-of-sample Sharpe haircuts of 30-66% across sentiment/ML studies) is
consistent with this: added capacity without added *relevant* data tends to hurt, not help, out-of-sample.

**(c) As a regime detector (e.g., feeding a TSFM's learned representation into a trending/ranging
classifier, an alternative to the HMM approach gaps.md already flagged as premature).** Interesting but
strictly worse-timed than the already-flagged HMM option: gaps.md's own verdict on regime detection is
that it's premature given 6 of 8 strategies are net negative out-of-sample — routing between mostly-losing
strategies. A pretrained-model-based regime detector doesn't change that math, and adds a much heavier,
less interpretable dependency than an HMM for a problem the project has already deprioritized.

## 4. Practical/engineering concerns

- **Domain shift.** Every general-purpose model surveyed (FinBERT, Chronos, TimesFM, Moirai) is pretrained
  on stocks/general macro series or generic time series, not crypto specifically. The one paper that tests
  this directly (arXiv 2511.18578) found pretrained TSFMs transfer poorly even *within* finance (general
  financial pretraining → daily excess returns), so the crypto-specific domain gap on top of that is
  likely to compound, not be a footnote.
- **Data volume mismatch.** This project's existing meta-labeler already hit a data floor at the level of
  a 3-parameter logistic regression — under 30 labeled examples on 4 assets, 46-66 on the two that
  matter. A HuggingFace transformer, even fine-tuned with LoRA (which reduces trainable parameters to the
  tens-of-thousands range per the small-dataset fine-tuning literature), is still many orders of magnitude
  more parameters than 3-4. LoRA is a genuine mitigation, not a solve — the fine-tuning literature's own
  framing ("hundreds or thousands of examples" as the low end of viable) is still 2-20x this project's
  actual per-asset label counts.
- **Compute/inference cost.** Backtesting 20 assets × hourly candles over multi-year history means
  millions of inference calls if a transformer scores every candle (vs. a closed-form logistic regression
  that's effectively free). Even a moderately-sized model (TimesFM at ~200M params) run locally/CPU-only
  for a full grid-search + VNS optimizer pass (this project already does per-asset grid search plus
  neighbor-search) would be a meaningfully heavier engineering lift than anything currently in
  `lib/backtest/optimize.ts` — likely requiring batched GPU inference or a hosted API, both new
  infrastructure this project doesn't have.
- **Licensing.** FinBERT (Apache 2.0) and Chronos/TimesFM/Moirai (Apache 2.0 / open licenses) are fine
  for this kind of use. CryptoTrader-LM inherits Ministral-8B's license — worth checking before any use,
  though this is a secondary concern next to the evaluation-rigor and data-volume issues above.
- **Architecture fit.** `StrategyDefinition.generateSignals(candles, params) => Signal[]` (per-asset,
  synchronous-feeling, no external API dependency implied) doesn't naturally accommodate a model that
  needs batched GPU inference or a network call per candle. A meta-label filter (already outside
  `generateSignals` proper, called separately in `lib/metaLabel/`) is the only place a heavier model could
  slot in without a new interface — reinforcing that (b) above is the only architecturally cheap option,
  and it's also the one the evidence in section 2-3 argues against.

## Recommendation

**Not worth prototyping right now.** Three independent reasons converge on this:

1. The literature is close to unanimous that pretrained models — sentiment or time-series — degrade
   sharply or invert once realistic costs and true out-of-sample evaluation are applied, the exact trap
   this project has already been burned by (SMA Crossover) and has built its whole methodology (liquidity
   slippage, DSR, train/val/test split) specifically to avoid repeating.
2. The one paper testing the precise question asked here — do pretrained time-series foundation models
   transfer to financial forecasting — answers no, and recommends training from scratch on financial data
   instead, which is a fundamentally different (and much larger) project than swapping in a HuggingFace
   model.
3. This project's own meta-labeling experiment already establishes the relevant local evidence: a 3-
   parameter model found no exploitable signal in BTC/UNI's winning entries. Jumping straight to a model
   with orders of magnitude more capacity, on the same tiny label counts (46-66 examples), is more likely
   to overfit than to succeed — there's no reason internal to this project's own data to expect a bigger
   model to find what a smaller one didn't, and every external source surveyed points the other way.

**What would have to be true for this to become worth it:** (a) gaps.md's own suggested cheaper next
steps for meta-labeling — richer hand-engineered features, pooled cross-asset training data — get tried
first and still come up empty, establishing that the ceiling really is model capacity and not feature
choice or data pooling; and (b) a labeled-example count per asset that's at least in the hundreds, likely
requiring either pooling across strategies/assets or a much longer trade history, since even LoRA fine-
tuning's own literature treats "hundreds to thousands of examples" as a floor, not a target.

**If it's ever tried anyway, the smallest viable experiment** would not be a full HuggingFace model: it
would be swapping `lib/metaLabel/features.ts`'s 3 hand-rolled features for a small set of FinBERT
sentiment scores (crypto news/social text, if such a feed exists in this project's data pipeline — it
currently doesn't; `lib/data/binance.ts` is OHLCV-only) *as additional features into the existing hand-
rolled logistic regression*, not a wholesale model swap — keeping the interpretable, cheap, already-
validated-architecture classifier, and testing whether sentiment specifically (not model capacity) is the
missing signal. That's a data-pipeline change (need a news/social feed) before it's a modeling change, and
should be scoped as such if pursued.

## Sources
- [Re(Visiting) Time Series Foundation Models in Finance (arXiv 2511.18578)](https://arxiv.org/abs/2511.18578)
- [Benchmarking Foundation Models for Time-Series Forecasting: Zero-Shot, Few-Shot, and Full-Shot Evaluations (MDPI)](https://www.mdpi.com/2813-0324/11/1/32)
- [A Comprehensive Analysis of Machine Learning Models for Algorithmic Trading of Bitcoin (arXiv 2407.18334)](https://arxiv.org/abs/2407.18334)
- [Machine Learning-Based Bitcoin Trading Under Transaction Costs: Evidence From Walk-Forward Forecasting (arXiv 2606.00060)](https://arxiv.org/abs/2606.00060)
- [Predictive Extrema, Unprofitable Policies: An AI-Assisted Audit of Candle-Based Binance Spot Timing Models (arXiv 2607.19453)](https://arxiv.org/abs/2607.19453)
- [Backtesting Sentiment Signals for Trading: Evaluating the Viability of Alpha Generation from Sentiment Analysis (arXiv 2507.03350)](https://arxiv.org/pdf/2507.03350)
- [FinBERT-BiLSTM: A Deep Learning Model for Predicting Volatile Cryptocurrency Market Prices Using Market Sentiment Dynamics (arXiv 2411.12748)](https://arxiv.org/pdf/2411.12748)
- [In-Context Fine-Tuning for Time-Series Foundation Models (arXiv 2410.24087)](https://arxiv.org/pdf/2410.24087)
- [Financial Fine-tuning a Large Time Series Model (arXiv 2412.09880)](https://arxiv.org/pdf/2412.09880)
- [Foundation Models in Trading: Time Series Forecasting with Google's TimesFM 2.5 in MetaTrader 5 (MQL5)](https://www.mql5.com/en/articles/22096)
- [ProsusAI/finbert (HuggingFace)](https://huggingface.co/ProsusAI/finbert)
- [kk08/CryptoBERT (HuggingFace)](https://huggingface.co/kk08/CryptoBERT)
- [agarkovv/CryptoTrader-LM (HuggingFace)](https://huggingface.co/agarkovv/CryptoTrader-LM)
- [cloudqi/crypto_trading_insights (HuggingFace)](https://huggingface.co/cloudqi/crypto_trading_insights)
