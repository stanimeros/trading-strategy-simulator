import { Candle, Granularity } from "@/lib/types";

const BASE = "https://api.binance.com";

export async function getBinanceCurrentPrice(symbol: string): Promise<number> {
  const res = await fetch(`${BASE}/api/v3/ticker/price?symbol=${symbol}`, {
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Binance current price failed: ${res.status}`);
  const data = await res.json();
  const price = Number(data?.price);
  if (!Number.isFinite(price)) throw new Error("Binance returned no price");
  return price;
}

type RawKline = [number, string, string, string, string, string, ...unknown[]];

// Binance caps each request at 1000 candles, so a wide hourly range needs paging
// forward via startTime until we reach endTime.
async function fetchKlines(
  symbol: string,
  interval: string,
  startTime: number,
  endTime: number
): Promise<RawKline[]> {
  const results: RawKline[] = [];
  let cursor = startTime;

  while (cursor < endTime) {
    const url = `${BASE}/api/v3/klines?symbol=${symbol}&interval=${interval}&startTime=${cursor}&endTime=${endTime}&limit=1000`;
    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) throw new Error(`Binance klines failed: ${res.status}`);
    const batch: RawKline[] = await res.json();
    if (batch.length === 0) break;
    results.push(...batch);
    if (batch.length < 1000) break;
    cursor = batch[batch.length - 1][0] + 1;
  }

  return results;
}

export async function getBinanceHistoricalCandles(
  symbol: string,
  days: number,
  granularity: Granularity = "daily"
): Promise<Candle[]> {
  const interval = granularity === "hourly" ? "1h" : "1d";
  const endTime = Date.now();
  const startTime = endTime - days * 24 * 60 * 60 * 1000;

  const raw = await fetchKlines(symbol, interval, startTime, endTime);

  return raw.map((k) => {
    const openTime = k[0];
    const close = Number(k[4]);
    return {
      date:
        granularity === "daily"
          ? new Date(openTime).toISOString().slice(0, 10)
          : new Date(openTime).toISOString().slice(0, 16).replace("T", " "),
      close,
    };
  });
}
