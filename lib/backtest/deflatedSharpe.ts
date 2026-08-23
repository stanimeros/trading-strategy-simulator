// Bailey & López de Prado's Probabilistic/Deflated Sharpe Ratio (literature/backtest-
// methodology.md): a raw Sharpe from a search over many parameter configurations
// overstates significance, because the more trials run, the more likely one of them
// clears a given Sharpe by luck alone. DSR answers "given how many configs were searched
// to find this one, how confident can we be its Sharpe reflects real skill rather than
// noise?" — a probability in [0, 1], not a p-value; treat anything below ~0.95 as "not
// yet distinguishable from noise" per the source paper's convention.

const EULER_MASCHERONI = 0.5772156649;

function normalCdf(z: number): number {
  // Abramowitz & Stegun 7.1.26 approximation — accurate to ~1e-7, plenty for this use.
  const sign = z < 0 ? -1 : 1;
  const x = Math.abs(z) / Math.sqrt(2);
  const t = 1 / (1 + 0.3275911 * x);
  const y =
    1 -
    ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) *
      t *
      Math.exp(-x * x);
  return 0.5 * (1 + sign * y);
}

function inverseNormalCdf(p: number): number {
  // Acklam's rational approximation — good to ~1e-9 across (0, 1), which is all DSR needs.
  if (p <= 0) return -Infinity;
  if (p >= 1) return Infinity;
  const a = [-3.969683028665376e1, 2.209460984245205e2, -2.759285104469687e2, 1.38357751867269e2, -3.066479806614716e1, 2.506628277459239];
  const b = [-5.447609879822406e1, 1.615858368580409e2, -1.556989798598866e2, 6.680131188771972e1, -1.328068155288572e1];
  const c = [-7.784894002430293e-3, -3.223964580411365e-1, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
  const d = [7.784695709041462e-3, 3.224671290700398e-1, 2.445134137142996, 3.754408661907416];
  const pLow = 0.02425;
  const pHigh = 1 - pLow;
  let q: number, r: number;
  if (p < pLow) {
    q = Math.sqrt(-2 * Math.log(p));
    return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
      ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  } else if (p <= pHigh) {
    q = p - 0.5;
    r = q * q;
    return (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q /
      (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
  } else {
    q = Math.sqrt(-2 * Math.log(1 - p));
    return -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
      ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  }
}

function moments(values: number[]): { mean: number; stdDev: number; skew: number; kurtosis: number } {
  const n = values.length;
  const mean = values.reduce((a, b) => a + b, 0) / (n || 1);
  const variance = values.reduce((a, b) => a + (b - mean) ** 2, 0) / (n || 1);
  const stdDev = Math.sqrt(variance);
  if (stdDev === 0 || n === 0) return { mean, stdDev, skew: 0, kurtosis: 3 };
  const skew = values.reduce((a, b) => a + ((b - mean) / stdDev) ** 3, 0) / n;
  const kurtosis = values.reduce((a, b) => a + ((b - mean) / stdDev) ** 4, 0) / n;
  return { mean, stdDev, skew, kurtosis };
}

// Probability that the true (per-period, non-annualized) Sharpe exceeds benchmarkSharpe,
// given the observed per-period Sharpe over `n` return observations with the given
// skew/kurtosis (Bailey & López de Prado, "The Sharpe Ratio Efficient Frontier", eq. 2-4).
function probabilisticSharpeRatio(
  observedSharpe: number,
  benchmarkSharpe: number,
  n: number,
  skew: number,
  kurtosis: number
): number {
  if (n < 2) return 0;
  const denom = Math.sqrt(1 - skew * observedSharpe + ((kurtosis - 1) / 4) * observedSharpe ** 2);
  if (!Number.isFinite(denom) || denom <= 0) return 0.5;
  const z = ((observedSharpe - benchmarkSharpe) * Math.sqrt(n - 1)) / denom;
  return normalCdf(z);
}

// Robust (IQR-based) estimate of a sample's standard deviation — for a normal
// distribution, IQR ≈ 1.349σ. With a search grid this small (some strategies only have a
// handful of params, producing single-digit trial counts), a raw standard deviation is
// dominated by one pathological candidate: a config with very few, extreme trades can
// swing to an enormous Sharpe purely from a near-zero-variance return series (most bars
// flat at 0, one huge outlier bar) — not a real "trial" in the Bailey & López de Prado
// sense, but exactly the kind of value that blows up a plain variance calculation and
// makes the deflation benchmark swamp every real result.
function robustSigma(values: number[]): number {
  if (values.length < 2) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const quartile = (p: number) => {
    const idx = p * (sorted.length - 1);
    const lo = Math.floor(idx);
    const hi = Math.ceil(idx);
    return lo === hi ? sorted[lo] : sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
  };
  const iqr = quartile(0.75) - quartile(0.25);
  return iqr / 1.349;
}

// Expected maximum per-period Sharpe across `numTrials` independent zero-skill trials,
// given the (robust) spread of Sharpe estimates actually observed across the search's
// candidates (Bailey & López de Prado, eq. 8) — this is the benchmark a real edge has to clear.
function expectedMaxSharpeUnderTrials(sigma: number, numTrials: number): number {
  if (numTrials <= 1 || sigma <= 0) return 0;
  return (
    sigma *
    ((1 - EULER_MASCHERONI) * inverseNormalCdf(1 - 1 / numTrials) +
      EULER_MASCHERONI * inverseNormalCdf(1 - 1 / (numTrials * Math.E)))
  );
}

export interface DeflatedSharpeInput {
  periodReturns: number[]; // the chosen config's own return series (skew/kurtosis source)
  // Per-period (NOT annualized) Sharpe of a *quality-filtered* subset of candidates the
  // search evaluated — used only to estimate the cross-trial spread (sigma) that scales
  // the expected-max-Sharpe benchmark. Divide an engine.ts sharpeRatio by
  // ANNUALIZATION_FACTOR before passing it in here, since the PSR formula's skew/kurtosis
  // terms are only valid at the same scale the moments were computed at. Deliberately
  // excludes thin/low-trade candidates (see robustSigma) so one lucky near-zero-variance
  // fluke doesn't blow up the estimated spread.
  trialSharpes: number[];
  // Total number of independent parameter configs the search actually tried on train
  // (i.e. the param grid size) — NOT filtered down to the finalists trialSharpes draws
  // from. Bailey & López de Prado's correction exists specifically to punish having
  // rummaged through many configs to find this one; if N only counted the handful of
  // finalists that survived to the validation comparison, the correction would understate
  // the true selection bias incurred during the train-stage search that produced those
  // finalists in the first place, making DSR look more confident than it should.
  numTrials: number;
}

// Returns a probability in [0, 1]: how confident we can be the chosen config's Sharpe
// reflects real skill rather than the best of `numTrials` noisy trials.
export function deflatedSharpeRatio({ periodReturns, trialSharpes, numTrials }: DeflatedSharpeInput): number {
  if (periodReturns.length < 2 || trialSharpes.length === 0 || numTrials < 2) return 0;

  const { mean, stdDev, skew, kurtosis } = moments(periodReturns);
  if (stdDev === 0) return 0;
  const observedSharpe = mean / stdDev; // per-period, not annualized — matches trialSharpes' units

  const trialSigma = robustSigma(trialSharpes);
  const benchmarkSharpe = expectedMaxSharpeUnderTrials(trialSigma, numTrials);

  return probabilisticSharpeRatio(observedSharpe, benchmarkSharpe, periodReturns.length, skew, kurtosis);
}
