import { NextResponse } from "next/server";
import { settleDragonTigerRound } from "@/lib/actions/dragon-tiger";
import { DtSettlementError } from "@/lib/games/dragon-tiger-sequence";

export async function POST(request: Request) {
  try {
    const input: unknown = await request.json();
    const result = await settleDragonTigerRound(input);
    return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof DtSettlementError || error instanceof SyntaxError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    console.error("Dragon Tiger settlement failed", error);
    return NextResponse.json({ error: "Settlement could not be confirmed" }, { status: 503 });
  }
}
