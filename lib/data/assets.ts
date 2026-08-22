import { AssetDefinition } from "@/lib/types";

export const ASSETS: AssetDefinition[] = [
  {
    id: "gold",
    symbol: "XAU",
    name: "Gold (PAXG)",
    binanceSymbol: "PAXGUSDT",
  },
  {
    id: "bitcoin",
    symbol: "BTC",
    name: "Bitcoin",
    binanceSymbol: "BTCUSDT",
  },
  {
    id: "ethereum",
    symbol: "ETH",
    name: "Ethereum",
    binanceSymbol: "ETHUSDT",
  },
  {
    id: "dogecoin",
    symbol: "DOGE",
    name: "Dogecoin (meme)",
    binanceSymbol: "DOGEUSDT",
  },
  {
    id: "shiba-inu",
    symbol: "SHIB",
    name: "Shiba Inu (meme)",
    binanceSymbol: "SHIBUSDT",
  },
  {
    id: "solana",
    symbol: "SOL",
    name: "Solana",
    binanceSymbol: "SOLUSDT",
  },
  {
    id: "ripple",
    symbol: "XRP",
    name: "XRP",
    binanceSymbol: "XRPUSDT",
  },
  {
    id: "cardano",
    symbol: "ADA",
    name: "Cardano",
    binanceSymbol: "ADAUSDT",
  },
  {
    id: "litecoin",
    symbol: "LTC",
    name: "Litecoin",
    binanceSymbol: "LTCUSDT",
  },
  {
    id: "pepe",
    symbol: "PEPE",
    name: "Pepe (meme)",
    binanceSymbol: "PEPEUSDT",
  },
];

export function getAsset(id: string): AssetDefinition | undefined {
  return ASSETS.find((a) => a.id === id);
}
