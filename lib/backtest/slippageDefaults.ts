import { LiquidityTier } from "@/lib/types";

// The engine previously filled every trade at the exact candle close — realistic for
// majors (BTC/ETH/BNB/gold commonly show <0.1% spreads) but not for thinner names, where
// real spreads run 10-50x wider (literature/fee-slippage-realism.md). Flat bps per tier,
// not a per-asset number: precise real-time spread data isn't available to this backtest
// engine, and a coarse tier is enough to stop thin assets from being scored as if they
// traded as cleanly as Bitcoin.
export const SLIPPAGE_BPS_BY_TIER: Record<LiquidityTier, number> = {
  major: 5,
  mid: 20,
  thin: 75,
};
