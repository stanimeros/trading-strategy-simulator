// Shared red/orange/green coloring for DSR and PBO cells, so every table that displays
// them (app/optimize/page.tsx, app/portfolio/page.tsx) uses the same three tiers instead
// of each screen inventing its own binary or differently-colored scheme. Tiers mirror
// classifySignificance in lib/backtest/significance.ts: green = confirmed, orange =
// probable, red = neither (or missing PBO).
import {
  CONFIRMED_MAX_PBO,
  CONFIRMED_MIN_DSR,
  PROBABLE_MAX_PBO,
  PROBABLE_MIN_DSR,
} from "@/lib/backtest/significance";

export function dsrColorClass(deflatedSharpe: number): string {
  if (deflatedSharpe >= CONFIRMED_MIN_DSR) return "text-green-500";
  if (deflatedSharpe >= PROBABLE_MIN_DSR) return "text-orange-500";
  return "text-red-500";
}

export function pboColorClass(pbo: number | null): string {
  if (pbo === null) return "text-muted-foreground";
  if (pbo <= CONFIRMED_MAX_PBO) return "text-green-500";
  if (pbo <= PROBABLE_MAX_PBO) return "text-orange-500";
  return "text-red-500";
}
