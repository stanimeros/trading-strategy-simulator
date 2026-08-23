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

export type LiquidityTier = "major" | "mid" | "thin";

export interface AssetDefinition {
  id: string; // internal id, used in API calls
  symbol: string; // ticker shown in UI
  name: string;
  binanceSymbol: string; // e.g. "BTCUSDT", used against Binance's public market-data API
  liquidityTier: LiquidityTier; // drives backtest slippage — see lib/backtest/slippageDefaults.ts
}

export interface StrategyParamSchema {
  key: string;
  label: string;
  min: number;
  max: number;
  step: number;
  default: number;
}

// Drives which exit shape a strategy gets (lib/strategies/riskExits.ts): trend strategies
// get a trailing stop (let winners run), reversion strategies get a fixed take-profit
// (target a bounded reversion distance) — see literature/risk-exit-design.md.
export type StrategyFamily = "trend" | "reversion";

// "orphaned" = round-2 internal evidence (literature/README.md) showed no assets close to
// a real edge after realistic slippage + family-correct exits; not deleted (still fully
// functional, still comparable), just no longer a live candidate for further tuning —
// scripts/optimize.ts skips these by default, and the UI de-emphasizes them.
export type StrategyStatus = "active" | "orphaned";

export interface StrategyDefinition {
  id: string;
  name: string;
  description: string;
  family: StrategyFamily;
  status: StrategyStatus;
  orphanedReason?: string;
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
  holdHours: number; // exitTimestamp - entryTimestamp, in hours — from candle timestamps, not parsed date strings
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
  periodReturns: number[]; // per-bar equity returns — input to deflatedSharpe.ts
}
