import crypto from "node:crypto";
import { and, eq, or, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { createClient } from "@/lib/supabase/server";
import { wallets, game_rounds, bets, transactions } from "@/lib/supabase/schema";
import { assertGamePlayable } from "@/lib/games-registry";
import { validateAviatorSettlement, waitForAviatorCrash, type AviatorSettlement } from "@/lib/games/aviator-settlement";

export async function settleAviatorRound(input: AviatorSettlement) {
  const client = await createClient();
  const { data } = await client.auth.getClaims();
  const userId = data?.claims?.sub as string | undefined;
  if (!userId) throw new Error("Unauthorized");
  const result = validateAviatorSettlement(input, Date.now(), true);
  await assertGamePlayable("skyrise");
  // Do not reject/retry a valid request because the browser's clock is ahead.
  // Hold this same request; no wallet lock or money movement happens while waiting.
  await waitForAviatorCrash(result.round.crashesAt);
  return db.transaction(async (tx) => {
    const [wallet] = await tx.select().from(wallets).where(and(eq(wallets.user_id, userId), eq(wallets.currency, "PKR"))).for("update");
    if (!wallet) throw new Error("Wallet not found");
    // Wallet serialization makes retries and concurrent IDs for the same user's
    // clock round idempotent. Neither can debit or credit a second time.
    const [existing] = await tx.select().from(game_rounds).where(or(
      eq(game_rounds.id, input.roundId),
      and(eq(game_rounds.game_type, "skyrise"), sql`${game_rounds.outcome}->>'userId' = ${userId}`, or(sql`${game_rounds.outcome}->>'sequenceKey' = ${input.sequenceKey}`, sql`${game_rounds.outcome}->>'sequenceStartsAt' = ${String(result.round.startsAt)}`)),
    )).limit(1);
    if (existing) {
      const previous = existing.outcome as { userId?: string; sequenceKey?: string };
      if (previous.userId !== userId || previous.sequenceKey !== input.sequenceKey || existing.status !== "completed") throw new Error("Round ID conflict");
      return { roundId: existing.id, newBalance: Number(wallet.balance), replayed: true };
    }
    const before = Number(wallet.balance);
    if (before < result.stake) throw new Error("Insufficient balance");
    const afterStake = Math.round((before - result.stake) * 100) / 100;
    const newBalance = Math.round((afterStake + result.payout) * 100) / 100;
    const seed = `aviator-clock:${input.sequenceKey}`;
    await tx.insert(game_rounds).values({
      id: input.roundId, game_type: "skyrise", server_seed: seed,
      server_seed_hash: crypto.createHash("sha256").update(seed).digest("hex"),
      client_seed: "nex11", nonce: result.round.index, multiplier: result.round.crashAt.toFixed(4), house_edge: "0.0000",
      outcome: { userId, variant: "aviator", sequenceKey: input.sequenceKey, sequenceStartsAt: result.round.startsAt, crashAt: result.round.crashAt, bets: input.bets, betOutcomes: result.outcomes, status: "completed", settlementOnly: true },
      is_win_round: result.payout > 0, status: "completed", completed_at: new Date(),
    });
    await tx.update(wallets).set({ balance: String(newBalance), total_wagered: String(Number(wallet.total_wagered) + result.stake), total_won: String(Number(wallet.total_won) + result.payout), updated_at: new Date() }).where(eq(wallets.id, wallet.id));
    await tx.insert(bets).values(result.outcomes.map((bet) => ({ user_id: userId, round_id: input.roundId, amount: bet.amount.toFixed(2), currency: "PKR", choice: { slot: bet.slot, cashedOutAt: bet.cashedOutAt }, payout: bet.payout.toFixed(2), profit: bet.profit.toFixed(2), status: "settled" })));
    const ledger = [{ wallet_id: wallet.id, type: "bet" as const, amount: (-result.stake).toFixed(2), balance_before: before.toFixed(2), balance_after: afterStake.toFixed(2), reference_type: "game_round", reference_id: input.roundId, description: "skyrise — bet placed" }];
    if (result.payout > 0) ledger.push({ ...ledger[0], amount: result.payout.toFixed(2), balance_before: afterStake.toFixed(2), balance_after: newBalance.toFixed(2), description: "skyrise — payout" });
    await tx.insert(transactions).values(ledger);
    return { roundId: input.roundId, newBalance, replayed: false };
  });
}
