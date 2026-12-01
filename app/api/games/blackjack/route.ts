import { NextResponse } from "next/server";
import { applyBlackjackRequest, BlackjackError, getBlackjackState, type BlackjackRequest } from "@/lib/actions/blackjack";
import { createClient } from "@/lib/supabase/server";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const isId = (value: unknown): value is string => typeof value === "string" && uuid.test(value);

function parse(body: unknown): BlackjackRequest {
  if (!body || typeof body !== "object" || Array.isArray(body)) throw new BlackjackError("Invalid request.");
  const { action, requestId, amount, roundId, version } = body as Record<string, unknown>;
  if (!isId(requestId)) throw new BlackjackError("Invalid request ID.");
  if (action === "deal" && typeof amount === "number") return { action, requestId, amount };
  if ((action === "hit" || action === "stand" || action === "double") &&
      isId(roundId) && typeof version === "number" && Number.isInteger(version) && version >= 0 && version <= 52) {
    return { action, requestId, roundId, version };
  }
  throw new BlackjackError("Invalid Blackjack action.");
}

async function player() {
  const client = await createClient();
  const { data } = await client.auth.getClaims();
  if (!data?.claims?.sub) throw new BlackjackError("Sign in to play Blackjack.", 401);
  return data.claims.sub;
}

const headers = { "Cache-Control": "no-store" };

function errorResponse(error: unknown) {
  if (error instanceof BlackjackError) return NextResponse.json({ error: error.message }, { status: error.status, headers });
  console.error("Blackjack request failed:", error instanceof Error ? error.name : "Unknown error");
  return NextResponse.json({ error: "Could not complete the Blackjack request. Please retry." }, { status: 503, headers });
}

export async function GET() {
  try {
    return NextResponse.json(await getBlackjackState(await player()), { headers });
  } catch (error) { return errorResponse(error); }
}

export async function POST(request: Request) {
  try {
    if (!request.headers.get("content-type")?.startsWith("application/json")) {
      throw new BlackjackError("Expected a JSON request.", 415);
    }
    const userId = await player();
    const input = parse(await request.json().catch(() => null));
    return NextResponse.json(await applyBlackjackRequest(userId, input), { headers });
  } catch (error) { return errorResponse(error); }
}
