import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { db } from "@/lib/db";
import { bets, game_rounds, transactions, wallets } from "@/lib/supabase/schema";
import { eq, desc } from "drizzle-orm";
import { getUserDeposits } from "@/lib/actions/deposits";
import { getUserWithdrawals } from "@/lib/actions/withdrawals";
import { sanitizeTowerCrashOutcome } from "@/lib/games/tower-crash-public";
import { colourRecordLabel } from "@/lib/games/colour-prediction";
import { nexSlotsRecordLabel } from "@/lib/games/nex-slots";
import { maskPaymentDestination, maskWithdrawalDescription } from "@/lib/payment-privacy";

export async function GET() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub as string | undefined;
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const [wallet] = await db
    .select()
    .from(wallets)
    .where(eq(wallets.user_id, userId))
    .limit(1);

  if (!wallet) {
    return NextResponse.json({
      transactions: [],
      bets: [],
      deposits: [],
      withdrawals: [],
      wallet: null,
    });
  }

  const [txRes, betRes, depositRes, withdrawalRes] = await Promise.allSettled([
    db
      .select()
      .from(transactions)
      .where(eq(transactions.wallet_id, wallet.id))
      .orderBy(desc(transactions.created_at))
      .limit(50),
    db
      .select({
        id: bets.id,
        amount: bets.amount,
        payout: bets.payout,
        profit: bets.profit,
        status: bets.status,
        choice: bets.choice,
        created_at: bets.created_at,
        outcome: game_rounds.outcome,
        multiplier: game_rounds.multiplier,
        game_type: game_rounds.game_type,
      })
      .from(bets)
      .innerJoin(game_rounds, eq(bets.round_id, game_rounds.id))
      .where(eq(bets.user_id, userId))
      .orderBy(desc(bets.created_at))
      .limit(50),
    getUserDeposits(userId),
    getUserWithdrawals(userId),
  ]);

  return NextResponse.json({
    // Player-facing records never receive a reusable payout destination.
    // This also protects legacy descriptions written before masking existed.
    transactions: txRes.status === "fulfilled" ? txRes.value.map((row) => ({
      ...row,
      description: row.type === "withdrawal"
        ? maskWithdrawalDescription(row.description)
        : row.description,
    })) : [],
    bets:         betRes.status     === "fulfilled" ? betRes.value.map((row) => {
      if (row.game_type === "tower-crash") {
        return { ...row, outcome: sanitizeTowerCrashOutcome(row.outcome), record_status: row.status === "placed" ? "in_progress" : "settled" };
      }
      if (row.game_type === "colour-prediction") {
        return { ...row, record_status: row.status === "placed" ? "pending" : "settled", record_label: colourRecordLabel(row.choice, row.outcome) };
      }
      if (row.game_type === "nex-slots") {
        return { ...row, record_label: nexSlotsRecordLabel(row.payout, row.outcome) };
      }
      return row;
    }) : [],
    deposits:     depositRes.status === "fulfilled" ? depositRes.value : [],
    withdrawals: withdrawalRes.status === "fulfilled" ? withdrawalRes.value.map((row) => ({
      ...row,
      destination: maskPaymentDestination(row.destination),
    })) : [],
    wallet: {
      balance: Number(wallet.balance),
      total_deposited: Number(wallet.total_deposited),
      total_withdrawn: Number(wallet.total_withdrawn),
      total_won: Number(wallet.total_won),
      total_wagered: Number(wallet.total_wagered),
      currency: wallet.currency,
      is_locked: wallet.is_locked,
    },
  });
}
