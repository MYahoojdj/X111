import "server-only";

import { createHash } from "node:crypto";
import { and, desc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { assertGamePlayable } from "@/lib/games-registry";
import { bets, game_rounds, profiles, transactions, wallets } from "@/lib/supabase/schema";
import { formatPkrMinor, parsePkrMinor } from "@/lib/games/tower-crash";
import { waitForAviatorCrash } from "@/lib/games/aviator-settlement";
import { crashFromSeed, flightDeckOutcomes, flightDeckRoundFromNumber } from "@/lib/games/flight-deck-clock";
import { flightDeckCashout, flightDuration, type BetSlot, type FlightDeckSettlement, type FlightDeckReceipt } from "@/lib/games/flight-deck";

const GAME = "flight-deck";
type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
type Wallet = typeof wallets.$inferSelect;
type Bet = typeof bets.$inferSelect;
type Choice = { slot: BetSlot; target: number | null; cashedOutAt: number | null };
type Round = Pick<typeof game_rounds.$inferSelect, "id" | "outcome" | "server_seed">;
type RoundInfo = { round: number; flightAt: number };

function roundId(userId: string, round: number) {
  const hash = createHash("sha256").update(`${GAME}:settlement:${userId}:${round}`).digest("hex");
  return `${hash.slice(0, 8)}-${hash.slice(8, 12)}-8${hash.slice(13, 16)}-8${hash.slice(17, 20)}-${hash.slice(20, 32)}`;
}

const pkWallet = (userId: string) => and(eq(wallets.user_id, userId), eq(wallets.currency, "PKR"));

async function changeWallet(tx: Tx, wallet: Wallet, id: string, amount: bigint, kind: "stake" | "payout") {
  if (amount === BigInt(0)) return;
  const before = parsePkrMinor(wallet.balance);
  const after = before + amount;
  const wagered = parsePkrMinor(wallet.total_wagered);
  const won = parsePkrMinor(wallet.total_won);
  const balance = formatPkrMinor(after);
  const total_wagered = formatPkrMinor(kind === "payout" ? wagered : wagered - amount);
  const total_won = formatPkrMinor(kind === "payout" ? won + amount : won);
  await tx.update(wallets).set({ balance, total_wagered, total_won, updated_at: new Date() })
    .where(eq(wallets.id, wallet.id));
  await tx.insert(transactions).values({
    wallet_id: wallet.id, type: "bet", amount: formatPkrMinor(amount),
    balance_before: formatPkrMinor(before), balance_after: balance,
    reference_type: "game_round", reference_id: id, description: `${GAME} — ${kind}`,
  });
  Object.assign(wallet, { balance, total_wagered, total_won });
}

async function settleBet(tx: Tx, wallet: Wallet, bet: Bet, multiplier: number | null) {
  const stake = parsePkrMinor(bet.amount);
  const payout = multiplier === null ? BigInt(0) : (stake * BigInt(Math.round(multiplier * 100)) + BigInt(50)) / BigInt(100);
  await changeWallet(tx, wallet, bet.round_id, payout, "payout");
  await tx.update(bets).set({
    payout: formatPkrMinor(payout), profit: formatPkrMinor(payout - stake), status: "settled",
    choice: { ...(bet.choice as Choice), cashedOutAt: multiplier },
  }).where(eq(bets.id, bet.id));
  return payout > BigInt(0);
}

async function finishRound(tx: Tx, wallet: Wallet, round: Round, now: number) {
  const { flightAt } = round.outcome as RoundInfo;
  const crashAt = crashFromSeed(round.server_seed);
  if (now < flightAt + flightDuration(crashAt)) return;
  const wagers = await tx.select().from(bets).where(eq(bets.round_id, round.id));
  let won = false;
  let played = false;
  for (const bet of wagers) {
    if (bet.status === "cancelled") continue;
    played = true;
    const target = (bet.choice as Choice).target;
    const win = bet.status === "placed"
      ? await settleBet(tx, wallet, bet, flightDeckCashout(flightAt, crashAt, target, now, false))
      : parsePkrMinor(bet.payout) > BigInt(0);
    won ||= win;
  }
  await tx.update(game_rounds).set({
    status: played ? "completed" : "cancelled", multiplier: crashAt.toFixed(4),
    completed_at: new Date(now), is_win_round: won,
  }).where(eq(game_rounds.id, round.id));
}

async function recoverRounds(tx: Tx, wallet: Wallet, now: number) {
  const rounds = await tx.selectDistinct({ id: game_rounds.id, outcome: game_rounds.outcome, server_seed: game_rounds.server_seed })
    .from(bets).innerJoin(game_rounds, eq(bets.round_id, game_rounds.id))
    .where(and(eq(bets.user_id, wallet.user_id), eq(game_rounds.game_type, GAME), eq(game_rounds.status, "pending")));
  for (const round of rounds) await finishRound(tx, wallet, round, now);
}

export class FlightDeckSettlementError extends Error {}

export async function settleFlightDeck(userId: string, input: FlightDeckSettlement): Promise<FlightDeckReceipt> {
  const now = Date.now();
  const round = flightDeckRoundFromNumber(input.round, now);
  if (!round || now - round.crashesAt > 86_400_000 || round.crashesAt - now > 1000) {
    throw new FlightDeckSettlementError("Round is unavailable for settlement");
  }
  if (input.bets.some(({ cashedOutAt }) => cashedOutAt !== null && cashedOutAt >= round.crashAt)) {
    throw new FlightDeckSettlementError("Invalid cash-out multiplier");
  }
  const outcomes = flightDeckOutcomes(round, input.bets);
  const stake = BigInt(input.bets.reduce((total, bet) => total + bet.stake, 0)) * BigInt(100);
  const id = roundId(userId, round.number);
  await assertGamePlayable(GAME);
  await waitForAviatorCrash(round.crashesAt);

  return db.transaction(async (tx) => {
    // The wallet lock serializes both duplicate settlement requests and other spending.
    const [wallet] = await tx.select().from(wallets).where(pkWallet(userId)).for("update");
    if (!wallet) throw new FlightDeckSettlementError("Wallet not found");
    await recoverRounds(tx, wallet, Date.now());

    const [existing] = await tx.select({ id: game_rounds.id }).from(game_rounds).where(eq(game_rounds.id, id));
    if (!existing) {
      const [profile] = await tx.select({ banned: profiles.is_banned, role: profiles.role }).from(profiles)
        .where(eq(profiles.id, userId));
      if (!profile || profile.banned || profile.role === "admin" || profile.role === "superadmin" || wallet.is_locked) {
        throw new FlightDeckSettlementError("Wagering unavailable");
      }
      if (parsePkrMinor(wallet.balance) < stake) throw new FlightDeckSettlementError("Insufficient balance");

      const seed = `flight-deck-clock:${round.number}`;
      await tx.insert(game_rounds).values({
        id, game_type: GAME, nonce: round.number, server_seed: seed,
        server_seed_hash: createHash("sha256").update(seed).digest("hex"),
        house_edge: "0.0500", multiplier: round.crashAt.toFixed(4),
        outcome: { round: round.number, flightAt: round.flightAt, settlementOnly: true },
        is_win_round: outcomes.some((bet) => bet.payout > 0),
        status: "completed", completed_at: new Date(),
      });
      await changeWallet(tx, wallet, id, -stake, "stake");
      await tx.insert(bets).values(outcomes.map((bet) => ({
        user_id: userId, round_id: id, currency: "PKR",
        amount: bet.stake.toFixed(2), payout: bet.payout.toFixed(2),
        profit: (bet.payout - bet.stake).toFixed(2), status: "settled",
        choice: { slot: bet.slot, target: bet.target, cashedOutAt: bet.multiplier } satisfies Choice,
      })));
      const payout = outcomes.reduce((total, bet) => total + parsePkrMinor(bet.payout.toFixed(2)), BigInt(0));
      await changeWallet(tx, wallet, id, payout, "payout");
    }

    const settled = await tx.select().from(bets).where(and(eq(bets.round_id, id), eq(bets.user_id, userId)))
      .orderBy(desc(bets.created_at));
    return {
      balance: Number(wallet.balance),
      bets: settled.map((bet) => {
        const { slot, target, cashedOutAt } = bet.choice as Choice;
        return {
          id: bet.id, round: round.number, slot, stake: Number(bet.amount),
          target, multiplier: cashedOutAt, payout: Number(bet.payout),
        };
      }),
    };
  });
}
