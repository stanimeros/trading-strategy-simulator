import fs from "fs";
import path from "path";
import { Candle } from "@/lib/types";

// Local dev only: caches each asset's full candle history on disk so a server restart
// doesn't force re-downloading years of hourly data from Binance.
const CACHE_DIR = path.join(process.cwd(), ".data", "candles");

function filePath(assetId: string): string {
  return path.join(CACHE_DIR, `${assetId}.json`);
}

export function readCandleCache(assetId: string): Candle[] | null {
  try {
    const raw = fs.readFileSync(filePath(assetId), "utf-8");
    const parsed = JSON.parse(raw) as { candles: Candle[] };
    return parsed.candles;
  } catch {
    return null;
  }
}

export function writeCandleCache(assetId: string, candles: Candle[]): void {
  fs.mkdirSync(CACHE_DIR, { recursive: true });
  fs.writeFileSync(filePath(assetId), JSON.stringify({ candles }));
}
