import { db } from "@/lib/db";
import { withdrawals, wallets, transactions } from "@/lib/supabase/schema";
import { eq, sql } from "drizzle-orm";
import { notifyWithdrawal } from "@/lib/notifications/discord";
import { canReviewWithdrawal } from "@/lib/manual-payments";

export type SettleResult = "settled" | "already" | "not_found";

type Json = Record<string, unknown>;

const mergeMeta = (existing: unknown, patch: Json): Json => ({
  ...((existing ?? {}) as Json),
  ...patch,
});

// A concurrent rejection or another approval can settle the request only once.
export async function settleWithdrawalSuccess(
  withdrawalId: string,
  opts: { gatewayRef?: string | null; meta?: Json; reviewedBy?: string; actor?: string } = {}
): Promise<SettleResult> {
  const result = await db.transaction(async (tx): Promise<SettleResult> => {
    const [withdrawal] = await tx
      .select()
      .from(withdrawals)
      .where(eq(withdrawals.id, withdrawalId))
      .for("update");

    if (!withdrawal) return "not_found";
    if (!canReviewWithdrawal(withdrawal.status, withdrawal.metadata)) return "already";

    await tx
      .update(withdrawals)
      .set({
        status: "completed",
        gateway_ref: opts.gatewayRef ?? withdrawal.gateway_ref,
        reviewed_by: opts.reviewedBy ?? withdrawal.reviewed_by,
        processed_at: new Date(),
        metadata: mergeMeta(withdrawal.metadata, { ...opts.meta, settled_at: new Date().toISOString() }),
      })
      .where(eq(withdrawals.id, withdrawal.id));

    return "settled";
  });
  if (result === "settled") notifyWithdrawal(withdrawalId, "withdrawal_completed", { actor: opts.actor });
  return result;
}

/**
 * An admin turned a withdrawal down: return the money to the player and take it
 * back off their lifetime withdrawn total. Runs at most once per withdrawal,
 * hence the status guard inside the lock.
 */
export async function refundWithdrawal(
  withdrawalId: string,
  reason: string,
  opts: { reviewedBy?: string; actor?: string; meta?: Json } = {}
): Promise<SettleResult> {
  const result = await db.transaction(async (tx): Promise<SettleResult> => {
    const [withdrawal] = await tx
      .select()
      .from(withdrawals)
      .where(eq(withdrawals.id, withdrawalId))
      .for("update");

    if (!withdrawal) return "not_found";
    if (!canReviewWithdrawal(withdrawal.status, withdrawal.metadata)) return "already";

    const amount = withdrawal.amount;

    const [wallet] = await tx
      .select()
      .from(wallets)
      .where(eq(wallets.id, withdrawal.wallet_id))
      .for("update");

    if (!wallet) return "not_found";

    const [updatedWallet] = await tx.update(wallets).set({
      balance: sql`${wallets.balance} + ${amount}::numeric`,
      total_withdrawn: sql`greatest(0, ${wallets.total_withdrawn} - ${amount}::numeric)`,
      updated_at: new Date(),
    }).where(eq(wallets.id, wallet.id)).returning({ balance: wallets.balance });

    await tx.insert(transactions).values({
      wallet_id: wallet.id,
      type: "withdrawal_refund",
      amount,
      balance_before: wallet.balance,
      balance_after: updatedWallet.balance,
      reference_type: "withdrawal",
      reference_id: withdrawal.id,
      description: `Withdrawal rejected — ${reason}`,
    });

    await tx
      .update(withdrawals)
      .set({
        status: "rejected",
        rejection_reason: reason,
        reviewed_by: opts.reviewedBy ?? withdrawal.reviewed_by,
        processed_at: new Date(),
        metadata: mergeMeta(withdrawal.metadata, { ...opts.meta, refunded_at: new Date().toISOString() }),
      })
      .where(eq(withdrawals.id, withdrawal.id));

    return "settled";
  });
  if (result === "settled") notifyWithdrawal(withdrawalId, "withdrawal_failed", { reason, actor: opts.actor });
  return result;
}
