import { Candle } from "@/lib/types";
import { getCryptoCurrentPrice, getCryptoHistoricalCandles } from "@/lib/data/coingecko";
import { getAsset } from "@/lib/data/assets";

const CACHE_TTL_MS = 60_000;
const cache = new Map<string, { expires: number; data: unknown }>();

async function cached<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const hit = cache.get(key);
  if (hit && hit.expires > Date.now()) return hit.data as T;
  const data = await fn();
  cache.set(key, { expires: Date.now() + CACHE_TTL_MS, data });
  return data;
}

export async function getCurrentPrice(assetId: string): Promise<number> {
  const asset = getAsset(assetId);
  if (!asset) throw new Error(`Unknown asset: ${assetId}`);
  return cached(`price:${assetId}`, () => getCryptoCurrentPrice(asset.coingeckoId));
}

export async function getHistoricalCandles(assetId: string, days: number): Promise<Candle[]> {
  const asset = getAsset(assetId);
  if (!asset) throw new Error(`Unknown asset: ${assetId}`);
  return cached(`history:${assetId}:${days}`, () =>
    getCryptoHistoricalCandles(asset.coingeckoId, days)
  );
}
