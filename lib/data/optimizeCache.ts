import fs from "fs";
import path from "path";
import { OptimizeResult } from "@/lib/backtest/optimize";

// Same reasoning as candle caching: the optimizer's output is a pure function of the same
// disk-cached candle data, so it belongs on the server too — not duplicated per-browser in
// localStorage, which would go stale/differ across machines for no reason.
const CACHE_DIR = path.join(process.cwd(), ".data");
const CACHE_FILE = path.join(CACHE_DIR, "optimize-result.json");

export interface OptimizeMatrixEntry {
  assetId: string;
  assetSymbol: string;
  assetName: string;
  splitRanges: unknown;
  results: OptimizeResult[];
}

export interface OptimizeCache {
  matrix: OptimizeMatrixEntry[];
  savedAt: number;
}

export function readOptimizeCache(): OptimizeCache | null {
  try {
    const raw = fs.readFileSync(CACHE_FILE, "utf-8");
    return JSON.parse(raw) as OptimizeCache;
  } catch {
    return null;
  }
}

export function writeOptimizeCache(matrix: OptimizeMatrixEntry[], savedAt: number): void {
  fs.mkdirSync(CACHE_DIR, { recursive: true });
  fs.writeFileSync(CACHE_FILE, JSON.stringify({ matrix, savedAt }));
}
