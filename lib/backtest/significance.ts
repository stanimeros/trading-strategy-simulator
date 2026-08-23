// Two-tier read of DSR + PBO, replacing a single strict AND-gate — see
// literature/dsr-pbo-threshold-calibration.md for why: neither original paper (Bailey &
// López de Prado for DSR; Bailey, Borwein, López de Prado & Zhu for PBO) prescribes 0.95/
// 0.5 as THE cutoff, both are described in the literature as graded scales (DSR 0.80-0.95
// = "probable edge, borderline," not noise), and requiring both simultaneously compounds
// two independently-conservative checks into something stricter than either paper's own
// authors evaluate as a pair. "Confirmed" keeps the original bar as the gold standard
// (still what lib/backtest/portfolio.ts allocates real capital to); "probable" surfaces
// literature-supported-but-less-certain candidates instead of silently discarding them.
export type SignificanceTier = "confirmed" | "probable" | "none";

export const CONFIRMED_MIN_DSR = 0.95;
export const CONFIRMED_MAX_PBO = 0.5;
export const PROBABLE_MIN_DSR = 0.8;
export const PROBABLE_MAX_PBO = 0.6;

// Relaxed threshold behind the portfolio page's non-strict toggle — looser than even the
// "probable" tier above, so it's opt-in and never the default: a user who flips it is
// explicitly asking to fund less-certain evidence with real capital (see
// lib/backtest/portfolio.ts's computePortfolio).
export const RELAXED_MIN_DSR = 0.75;
export const RELAXED_MAX_PBO = 0.6;

export function classifySignificance(deflatedSharpe: number, pbo: number | null): SignificanceTier {
  if (pbo === null) return "none";
  if (deflatedSharpe >= CONFIRMED_MIN_DSR && pbo <= CONFIRMED_MAX_PBO) return "confirmed";
  if (deflatedSharpe >= PROBABLE_MIN_DSR && pbo <= PROBABLE_MAX_PBO) return "probable";
  return "none";
}
