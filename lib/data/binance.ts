import { Candle } from "@/lib/types";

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
  startTime: number,
  endTime: number
): Promise<RawKline[]> {
  const results: RawKline[] = [];
  let cursor = startTime;

  while (cursor < endTime) {
    const url = `${BASE}/api/v3/klines?symbol=${symbol}&interval=1h&startTime=${cursor}&endTime=${endTime}&limit=1000`;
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
  startTime: number,
  endTime: number
): Promise<Candle[]> {
  const raw = await fetchKlines(symbol, startTime, endTime);

  return raw.map((k) => ({
    date: new Date(k[0]).toISOString().slice(0, 16).replace("T", " "),
    timestamp: k[0],
    open: Number(k[1]),
    high: Number(k[2]),
    low: Number(k[3]),
    close: Number(k[4]),
    volume: Number(k[5]),
  }));
}
