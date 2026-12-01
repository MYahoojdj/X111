import { NextResponse } from "next/server";
import { claimDailyReward, getDailyRewardStatus } from "@/lib/daily-reward.server";
import { checkRateLimit } from "@/lib/rate-limit";
import { createClient } from "@/lib/supabase/server";

const headers = { "Cache-Control": "private, no-store" };

async function currentUserId() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  return data?.claims?.sub;
}

export async function GET() {
  try {
    return NextResponse.json(await getDailyRewardStatus(await currentUserId()), { headers });
  } catch (error) {
    console.error("[daily-reward/status]", error);
    return NextResponse.json({ error: "Unable to load today’s reward." }, { status: 500, headers });
  }
}

export async function POST(request: Request) {
  try {
    const userId = await currentUserId();
    if (!userId) return NextResponse.json({ error: "Log in to claim your reward." }, { status: 401, headers });
    if (!checkRateLimit(`daily-reward:${userId}`, 10, 60_000)) {
      return NextResponse.json({ error: "Too many attempts. Please try again in a minute." }, { status: 429, headers });
    }

    const body = await request.json().catch(() => null);
    if (request.headers.get("content-type")?.split(";", 1)[0] !== "application/json" ||
      typeof body?.day !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(body.day)) {
      return NextResponse.json({ error: "Invalid reward claim." }, { status: 400, headers });
    }

    const result = await claimDailyReward(userId, body.day);
    switch (result.code) {
      case "claimed":
        return NextResponse.json(result.status, { headers });
      case "deposit_required":
        return NextResponse.json({ code: result.code }, { status: 403, headers });
      case "account_ineligible":
        return NextResponse.json({ error: "This account cannot claim rewards." }, { status: 403, headers });
      case "day_changed":
        return NextResponse.json({ code: result.code }, { status: 409, headers });
    }
  } catch (error) {
    console.error("[daily-reward/claim]", error);
    return NextResponse.json({ error: "Unable to claim today’s reward. Please try again." }, { status: 500, headers });
  }
}
