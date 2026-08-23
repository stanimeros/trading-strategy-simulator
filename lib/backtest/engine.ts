import { AssetDefinition, BacktestResult, Candle, Signal, Trade, Transaction } from "@/lib/types";
import { HOUR_MS } from "@/lib/time";

// Hourly bars, the only granularity this app uses — 365 * 24 bars per year. Exported so
// deflatedSharpe.ts can convert an already-annualized sharpeRatio back to per-period terms
// without duplicating the assumption.
export const ANNUALIZATION_FACTOR = Math.sqrt(365 * 24);

export interface BacktestOptions {
  asset: AssetDefinition;
  strategyId: string;
  strategyName: string;
  params: Record<string, number>;
  candles: Candle[];
  signals: Signal[];
  initialCapital: number;
  feePct: number; // e.g. 0.1 for 0.1% per trade
  slippageBps: number; // adverse price move on fill, in basis points — see slippageDefaults.ts
}

export function runBacktest(opts: BacktestOptions): BacktestResult {
  const { candles, signals, initialCapital, feePct, slippageBps } = opts;
  const slippageMultiplier = slippageBps / 10000;

  let cash = initialCapital;
  let units = 0; // amount of the asset held
  let entryPrice = 0;
  let entryDate = "";
  let entryTimestamp = 0;
  let entryFee = 0;

  const trades: Trade[] = [];
  const transactions: Transaction[] = [];
  const equityCurve: { date: string; equity: number }[] = [];

  for (let i = 0; i < candles.length; i++) {
    const candle = candles[i];
    const signal = signals[i];
    const price = candle.close;

    if (signal?.action === "buy" && units === 0 && cash > 0) {
      const fillPrice = price * (1 + slippageMultiplier);
      entryFee = cash * (feePct / 100);
      units = (cash - entryFee) / fillPrice;
      entryPrice = fillPrice;
      entryDate = candle.date;
      entryTimestamp = candle.timestamp;
      cash = 0;
      transactions.push({ date: candle.date, action: "buy", price: fillPrice });
    } else if (signal?.action === "sell" && units > 0) {
      const fillPrice = price * (1 - slippageMultiplier);
      const exitFee = units * fillPrice * (feePct / 100);
      const proceeds = units * fillPrice - exitFee;
      const costBasis = units * entryPrice;
      trades.push({
        entryDate,
        entryPrice,
        exitDate: candle.date,
        exitPrice: fillPrice,
        fee: entryFee + exitFee,
        pnl: proceeds - costBasis,
        pnlPct: ((proceeds - costBasis) / costBasis) * 100,
        holdHours: (candle.timestamp - entryTimestamp) / HOUR_MS,
      });
      cash = proceeds;
      units = 0;
      transactions.push({ date: candle.date, action: "sell", price: fillPrice });
    }

    const equity = units > 0 ? units * price : cash;
    equityCurve.push({ date: candle.date, equity });
  }

  // Liquidate any open position at the last close so metrics reflect a closed period.
  if (units > 0 && candles.length > 0) {
    const last = candles[candles.length - 1];
    const fillPrice = last.close * (1 - slippageMultiplier);
    const exitFee = units * fillPrice * (feePct / 100);
    const proceeds = units * fillPrice - exitFee;
    const costBasis = units * entryPrice;
    trades.push({
      entryDate,
      entryPrice,
      exitDate: last.date,
      exitPrice: fillPrice,
      fee: entryFee + exitFee,
      pnl: proceeds - costBasis,
      pnlPct: ((proceeds - costBasis) / costBasis) * 100,
      holdHours: (last.timestamp - entryTimestamp) / HOUR_MS,
    });
    cash = proceeds;
    units = 0;
    if (equityCurve.length > 0) equityCurve[equityCurve.length - 1].equity = cash;
    transactions.push({ date: last.date, action: "sell", price: fillPrice });
  }

  const finalBalance = cash;
  const totalReturnPct = ((finalBalance - initialCapital) / initialCapital) * 100;

  let peak = -Infinity;
  let maxDrawdownPct = 0;
  for (const point of equityCurve) {
    peak = Math.max(peak, point.equity);
    if (peak > 0) {
      const drawdown = ((point.equity - peak) / peak) * 100;
      maxDrawdownPct = Math.min(maxDrawdownPct, drawdown);
    }
  }

  const periodReturns: number[] = [];
  for (let i = 1; i < equityCurve.length; i++) {
    const prev = equityCurve[i - 1].equity;
    const curr = equityCurve[i].equity;
    if (prev > 0) periodReturns.push((curr - prev) / prev);
  }
  const meanReturn = periodReturns.reduce((a, b) => a + b, 0) / (periodReturns.length || 1);
  const variance =
    periodReturns.reduce((a, b) => a + (b - meanReturn) ** 2, 0) / (periodReturns.length || 1);
  const stdDev = Math.sqrt(variance);
  // Annualize assuming hourly bars (365 * 24 bars per year) — the only granularity this app uses.
  const sharpeRatio = stdDev > 0 ? (meanReturn / stdDev) * ANNUALIZATION_FACTOR : 0;

  const winningTrades = trades.filter((t) => t.pnl > 0).length;
  const winRate = trades.length > 0 ? (winningTrades / trades.length) * 100 : 0;

  return {
    asset: opts.asset,
    strategyId: opts.strategyId,
    strategyName: opts.strategyName,
    params: opts.params,
    initialCapital,
    finalBalance,
    totalReturnPct,
    maxDrawdownPct,
    sharpeRatio,
    winRate,
    numTrades: trades.length,
    trades,
    transactions,
    equityCurve,
    candles,
    periodReturns,
  };
}
