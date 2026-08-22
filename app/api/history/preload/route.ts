import { NextRequest, NextResponse } from "next/server";
import { getAsset } from "@/lib/data/assets";
import { peekFullHistoryCache } from "@/lib/data/market";
import { splitCandles } from "@/lib/backtest/split";

function testRange(candles: import("@/lib/types").Candle[]) {
  const { test } = splitCandles(candles);
  if (test.length === 0) return null;
  return { startTime: test[0].timestamp, endTime: test[test.length - 1].timestamp };
}

// Read-only: reports whether this asset's history is cached on disk/in memory. Actually
// downloading is a deliberate, explicit action (`npm run download-data`), never a side
// effect of a page load or API call — see lib/data/market.ts.
export async function GET(req: NextRequest) {
  const assetId = req.nextUrl.searchParams.get("assetId") ?? "";
  const asset = getAsset(assetId);
  if (!asset) {
    return NextResponse.json({ error: `Unknown asset: ${assetId}` }, { status: 400 });
  }

  const cached = peekFullHistoryCache(assetId);
  if (!cached) return NextResponse.json({ cached: false });
  return NextResponse.json({
    cached: true,
    candleCount: cached.length,
    testRange: testRange(cached),
  });
}
