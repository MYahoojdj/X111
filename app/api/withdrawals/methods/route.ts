import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getActiveWithdrawalMethods } from "@/lib/actions/payment-accounts";

export async function GET() {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  return NextResponse.json({ methods: await getActiveWithdrawalMethods() });
}
