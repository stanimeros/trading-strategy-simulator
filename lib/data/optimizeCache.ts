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

export function readOptimizeCache(filePath: string = CACHE_FILE): OptimizeCache | null {
  try {
    const raw = fs.readFileSync(filePath, "utf-8");
    return JSON.parse(raw) as OptimizeCache;
  } catch {
    return null;
  }
}

// filePath override lets scripts/optimize.ts write per-asset shards (one process per
// asset, run in parallel — see scripts/remote/run-on-aida.sh) instead of every process
// racing to write the same file.
export function writeOptimizeCache(
  matrix: OptimizeMatrixEntry[],
  savedAt: number,
  filePath: string = CACHE_FILE
): void {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify({ matrix, savedAt }));
}
