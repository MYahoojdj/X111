import { NextRequest, NextResponse } from "next/server";

import { getColourState } from "@/lib/colour-prediction.server";
import { isColourMode } from "@/lib/games/colour-prediction";
import { checkRateLimit } from "@/lib/rate-limit";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const json = (body: unknown, status = 200) => NextResponse.json(body, {
  status,
  headers: { "Cache-Control": "private, no-store" },
});

export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub as string | undefined;
  if (!userId) return json({ error: "Unauthorized" }, 401);

  if (!checkRateLimit(`colour-state:${userId}`, 120, 60_000)) {
    return json({ error: "Too many requests. Please wait a moment." }, 429);
  }
  const mode = request.nextUrl.searchParams.get("mode") ?? "1m";
  if (!isColourMode(mode)) return json({ error: "Invalid mode." }, 400);

  try {
    return json(await getColourState(mode, userId));
  } catch (error) {
    console.error("[colour-prediction/state]", error);
    return json({ error: "Unable to load Colour Prediction." }, 500);
  }
}
