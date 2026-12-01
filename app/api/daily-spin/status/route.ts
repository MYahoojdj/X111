import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getDailySpinStatus } from "@/lib/daily-spin.server";

export const dynamic = "force-dynamic";

export async function GET() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub as string | undefined;
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    return NextResponse.json(await getDailySpinStatus(userId), {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    console.error("[daily-spin/status]", error);
    return NextResponse.json({ error: "Unable to load Daily Free Spin." }, { status: 500 });
  }
}
