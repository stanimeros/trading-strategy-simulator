import { AssetDefinition } from "@/lib/types";

export const ASSETS: AssetDefinition[] = [
  {
    id: "gold",
    symbol: "XAU",
    name: "Gold (via PAXG token, tracks spot 1:1)",
    coingeckoId: "pax-gold",
  },
  {
    id: "bitcoin",
    symbol: "BTC",
    name: "Bitcoin",
    coingeckoId: "bitcoin",
  },
  {
    id: "ethereum",
    symbol: "ETH",
    name: "Ethereum",
    coingeckoId: "ethereum",
  },
  {
    id: "dogecoin",
    symbol: "DOGE",
    name: "Dogecoin (meme)",
    coingeckoId: "dogecoin",
  },
  {
    id: "shiba-inu",
    symbol: "SHIB",
    name: "Shiba Inu (meme)",
    coingeckoId: "shiba-inu",
  },
];

export function getAsset(id: string): AssetDefinition | undefined {
  return ASSETS.find((a) => a.id === id);
}
