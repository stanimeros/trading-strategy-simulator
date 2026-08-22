import { NextRequest, NextResponse } from "next/server";
import { getAsset } from "@/lib/data/assets";
import { getHistoricalCandles, peekFullHistoryCache } from "@/lib/data/market";
import { fullHistoryWindow } from "@/lib/time";
import { splitCandles } from "@/lib/backtest/split";

function testRange(candles: import("@/lib/types").Candle[]) {
  const { test } = splitCandles(candles);
  if (test.length === 0) return null;
  return { startTime: test[0].timestamp, endTime: test[test.length - 1].timestamp };
}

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

export async function POST(req: NextRequest) {
  const { assetId } = (await req.json()) ?? {};

  const asset = getAsset(assetId);
  if (!asset) {
    return NextResponse.json({ error: `Unknown asset: ${assetId}` }, { status: 400 });
  }

  try {
    const { start, end } = fullHistoryWindow();
    const candles = await getHistoricalCandles(assetId, start, end);
    return NextResponse.json({
      cached: true,
      candleCount: candles.length,
      startTime: start,
      endTime: end,
      testRange: testRange(candles),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Preload failed" },
      { status: 502 }
    );
  }
}
