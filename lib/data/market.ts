import { getBinanceCurrentPrice, getBinanceHistoricalCandles } from "@/lib/data/binance";
import { getAsset } from "@/lib/data/assets";
import { readCandleCache, writeCandleCache } from "@/lib/data/fileCache";
import { Candle } from "@/lib/types";
import { fullHistoryWindow, HOUR_MS } from "@/lib/time";

const PRICE_TTL_MS = 60_000; // current price moves fast
const priceCache = new Map<string, { expires: number; price: number }>();

export async function getCurrentPrice(assetId: string): Promise<number> {
  const asset = getAsset(assetId);
  if (!asset) throw new Error(`Unknown asset: ${assetId}`);

  const hit = priceCache.get(assetId);
  if (hit && hit.expires > Date.now()) return hit.price;

  const price = await getBinanceCurrentPrice(asset.binanceSymbol);
  priceCache.set(assetId, { expires: Date.now() + PRICE_TTL_MS, price });
  return price;
}

// In-memory copy of each asset's full history for the life of the process, so repeated
// requests within the same run don't even hit disk. Backed by a per-asset JSON file on
// disk (lib/data/fileCache.ts) so a server restart doesn't force redownloading years of
// candles — only the gap between the last saved candle and now gets fetched.
const memoryCache = new Map<string, Candle[]>();

export async function getFullHistory(assetId: string): Promise<Candle[]> {
  const asset = getAsset(assetId);
  if (!asset) throw new Error(`Unknown asset: ${assetId}`);

  const inMemory = memoryCache.get(assetId);
  if (inMemory) return inMemory;

  const { start: sinceStart, end: nowHour } = fullHistoryWindow();
  const onDisk = readCandleCache(assetId);

  let candles: Candle[];
  if (onDisk && onDisk.length > 0) {
    const lastTimestamp = onDisk[onDisk.length - 1].timestamp;
    if (lastTimestamp >= nowHour) {
      candles = onDisk;
    } else {
      const gapStart = lastTimestamp + HOUR_MS;
      const freshCandles = await getBinanceHistoricalCandles(
        asset.binanceSymbol,
        gapStart,
        nowHour
      );
      candles = [...onDisk, ...freshCandles];
      writeCandleCache(assetId, candles);
    }
  } else {
    candles = await getBinanceHistoricalCandles(asset.binanceSymbol, sinceStart, nowHour);
    writeCandleCache(assetId, candles);
  }

  memoryCache.set(assetId, candles);
  return candles;
}

export async function getHistoricalCandles(
  assetId: string,
  startTime: number,
  endTime: number
): Promise<Candle[]> {
  const all = await getFullHistory(assetId);
  return all.filter((c) => c.timestamp >= startTime && c.timestamp <= endTime);
}

// Checks whether the asset's history is already warm (memory or disk), without
// triggering a fetch — used so the UI can reflect a still-valid cache after a refresh.
export function peekFullHistoryCache(assetId: string): Candle[] | undefined {
  const inMemory = memoryCache.get(assetId);
  if (inMemory) return inMemory;
  return readCandleCache(assetId) ?? undefined;
}
