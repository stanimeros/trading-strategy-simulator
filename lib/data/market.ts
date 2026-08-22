import { Candle, Granularity } from "@/lib/types";
import { getBinanceCurrentPrice, getBinanceHistoricalCandles } from "@/lib/data/binance";
import { getAsset } from "@/lib/data/assets";

const PRICE_TTL_MS = 60_000; // current price moves fast
const HISTORY_TTL_MS = 5 * 60_000; // daily candles barely change within a session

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
  days: number,
  granularity: Granularity = "daily"
): Promise<Candle[]> {
  const asset = getAsset(assetId);
  if (!asset) throw new Error(`Unknown asset: ${assetId}`);
  return cached(`history:${assetId}:${days}:${granularity}`, HISTORY_TTL_MS, () =>
    getBinanceHistoricalCandles(asset.binanceSymbol, days, granularity)
  );
}
