import { NextRequest, NextResponse } from "next/server";
import { getAsset } from "@/lib/data/assets";
import { getHistoricalCandles } from "@/lib/data/market";
import { fullHistoryWindow } from "@/lib/time";

export async function POST(req: NextRequest) {
  const { assetId } = (await req.json()) ?? {};

  const asset = getAsset(assetId);
  if (!asset) {
    return NextResponse.json({ error: `Unknown asset: ${assetId}` }, { status: 400 });
  }

  try {
    const { start, end } = fullHistoryWindow();
    const candles = await getHistoricalCandles(assetId, start, end);
    return NextResponse.json({ cached: true, candleCount: candles.length, startTime: start, endTime: end });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Preload failed" },
      { status: 502 }
    );
  }
}
