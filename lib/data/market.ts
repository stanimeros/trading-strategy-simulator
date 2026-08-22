import { getBinanceCurrentPrice, getBinanceHistoricalCandles } from "@/lib/data/binance";
import { getAsset } from "@/lib/data/assets";
import { Candle } from "@/lib/types";

const PRICE_TTL_MS = 60_000; // current price moves fast
const HISTORY_TTL_MS = 30 * 60_000; // only the current (still-forming) hourly candle can change

const cache = new Map<string, { expires: number; data: unknown }>();

async function cached<T>(key: string, ttlMs: number, fn: () => Promise<T>): Promise<T> {
  const hit = cache.get(key);
  if (hit && hit.expires > Date.now()) return hit.data as T;
  const data = await fn();
  cache.set(key, { expires: Date.now() + ttlMs, data });
  return data;
}

export async function getCurrentPrice(assetId: string): Promise<number> {
  const asset = getAsset(assetId);
  if (!asset) throw new Error(`Unknown asset: ${assetId}`);
  return cached(`price:${assetId}`, PRICE_TTL_MS, () =>
    getBinanceCurrentPrice(asset.binanceSymbol)
  );
}

export async function getHistoricalCandles(
  assetId: string,
  startTime: number,
  endTime: number
): Promise<Candle[]> {
  const asset = getAsset(assetId);
  if (!asset) throw new Error(`Unknown asset: ${assetId}`);
  return cached(`history:${assetId}:${startTime}:${endTime}`, HISTORY_TTL_MS, () =>
    getBinanceHistoricalCandles(asset.binanceSymbol, startTime, endTime)
  );
}
