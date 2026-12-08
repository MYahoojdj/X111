import crypto from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { assertGamePlayable } from "@/lib/games-registry";
import { createClient } from "@/lib/supabase/server";
import { bets, game_rounds, transactions, wallets } from "@/lib/supabase/schema";
import { DT_ZONES, normalizeDtBets } from "@/lib/games/dragon-tiger";
import {
  DtSettlementError, dtClockOdds, dtSettlementAmounts, validateDtSettlement,
} from "@/lib/games/dragon-tiger-sequence";

function walletRoundId(userId: string, roundNumber: number) {
  const bytes = crypto.createHash("sha256").update(`dragon-tiger-clock:${userId}:${roundNumber}`).digest().subarray(0, 16);
  bytes[6] = (bytes[6] & 0x0f) | 0x80;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = bytes.toString("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export async function settleDragonTigerRound(input: unknown) {
  const { roundNumber, bets: stakes, outcome } = validateDtSettlement(input, Date.now());
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) throw new DtSettlementError("Unauthorized");
  try {
    await assertGamePlayable("dragon-tiger");
  } catch (error) {
    throw new DtSettlementError(error instanceof Error ? error.message : "Game unavailable");
  }

  const roundId = walletRoundId(userId, roundNumber);
  const amounts = dtSettlementAmounts(stakes, outcome);

  return db.transaction(async (tx) => {
    const [wallet] = await tx.select().from(wallets)
      .where(and(eq(wallets.user_id, userId), eq(wallets.currency, "PKR"))).for("update");
    if (!wallet) throw new DtSettlementError("Wallet not found. Please make a deposit first.");
    const balanceBefore = Number(wallet.balance);

    // The wallet lock serializes settlement for this player. The round ID stays
    // the same across tabs and retries, so only one ledger entry can be created.
    const [existing] = await tx.select({
      gameType: game_rounds.game_type,
      status: game_rounds.status,
      outcome: game_rounds.outcome,
    }).from(game_rounds).where(eq(game_rounds.id, roundId));
    if (existing) {
      const stored = existing.outcome as { userId?: string; roundNumber?: number; bets?: unknown } | null;
      const storedStakes = normalizeDtBets(stored?.bets);
      if (
        existing.gameType !== "dragon-tiger" || existing.status !== "completed" ||
        stored?.userId !== userId || stored.roundNumber !== roundNumber || !storedStakes ||
        DT_ZONES.some((zone) => storedStakes[zone] !== stakes[zone])
      ) {
        throw new DtSettlementError("This round already has a different settlement.");
      }
      return { roundId, roundNumber, ...outcome, ...amounts, newBalance: balanceBefore, replayed: true };
    }

    if (balanceBefore < amounts.totalStaked) throw new DtSettlementError("Insufficient balance.");

    const [{ nonce }] = await tx.select({ nonce: sql<number>`count(*)::int` })
      .from(bets).where(eq(bets.user_id, userId));
    const { expectedRtp, winProbability } = dtClockOdds(stakes);
    const seed = `dragon-tiger-clock:${roundNumber}`;
    const balanceAfter = Number((balanceBefore + amounts.profit).toFixed(2));
    const settledAt = new Date();

    await tx.insert(game_rounds).values({
      id: roundId,
      game_type: "dragon-tiger",
      server_seed: seed,
      server_seed_hash: crypto.createHash("sha256").update(seed).digest("hex"),
      client_seed: "nex11",
      nonce,
      outcome: { userId, roundNumber, bets: stakes, ...outcome },
      multiplier: (amounts.payout / amounts.totalStaked).toFixed(4),
      house_edge: (1 - expectedRtp).toFixed(4),
      win_probability: winProbability.toFixed(2),
      effective_win_probability: winProbability.toFixed(2),
      expected_rtp: expectedRtp.toFixed(4),
      is_win_round: amounts.won,
      status: "completed",
      completed_at: settledAt,
    });

    const [bet] = await tx.insert(bets).values({
      user_id: userId,
      round_id: roundId,
      amount: amounts.totalStaked.toFixed(2),
      currency: "PKR",
      choice: { bets: stakes },
      payout: amounts.payout.toFixed(2),
      profit: amounts.profit.toFixed(2),
      status: "settled",
    }).returning({ id: bets.id });

    await tx.update(wallets).set({
      balance: balanceAfter.toFixed(2),
      total_wagered: (Number(wallet.total_wagered) + amounts.totalStaked).toFixed(2),
      total_won: amounts.won ? (Number(wallet.total_won) + amounts.payout).toFixed(2) : wallet.total_won,
      updated_at: settledAt,
    }).where(eq(wallets.id, wallet.id));

    await tx.insert(transactions).values({
      wallet_id: wallet.id,
      type: "bet",
      amount: amounts.profit.toFixed(2),
      balance_before: balanceBefore.toFixed(2),
      balance_after: balanceAfter.toFixed(2),
      reference_type: "bet",
      reference_id: bet.id,
      description: `dragon-tiger — ${outcome.winner} (${amounts.won ? "win" : "loss"})`,
    });

    return { roundId, roundNumber, ...outcome, ...amounts, newBalance: balanceAfter, replayed: false };
  });
}
