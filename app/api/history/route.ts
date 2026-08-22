import { NextRequest, NextResponse } from "next/server";
import { getAsset } from "@/lib/data/assets";
import { getCurrentPrice, getHistoricalCandles } from "@/lib/data/market";

export async function GET(req: NextRequest) {
  const assetId = req.nextUrl.searchParams.get("asset") ?? "";
  const now = Date.now();
  const endTime = Number(req.nextUrl.searchParams.get("endTime")) || now;
  const startTime =
    Number(req.nextUrl.searchParams.get("startTime")) || endTime - 30 * 24 * 60 * 60 * 1000;

  const asset = getAsset(assetId);
  if (!asset) {
    return NextResponse.json({ error: `Unknown asset: ${assetId}` }, { status: 400 });
  }

  try {
    const [candles, currentPrice] = await Promise.all([
      getHistoricalCandles(assetId, startTime, endTime),
      getCurrentPrice(assetId),
    ]);
    return NextResponse.json({ asset, candles, currentPrice });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to fetch market data" },
      { status: 502 }
    );
  }
}
