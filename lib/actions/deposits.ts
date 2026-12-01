import { db } from "@/lib/db";
import { deposits, payment_accounts } from "@/lib/supabase/schema";
import { CRYPTO_QUOTE_STATUS } from "@/lib/crypto-deposits";
import { and, desc, eq, ne, sql } from "drizzle-orm";

export async function getUserDeposits(userId: string) {
  // Explicit columns — never ship the base64 proof_url in the history payload.
  // Joins the account so the history view can show the method (JazzCash, etc.).
  return db
    .select({
      id: deposits.id,
      amount: deposits.amount,
      bonus: sql<number | null>`CASE WHEN jsonb_typeof(${deposits.metadata}->'deposit_bonus') = 'number'
        THEN (${deposits.metadata}->>'deposit_bonus')::numeric END`.mapWith(Number),
      currency: deposits.currency,
      status: deposits.status,
      gateway_ref: deposits.gateway_ref,
      payment_account_id: deposits.payment_account_id,
      gateway: payment_accounts.gateway,
      account_label: payment_accounts.label,
      created_at: deposits.created_at,
      confirmed_at: deposits.confirmed_at,
    })
    .from(deposits)
    .leftJoin(payment_accounts, eq(payment_accounts.id, deposits.payment_account_id))
    .where(and(eq(deposits.user_id, userId), ne(deposits.status, CRYPTO_QUOTE_STATUS)))
    .orderBy(desc(deposits.created_at))
    .limit(20);
}
