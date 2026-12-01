import { NextRequest, NextResponse } from "next/server";
import { settleSkyRiseRound } from "@/lib/actions/games";
import { settleAviatorRound } from "@/lib/actions/aviator";

export const maxDuration = 90;

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const result = body.variant === "aviator" ? await settleAviatorRound(body) : await settleSkyRiseRound(body);
    return NextResponse.json(result);
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : "Something went wrong";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
