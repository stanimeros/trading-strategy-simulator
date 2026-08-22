export interface Candle {
  date: string; // human-readable, e.g. "2026-08-22 10:00"
  timestamp: number; // epoch ms, the candle's open time
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number; // base-asset volume traded during the hour
}

export type SignalAction = "buy" | "sell" | "hold";

export interface Signal {
  date: string;
  action: SignalAction;
}

export interface AssetDefinition {
  id: string; // internal id, used in API calls
  symbol: string; // ticker shown in UI
  name: string;
  binanceSymbol: string; // e.g. "BTCUSDT", used against Binance's public market-data API
}

export interface StrategyParamSchema {
  key: string;
  label: string;
  min: number;
  max: number;
  step: number;
  default: number;
}

export interface StrategyDefinition {
  id: string;
  name: string;
  description: string;
  paramSchema: StrategyParamSchema[];
  generateSignals: (candles: Candle[], params: Record<string, number>) => Signal[];
}

export interface Trade {
  entryDate: string;
  entryPrice: number;
  exitDate: string;
  exitPrice: number;
  fee: number; // total $ fees paid across entry + exit
  pnl: number;
  pnlPct: number;
}

export interface Transaction {
  date: string;
  action: "buy" | "sell";
  price: number;
}

export interface BacktestResult {
  asset: AssetDefinition;
  strategyId: string;
  strategyName: string;
  params: Record<string, number>;
  initialCapital: number;
  finalBalance: number;
  totalReturnPct: number;
  maxDrawdownPct: number;
  sharpeRatio: number;
  winRate: number;
  numTrades: number;
  trades: Trade[];
  transactions: Transaction[];
  equityCurve: { date: string; equity: number }[];
  candles: Candle[];
}
