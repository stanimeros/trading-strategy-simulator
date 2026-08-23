import { NextResponse } from "next/server";
import { readOptimizeCache } from "@/lib/data/optimizeCache";
import { computePortfolio, findWatchlistPairs } from "@/lib/backtest/portfolio";

// Recomputes on every request (not cached to disk like optimize-result.json) — running
// each qualifying pair's own backtest over the shared window is cheap (currently 1 pair)
// and always reflects the latest optimize-result.json without a separate write step.
export async function GET(request: Request) {
  const cache = readOptimizeCache();
  if (!cache) return NextResponse.json({ cached: false });

  const strict = new URL(request.url).searchParams.get("strict") !== "false";
  const portfolio = await computePortfolio(cache, { strict });
  // computePortfolio returns null when there's no qualifying pair at the chosen threshold
  // (or an empty portfolio object already carries its own watchlist) — either way the
  // watchlist (probable-tier pairs, see lib/backtest/significance.ts) should still surface.
  const watchlist = portfolio?.watchlist ?? findWatchlistPairs(cache);
  return NextResponse.json({ cached: true, portfolio, watchlist, strict });
}
