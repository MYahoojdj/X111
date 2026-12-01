import { NextRequest, NextResponse } from "next/server";

import { ColourPredictionError, placeColourBet } from "@/lib/colour-prediction.server";
import { isColourMode, isColourSelection } from "@/lib/games/colour-prediction";
import { checkRateLimit } from "@/lib/rate-limit";
import { createClient } from "@/lib/supabase/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

type BetBody = {
  mode?: unknown;
  selection?: unknown;
  amount?: unknown;
  idempotencyKey?: unknown;
  periodNumber?: unknown;
};

const json = (body: unknown, status = 200) => NextResponse.json(body, {
  status,
  headers: { "Cache-Control": "private, no-store" },
});

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub as string | undefined;
  if (!userId) return json({ error: "Unauthorized" }, 401);

  const forwarded = request.headers.get("x-forwarded-for");
  const ip = forwarded?.split(",")[0]?.trim() || request.headers.get("x-real-ip") || "unknown";
  if (!checkRateLimit(`colour-bet:${userId}:${ip}`, 30, 60_000)) {
    return json({ error: "Too many bets. Please wait a minute." }, 429);
  }

  let body: BetBody;
  try {
    body = await request.json() as BetBody;
  } catch {
    return json({ error: "Invalid request." }, 400);
  }
  if (!isColourMode(body.mode)) return json({ error: "Invalid mode." }, 400);
  if (!isColourSelection(body.selection)) return json({ error: "Invalid selection." }, 400);
  if (typeof body.amount !== "number") return json({ error: "Invalid amount." }, 400);
  if (typeof body.idempotencyKey !== "string" || !UUID.test(body.idempotencyKey)) {
    return json({ error: "A valid idempotency key is required." }, 400);
  }
  if (body.periodNumber !== undefined && (typeof body.periodNumber !== "string" || !/^\d{13}$/.test(body.periodNumber))) {
    return json({ error: "Invalid period." }, 400);
  }

  try {
    const result = await placeColourBet(userId, {
      mode: body.mode,
      selection: body.selection,
      amount: body.amount,
      idempotencyKey: body.idempotencyKey,
      periodNumber: body.periodNumber,
    });
    return json(result);
  } catch (error) {
    if (error instanceof ColourPredictionError) {
      return json({ error: error.message }, error.status);
    }
    const message = error instanceof Error ? error.message : "";
    if (/currently unavailable/i.test(message)) {
      return json({ error: message }, 403);
    }
    console.error("[colour-prediction/bet]", error);
    return json({ error: "Unable to place bet." }, 500);
  }
}
