// Combines per-asset shard files (written by `tsx scripts/optimize.ts --assets=X
// --out=.data/shards/X.json`, one process per asset run in parallel — see
// scripts/remote/run-on-aida.sh) into the single .data/optimize-result.json the app and
// literature/ docs actually read. Ordered by lib/data/assets.ts's ASSETS order so the
// merged file reads the same regardless of which shard finished first.
import fs from "fs";
import path from "path";
import { ASSETS } from "@/lib/data/assets";
import { readOptimizeCache, writeOptimizeCache, OptimizeMatrixEntry } from "@/lib/data/optimizeCache";

const SHARD_DIR = path.join(process.cwd(), ".data", "shards");

function main() {
  const matrix: OptimizeMatrixEntry[] = [];
  const missing: string[] = [];

  for (const asset of ASSETS) {
    const shardPath = path.join(SHARD_DIR, `${asset.id}.json`);
    const cache = readOptimizeCache(shardPath);
    if (!cache || cache.matrix.length === 0) {
      missing.push(asset.id);
      continue;
    }
    matrix.push(...cache.matrix);
  }

  if (missing.length > 0) {
    console.log(`Missing/empty shards (skipped): ${missing.join(", ")}`);
  }

  writeOptimizeCache(matrix, Date.now());
  console.log(`Merged ${matrix.length} asset(s) into .data/optimize-result.json`);

  fs.rmSync(SHARD_DIR, { recursive: true, force: true });
}

main();
