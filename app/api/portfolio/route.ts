import { NextResponse } from "next/server";
import { readOptimizeCache } from "@/lib/data/optimizeCache";
import { computePortfolio } from "@/lib/backtest/portfolio";

// Recomputes on every request (not cached to disk like optimize-result.json) — running
// each qualifying pair's own backtest over the shared window is cheap (currently 1 pair)
// and always reflects the latest optimize-result.json without a separate write step.
export async function GET() {
  const cache = readOptimizeCache();
  if (!cache) return NextResponse.json({ cached: false });

  const portfolio = await computePortfolio(cache);
  return NextResponse.json({ cached: true, portfolio });
}
