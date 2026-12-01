import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { db } from "@/lib/db";
import { withdrawals, wallets, transactions, profiles } from "@/lib/supabase/schema";
import { and, eq, gte, sql } from "drizzle-orm";
import { getOrCreateWallet } from "@/lib/actions/wallet";
import { isActiveWithdrawalMethod } from "@/lib/actions/payment-accounts";
import { isPaymentGateway } from "@/lib/manual-payments";
import { notifyWithdrawal } from "@/lib/notifications/discord";
import { MIN_WITHDRAWAL, MAX_WITHDRAWAL, WITHDRAW_MIN_TOTAL_DEPOSIT, fmtPkr } from "@/lib/finance-limits";
import { maskPaymentDestination } from "@/lib/payment-privacy";

export async function POST(req: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: auth } = await supabase.auth.getClaims();
    if (!auth?.claims) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const userId = auth.claims.sub as string;
    const { method, amount, destination, currency = "PKR", accountName } = await req.json();
    if (!isPaymentGateway(method) || typeof destination !== "string" || !destination.trim() ||
        destination.trim().length > 128 || currency !== "PKR") {
      return NextResponse.json({ error: "Choose a payment method and enter a valid payout destination." }, { status: 400 });
    }

    const numAmount = typeof amount === "number" || typeof amount === "string" ? Number(amount) : NaN;
    if (!Number.isFinite(numAmount) || Number(numAmount.toFixed(2)) !== numAmount ||
        numAmount < MIN_WITHDRAWAL || numAmount > MAX_WITHDRAWAL) {
      return NextResponse.json(
        { error: `Withdrawal must be between ${fmtPkr(MIN_WITHDRAWAL)} and ${fmtPkr(MAX_WITHDRAWAL)}.` },
        { status: 400 },
      );
    }
    if (!await isActiveWithdrawalMethod(method)) {
      return NextResponse.json({ error: "This withdrawal method is unavailable. Choose another." }, { status: 400 });
    }

    const payoutDestination = destination.trim();
    const payeeName = typeof accountName === "string" ? accountName.trim().slice(0, 128) : "";
    const payoutAmount = numAmount.toFixed(2);
    const wallet = await getOrCreateWallet(userId);
    const [profile] = await db.select({ held: profiles.withdrawals_held })
      .from(profiles).where(eq(profiles.id, userId)).limit(1);

    const result = await db.transaction(async (tx) => {
      const [locked] = await tx.select().from(wallets).where(eq(wallets.id, wallet.id)).for("update");
      if (!locked || locked.is_locked) return { error: "This wallet is currently locked for withdrawals." };
      const totalDeposited = Number(locked.total_deposited);
      if (totalDeposited < WITHDRAW_MIN_TOTAL_DEPOSIT) {
        return { error: `Withdrawals unlock after ${fmtPkr(WITHDRAW_MIN_TOTAL_DEPOSIT)} in total deposits. Your total is ${fmtPkr(totalDeposited)}.` };
      }

      const [updated] = await tx.update(wallets).set({
        balance: sql`${wallets.balance} - ${payoutAmount}::numeric`,
        total_withdrawn: sql`${wallets.total_withdrawn} + ${payoutAmount}::numeric`,
        updated_at: new Date(),
      }).where(and(eq(wallets.id, locked.id), gte(wallets.balance, payoutAmount)))
        .returning({ balance: wallets.balance });
      if (!updated) return { error: "Insufficient balance." };

      const [withdrawal] = await tx.insert(withdrawals).values({
        user_id: userId,
        wallet_id: locked.id,
        amount: payoutAmount,
        currency,
        method,
        destination: payoutDestination,
        status: "pending",
        metadata: {
          acct_name: payeeName || null,
          ...(profile?.held && { hold: true, manual_reason: "Withdrawals are on hold for this player" }),
        },
      }).returning({ id: withdrawals.id });

      await tx.insert(transactions).values({
        wallet_id: locked.id,
        type: "withdrawal",
        amount: payoutAmount,
        balance_before: locked.balance,
        balance_after: updated.balance,
        reference_type: "withdrawal",
        reference_id: withdrawal.id,
        description: `Withdrawal via ${method} to ${maskPaymentDestination(payoutDestination)}`,
      });
      return { withdrawalId: withdrawal.id };
    });

    if (!result.withdrawalId) return NextResponse.json({ error: result.error }, { status: 400 });
    notifyWithdrawal(result.withdrawalId, "withdrawal_requested",
      profile?.held ? { reason: "Withdrawals are on hold for this player. Review the request in Finance." } : {});
    return NextResponse.json({ status: "pending", withdrawalId: result.withdrawalId });
  } catch (error) {
    console.error("[withdrawals/initiate]", error);
    return NextResponse.json({ error: "Unable to submit the withdrawal. Try again in a moment." }, { status: 500 });
  }
}
