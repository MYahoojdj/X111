import { NextRequest, NextResponse } from "next/server";
import { startSkyRiseRound } from "@/lib/actions/games";
import { aviatorRoundKey, roundAt } from "@/lib/skyrise-sequence";

// Warm this same route before Aviator's short betting window opens. The first
// development request can spend seconds compiling its server dependencies.
export async function GET(req: NextRequest) {
  const now = Date.now();
  const arrival = Number(req.headers.get("x-skyrise-received-at"));
  return NextResponse.json({ now, receivedAt: arrival > 0 && arrival <= now ? arrival : now }, { headers: { "Cache-Control": "no-store" } });
}

// XOR-encode crashAt with the roundId so the plain multiplier is not visible
// in DevTools network tab. The client decodes with the same key.
function encodeCrashAt(crashAt: number, roundId: string): string {
  const src = crashAt.toFixed(4);
  const key = roundId.replace(/-/g, "");
  return src
    .split("")
    .map((c, i) => (c.charCodeAt(0) ^ parseInt(key[i % key.length], 16)).toString(16).padStart(2, "0"))
    .join("");
}

export async function POST(req: NextRequest) {
  const routeStartedAt = Date.now();
  const forwardedArrival = Number(req.headers.get("x-skyrise-received-at"));
  const receivedAt = forwardedArrival > 0 && forwardedArrival <= routeStartedAt ? forwardedArrival : routeStartedAt;
  let sequenceKey: unknown;
  try {
    const body = await req.json();
    sequenceKey = body.sequenceKey;
    const { roundId, crashAt, newBalance } = await startSkyRiseRound(body, receivedAt);
    return NextResponse.json({
      roundId,
      newBalance,
      // Aviator derives its own crash from the clock sequence, never this API.
      ...(body.variant === "aviator" ? {} : { crashAt: encodeCrashAt(crashAt, roundId) }),
    });
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : "Something went wrong";
    if (process.env.NODE_ENV === "development" && message === "Aviator betting has closed for this round") {
      const round = roundAt(receivedAt);
      console.warn("[aviator-round-rejected]", JSON.stringify({ sequenceKey, serverKey: aviatorRoundKey(round), receivedAt, routeStartedAt, flightAt: round.flightAt, finishedAt: Date.now() }));
    }
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
