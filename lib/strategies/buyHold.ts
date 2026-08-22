import { Candle, Signal, StrategyDefinition } from "@/lib/types";

function generateSignals(candles: Candle[]): Signal[] {
  return candles.map((c, i) => ({
    date: c.date,
    action: i === 0 ? "buy" : "hold",
  }));
}

export const buyHoldStrategy: StrategyDefinition = {
  id: "buy-hold",
  name: "Buy & Hold",
  description: "Buys on day one and holds for the entire period. Useful as a baseline to beat.",
  paramSchema: [],
  generateSignals,
};
