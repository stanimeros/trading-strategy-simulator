import { StrategyDefinition } from "@/lib/types";
import { smaCrossoverStrategy } from "@/lib/strategies/smaCrossover";
import { rsiMeanReversionStrategy } from "@/lib/strategies/rsiMeanReversion";
import { momentumBreakoutStrategy } from "@/lib/strategies/momentumBreakout";
import { intradayMomentumStrategy } from "@/lib/strategies/intradayMomentum";
import { bollingerMeanReversionStrategy } from "@/lib/strategies/bollingerMeanReversion";
import { vwapReversionStrategy } from "@/lib/strategies/vwapReversion";
import { obvTrendStrategy } from "@/lib/strategies/obvTrend";
import { volatilitySqueezeBreakoutStrategy } from "@/lib/strategies/volatilitySqueezeBreakout";
import { weeklyMomentumStrategy } from "@/lib/strategies/weeklyMomentum";
import { macdTrendStrategy } from "@/lib/strategies/macdTrend";
import { shortTermReversalStrategy } from "@/lib/strategies/shortTermReversal";
import { supertrendStrategy } from "@/lib/strategies/supertrend";
import { ichimokuStrategy } from "@/lib/strategies/ichimoku";

export const STRATEGIES: StrategyDefinition[] = [
  intradayMomentumStrategy,
  smaCrossoverStrategy,
  rsiMeanReversionStrategy,
  momentumBreakoutStrategy,
  bollingerMeanReversionStrategy,
  vwapReversionStrategy,
  obvTrendStrategy,
  volatilitySqueezeBreakoutStrategy,
  weeklyMomentumStrategy,
  macdTrendStrategy,
  shortTermReversalStrategy,
  supertrendStrategy,
  ichimokuStrategy,
];

export function getStrategy(id: string): StrategyDefinition | undefined {
  return STRATEGIES.find((s) => s.id === id);
}
