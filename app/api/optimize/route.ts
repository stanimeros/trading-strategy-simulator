import { NextResponse } from "next/server";
import { readOptimizeCache } from "@/lib/data/optimizeCache";

// Serves the last completed run straight from disk — same data for every browser/machine
// hitting this server, and survives a restart. Running the optimization itself only
// happens via `npm run optimize` (scripts/optimize.ts), never through this API.
export async function GET() {
  const cached = readOptimizeCache();
  if (!cached) return NextResponse.json({ cached: false });
  return NextResponse.json({ cached: true, ...cached });
}
