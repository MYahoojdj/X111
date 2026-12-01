import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { db } from "@/lib/db";
import { deposits } from "@/lib/supabase/schema";
import { eq, and } from "drizzle-orm";
import { getDepositBonus } from "@/lib/finance-limits";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ depositId: string }> },
) {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { depositId } = await params;
  const [deposit] = await db.select({
    status: deposits.status,
    amount: deposits.amount,
    metadata: deposits.metadata,
  }).from(deposits)
    .where(and(eq(deposits.id, depositId), eq(deposits.user_id, auth.claims.sub as string))).limit(1);
  return deposit
    ? NextResponse.json({ status: deposit.status, amount: deposit.amount, bonus: getDepositBonus(deposit.metadata) })
    : NextResponse.json({ error: "Not found" }, { status: 404 });
}
