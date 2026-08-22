import { NextResponse } from "next/server";
import { ASSETS } from "@/lib/data/assets";
import { STRATEGIES } from "@/lib/strategies";

export async function GET() {
  return NextResponse.json({
    assets: ASSETS.map(({ id, symbol, name }) => ({ id, symbol, name })),
    strategies: STRATEGIES.map(({ id, name, description, paramSchema, status, orphanedReason }) => ({
      id,
      name,
      description,
      paramSchema,
      status,
      orphanedReason,
    })),
  });
}
