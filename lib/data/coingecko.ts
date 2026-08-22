import { Candle } from "@/lib/types";

const BASE = "https://api.coingecko.com/api/v3";

export async function getCryptoCurrentPrice(coingeckoId: string): Promise<number> {
  const res = await fetch(
    `${BASE}/simple/price?ids=${coingeckoId}&vs_currencies=usd`,
    { cache: "no-store" }
  );
  if (!res.ok) throw new Error(`CoinGecko current price failed: ${res.status}`);
  const data = await res.json();
  const price = data?.[coingeckoId]?.usd;
  if (typeof price !== "number") throw new Error("CoinGecko returned no price");
  return price;
}

export async function getCryptoHistoricalCandles(
  coingeckoId: string,
  days: number
): Promise<Candle[]> {
  const res = await fetch(
    `${BASE}/coins/${coingeckoId}/market_chart?vs_currency=usd&days=${days}&interval=daily`,
    { cache: "no-store" }
  );
  if (!res.ok) throw new Error(`CoinGecko history failed: ${res.status}`);
  const data = await res.json();
  const prices: [number, number][] = data?.prices ?? [];
  return prices.map(([ts, price]) => ({
    date: new Date(ts).toISOString().slice(0, 10),
    close: price,
  }));
}
