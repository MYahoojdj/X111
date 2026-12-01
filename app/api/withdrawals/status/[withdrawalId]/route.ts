import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { db } from "@/lib/db";
import { withdrawals } from "@/lib/supabase/schema";
import { and, eq } from "drizzle-orm";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ withdrawalId: string }> },
) {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { withdrawalId } = await params;
  const [row] = await db.select({
    status: withdrawals.status,
    amount: withdrawals.amount,
    rejection_reason: withdrawals.rejection_reason,
  }).from(withdrawals)
    .where(and(eq(withdrawals.id, withdrawalId), eq(withdrawals.user_id, auth.claims.sub as string))).limit(1);
  if (!row) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({
    ...row,
    rejection_reason: row.status === "failed" ? "We could not complete your withdrawal." : row.rejection_reason,
  });
}
