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
  {
    id: "binancecoin",
    symbol: "BNB",
    name: "BNB",
    binanceSymbol: "BNBUSDT",
  },
  {
    id: "chainlink",
    symbol: "LINK",
    name: "Chainlink",
    binanceSymbol: "LINKUSDT",
  },
  {
    id: "polkadot",
    symbol: "DOT",
    name: "Polkadot",
    binanceSymbol: "DOTUSDT",
  },
  {
    id: "avalanche",
    symbol: "AVAX",
    name: "Avalanche",
    binanceSymbol: "AVAXUSDT",
  },
  {
    id: "cosmos",
    symbol: "ATOM",
    name: "Cosmos",
    binanceSymbol: "ATOMUSDT",
  },
  {
    id: "uniswap",
    symbol: "UNI",
    name: "Uniswap",
    binanceSymbol: "UNIUSDT",
  },
  {
    id: "tron",
    symbol: "TRX",
    name: "Tron",
    binanceSymbol: "TRXUSDT",
  },
  {
    id: "stellar",
    symbol: "XLM",
    name: "Stellar",
    binanceSymbol: "XLMUSDT",
  },
  {
    id: "bitcoin-cash",
    symbol: "BCH",
    name: "Bitcoin Cash",
    binanceSymbol: "BCHUSDT",
  },
  {
    id: "ethereum-classic",
    symbol: "ETC",
    name: "Ethereum Classic",
    binanceSymbol: "ETCUSDT",
  },
];

export function getAsset(id: string): AssetDefinition | undefined {
  return ASSETS.find((a) => a.id === id);
}
