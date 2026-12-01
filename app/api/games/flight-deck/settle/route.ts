import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { parseFlightDeckSettlement } from "@/lib/games/flight-deck";
import { FlightDeckSettlementError, settleFlightDeck } from "@/lib/actions/flight-deck";

export async function POST(req: Request) {
  try {
    const client = await createClient();
    const { data } = await client.auth.getClaims();
    const userId = data?.claims?.sub;
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const input = parseFlightDeckSettlement(await req.json().catch(() => null));
    if (!input) return NextResponse.json({ error: "Invalid Flight Deck settlement" }, { status: 400 });
    return NextResponse.json(await settleFlightDeck(userId, input));
  } catch (error) {
    if (error instanceof FlightDeckSettlementError) return NextResponse.json({ error: error.message }, { status: 409 });
    console.error("[flight-deck/settle]", error);
    return NextResponse.json({ error: "Unable to connect to Flight Deck" }, { status: 503 });
  }
}
