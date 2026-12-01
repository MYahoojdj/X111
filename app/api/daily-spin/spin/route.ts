import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import {
  DailySpinAlreadyClaimedError,
  DailySpinDepositRequiredError,
  performDailySpin,
} from "@/lib/daily-spin.server";
import { checkRateLimit } from "@/lib/rate-limit";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub as string | undefined;
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const forwarded = request.headers.get("x-forwarded-for");
  const ip = forwarded?.split(",")[0]?.trim() || request.headers.get("x-real-ip");
  if (!checkRateLimit(`${userId}:${ip ?? "unknown"}`, 6, 60_000)) {
    return NextResponse.json({ error: "Too many attempts. Please wait a minute." }, { status: 429 });
  }

  let body: { idempotencyKey?: unknown };
  try { body = await request.json() as { idempotencyKey?: unknown }; }
  catch { return NextResponse.json({ error: "Invalid request." }, { status: 400 }); }
  if (typeof body.idempotencyKey !== "string" || !UUID.test(body.idempotencyKey)) {
    return NextResponse.json({ error: "A valid idempotency key is required." }, { status: 400 });
  }

  try {
    const result = await performDailySpin(userId, body.idempotencyKey, {
      ip,
      userAgent: request.headers.get("user-agent")?.slice(0, 500) ?? null,
      deviceFingerprint: request.headers.get("x-device-fingerprint")?.slice(0, 200) ?? null,
    });
    return NextResponse.json(result, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    if (error instanceof DailySpinAlreadyClaimedError) {
      return NextResponse.json({ error: error.message }, { status: 409 });
    }
    if (error instanceof DailySpinDepositRequiredError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    const message = error instanceof Error ? error.message : "Unable to complete spin.";
    const status = /cannot claim|unavailable/i.test(message) ? 403 : 500;
    console.error("[daily-spin/spin]", error);
    return NextResponse.json({ error: status === 500 ? "Unable to complete spin." : message }, { status });
  }
}
