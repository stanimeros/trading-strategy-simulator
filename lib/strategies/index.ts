import { StrategyDefinition } from "@/lib/types";
import { buyHoldStrategy } from "@/lib/strategies/buyHold";
import { smaCrossoverStrategy } from "@/lib/strategies/smaCrossover";
import { rsiMeanReversionStrategy } from "@/lib/strategies/rsiMeanReversion";
import { momentumBreakoutStrategy } from "@/lib/strategies/momentumBreakout";

export const STRATEGIES: StrategyDefinition[] = [
  buyHoldStrategy,
  smaCrossoverStrategy,
  rsiMeanReversionStrategy,
  momentumBreakoutStrategy,
];

export function getStrategy(id: string): StrategyDefinition | undefined {
  return STRATEGIES.find((s) => s.id === id);
}
