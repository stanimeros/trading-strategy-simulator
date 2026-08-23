// Prints one asset id per line — used by scripts/remote/run-on-aida.sh to build its
// parallel per-asset dispatch loop without hardcoding the asset list in shell.
import { ASSETS } from "@/lib/data/assets";

for (const asset of ASSETS) console.log(asset.id);
