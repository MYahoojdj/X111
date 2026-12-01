import "server-only";

import { createHash, randomBytes } from "node:crypto";
import { and, desc, eq, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { MAX_BET, MIN_BET } from "@/lib/finance-limits";
import { play, type BlackjackAction, type BlackjackSnapshot, type Game } from "@/lib/games/blackjack";
import { publicBlackjackHand, replayBlackjack, type BlackjackRecord } from "@/lib/games/blackjack-deck";
import { formatPkrMinor, parsePkrMinor } from "@/lib/games/tower-crash";
import { bets, game_rounds, games, profiles, transactions, wallets } from "@/lib/supabase/schema";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
type Wallet = typeof wallets.$inferSelect;
type HandRow = Pick<typeof game_rounds.$inferSelect, "id" | "server_seed" | "outcome" | "status">;
type Deal = { action: "deal"; requestId: string; amount: number };
type Move = { action: BlackjackAction; requestId: string; roundId: string; version: number };
export type BlackjackRequest = Deal | Move;

export class BlackjackError extends Error {
  constructor(message: string, readonly status = 400) { super(message); }
}

const type = "blackjack";
const zero = BigInt(0);
const walletFor = (userId: string) => and(eq(wallets.user_id, userId), eq(wallets.currency, "PKR"));

async function findHand(tx: Tx, userId: string, roundId?: string) {
  const [hand] = await tx.select({ id: game_rounds.id, server_seed: game_rounds.server_seed, outcome: game_rounds.outcome, status: game_rounds.status })
    .from(bets).innerJoin(game_rounds, eq(bets.round_id, game_rounds.id))
    .where(and(eq(bets.user_id, userId), eq(bets.currency, "PKR"), eq(game_rounds.game_type, type), roundId ? eq(game_rounds.id, roundId) : undefined))
    .orderBy(desc(sql`${game_rounds.status} = 'pending'`), desc(bets.created_at), desc(game_rounds.id)).limit(1);
  return hand;
}

function storedRecord(hand: HandRow) {
  return (hand.outcome as { blackjack: BlackjackRecord }).blackjack;
}

function snapshot(wallet: Wallet, hand?: HandRow): BlackjackSnapshot {
  if (!hand) return { balance: wallet.balance, locked: wallet.is_locked, round: null };
  const record = storedRecord(hand);
  return {
    balance: wallet.balance,
    locked: wallet.is_locked,
    round: publicBlackjackHand(hand.id, record.moves.length, replayBlackjack(hand.server_seed, hand.id, record)),
  };
}

async function requireWagerAccess(tx: Tx, userId: string, wallet: Wallet) {
  const [profile] = await tx.select({ banned: profiles.is_banned, role: profiles.role }).from(profiles).where(eq(profiles.id, userId)).limit(1);
  if (!profile || profile.banned || profile.role === "admin" || profile.role === "superadmin" || wallet.is_locked) {
    throw new BlackjackError("This wallet cannot place wagers.", 403);
  }
}

async function recordMoney(tx: Tx, wallet: Wallet, roundId: string, stake: bigint, payout: bigint, action: Deal["action"] | Move["action"]) {
  const before = parsePkrMinor(wallet.balance);
  const afterStake = before - stake;
  const after = afterStake + payout;
  const balance = formatPkrMinor(after);

  if (stake === zero && payout === zero) return { ...wallet, balance };
  await tx.update(wallets).set({
    balance,
    total_wagered: formatPkrMinor(parsePkrMinor(wallet.total_wagered) + stake),
    total_won: formatPkrMinor(parsePkrMinor(wallet.total_won) + payout),
    updated_at: new Date(),
  }).where(eq(wallets.id, wallet.id));
  const base = { wallet_id: wallet.id, type: "bet", reference_type: "game_round", reference_id: roundId, metadata: { action } };
  if (stake > zero) {
    await tx.insert(transactions).values({ ...base, description: "blackjack — stake placed", amount: formatPkrMinor(-stake), balance_before: formatPkrMinor(before), balance_after: formatPkrMinor(afterStake) });
  }
  if (payout > zero) {
    await tx.insert(transactions).values({ ...base, description: "blackjack — settlement", amount: formatPkrMinor(payout), balance_before: formatPkrMinor(afterStake), balance_after: balance });
  }
  return { ...wallet, balance };
}

function roundFields(roundId: string, record: BlackjackRecord, game: Game) {
  const hand = publicBlackjackHand(roundId, record.moves.length, game);
  const complete = hand.phase === "complete";
  return {
    outcome: { blackjack: record, player: hand.player, dealer: hand.dealer, message: hand.message },
    multiplier: complete ? (hand.payout / hand.stake).toFixed(4) : null,
    status: complete ? "completed" : "pending",
    completed_at: complete ? new Date() : null,
  };
}

export async function getBlackjackState(userId: string): Promise<BlackjackSnapshot> {
  return db.transaction(async (tx) => {
    const [wallet] = await tx.select().from(wallets).where(walletFor(userId)).for("share").limit(1);
    if (!wallet) throw new BlackjackError("Balance unavailable.", 404);
    return snapshot(wallet, await findHand(tx, userId));
  });
}

export async function applyBlackjackRequest(userId: string, input: BlackjackRequest): Promise<BlackjackSnapshot> {
  return db.transaction(async (tx) => {
    // All Blackjack reads and writes for a player share the same lock as wallet debits.
    const [wallet] = await tx.select().from(wallets).where(walletFor(userId)).for("update").limit(1);
    if (!wallet) throw new BlackjackError("Balance unavailable.", 404);

    if (input.action === "deal") {
      if (!Number.isSafeInteger(input.amount) || input.amount < MIN_BET || input.amount > MAX_BET) {
        throw new BlackjackError("Choose a whole-number stake from " + MIN_BET + " to " + MAX_BET + ".");
      }
      const initialStake = input.amount * 100;
      const existing = await findHand(tx, userId, input.requestId);
      if (existing) {
        if (storedRecord(existing).initialStake !== initialStake) throw new BlackjackError("Request already used.", 409);
        return snapshot(wallet, await findHand(tx, userId));
      }
      const latest = await findHand(tx, userId);
      if (latest?.status === "pending") return snapshot(wallet, latest);
      await requireWagerAccess(tx, userId, wallet);
      const [gameStatus] = await tx.select({ status: games.status }).from(games).where(eq(games.slug, type)).limit(1);
      if (gameStatus && gameStatus.status !== "live") throw new BlackjackError("Blackjack is currently unavailable.", 409);
      if (parsePkrMinor(wallet.balance) < BigInt(initialStake)) throw new BlackjackError("Insufficient balance.");
      const seed = randomBytes(32).toString("hex");
      const record = { initialStake, moves: [] };
      const game = replayBlackjack(seed, input.requestId, record);
      const round = game.round!;
      const values = roundFields(input.requestId, record, game);
      await tx.insert(game_rounds).values({
        id: input.requestId, game_type: type, server_seed: seed, server_seed_hash: createHash("sha256").update(seed).digest("hex"),
        client_seed: input.requestId, nonce: 0, house_edge: "0.0000", created_at: sql`clock_timestamp()`, ...values,
      });
      await tx.insert(bets).values({
        user_id: userId, round_id: input.requestId, currency: "PKR", amount: formatPkrMinor(BigInt(round.stake)),
        payout: formatPkrMinor(BigInt(round.payout)), profit: formatPkrMinor(BigInt(round.payout - round.stake)), status: round.phase === "complete" ? "settled" : "placed",
        created_at: sql`clock_timestamp()`,
      });
      const updated = await recordMoney(tx, wallet, input.requestId, BigInt(initialStake), BigInt(round.payout), input.action);
      return { balance: updated.balance, locked: updated.is_locked, round: publicBlackjackHand(input.requestId, 0, game) };
    }

    const hand = await findHand(tx, userId, input.roundId);
    if (!hand) throw new BlackjackError("Hand not found.", 404);
    const record = storedRecord(hand);
    const previous = record.moves.findIndex((move) => move.requestId === input.requestId);
    if (previous !== -1) {
      if (previous !== input.version || record.moves[previous].action !== input.action) throw new BlackjackError("Request already used.", 409);
      return snapshot(wallet, await findHand(tx, userId));
    }
    if (hand.status !== "pending" || record.moves.length !== input.version) throw new BlackjackError("Hand changed. Reloading the current hand.", 409);
    const game = replayBlackjack(hand.server_seed, hand.id, record);
    const round = game.round!;
    const extraStake = input.action === "double" ? BigInt(round.stake) : zero;
    if (extraStake > zero) {
      if (round.stake * 2 > MAX_BET * 100) throw new BlackjackError("Doubling would exceed the stake limit.");
      await requireWagerAccess(tx, userId, wallet);
      if (parsePkrMinor(wallet.balance) < extraStake) throw new BlackjackError("Insufficient balance to double.");
    }
    const next = play(game, input.action);
    if (next === game || !next.round) throw new BlackjackError("That move is unavailable.");
    const nextRecord = { ...record, moves: [...record.moves, { requestId: input.requestId, action: input.action }] };
    await tx.update(game_rounds).set(roundFields(hand.id, nextRecord, next)).where(eq(game_rounds.id, hand.id));
    if (next.round.phase === "complete") {
      await tx.update(bets).set({
        amount: formatPkrMinor(BigInt(next.round.stake)), payout: formatPkrMinor(BigInt(next.round.payout)),
        profit: formatPkrMinor(BigInt(next.round.payout - next.round.stake)), status: "settled",
      }).where(and(eq(bets.user_id, userId), eq(bets.round_id, hand.id)));
    }
    const updated = await recordMoney(tx, wallet, hand.id, extraStake, BigInt(next.round.payout), input.action);
    return { balance: updated.balance, locked: updated.is_locked, round: publicBlackjackHand(hand.id, nextRecord.moves.length, next) };
  });
}
