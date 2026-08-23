// Inverse of merge-optimize-results.ts: splits the current .data/optimize-result.json
// back into per-asset shard files. Used by scripts/remote/run-on-aida.sh before an
// `--only-missing` run — each parallel per-asset process reads its own shard file to know
// which strategies are already cached, so this has to exist before they start, not just
// after they finish (merge-optimize-results.ts runs after; this runs before).
import fs from "fs";
import path from "path";
import { readOptimizeCache, writeOptimizeCache } from "@/lib/data/optimizeCache";

const SHARD_DIR = path.join(process.cwd(), ".data", "shards");

function main() {
  const cache = readOptimizeCache();
  if (!cache) {
    console.log("No .data/optimize-result.json to split — nothing to do.");
    return;
  }

  fs.mkdirSync(SHARD_DIR, { recursive: true });
  for (const entry of cache.matrix) {
    writeOptimizeCache([entry], cache.savedAt, path.join(SHARD_DIR, `${entry.assetId}.json`));
  }
  console.log(`Split ${cache.matrix.length} asset(s) into ${SHARD_DIR}`);
}

main();
