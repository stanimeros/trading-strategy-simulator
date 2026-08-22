// Fixed risk policy, not a tunable parameter: letting the optimizer search stop-loss/
// take-profit turned out to blow up the grid's dimensionality (3^n combos, capped and
// thinned) and let the search pick fragile, curve-fit values instead of covering the
// signal params that actually matter. Every strategy uses the same hardcoded limits.
export const STOP_LOSS_PCT = 10;
export const TAKE_PROFIT_PCT = 20;
