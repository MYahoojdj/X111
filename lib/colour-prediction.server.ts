import { and, asc, count, desc, eq, isNotNull, isNull, lte } from "drizzle-orm";

import { db } from "@/lib/db";
import { MAX_BET, MIN_BET, fmtPkr } from "@/lib/finance-limits";
import { generateServerSeed } from "@/lib/game-engine";
import { assertGamePlayable } from "@/lib/games-registry";
import { deriveColourResult } from "@/lib/games/colour-prediction-result";
import {
  colourMultiplier,
  isColourSelection,
  LOCK_MS,
  numberColours,
  periodAt,
  type ColourMode,
  type ColourSelection,
} from "@/lib/games/colour-prediction";
import {
  bets,
  colour_bet_idempotency,
  colour_periods,
  game_rounds,
  transactions,
  wallets,
} from "@/lib/supabase/schema";

const MAX_OPEN_BETS = 20;
const CURRENCY = "PKR";

export { deriveColourResult } from "@/lib/games/colour-prediction-result";
export class ColourPredictionError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.status = status;
    this.name = "ColourPredictionError";
  }
}

function isUniqueViolation(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error
    && (error as { code?: string }).code === "23505";
}

export async function ensurePeriod(mode: ColourMode, at = new Date()) {
  const calculated = periodAt(mode, at.getTime());
  const existing = await db.select().from(colour_periods)
    .where(and(eq(colour_periods.mode, mode), eq(colour_periods.period_number, calculated.periodNumber)))
    .limit(1).then((rows) => rows[0]);
  if (existing) return existing;

  const { seed, hash } = generateServerSeed();
  return db.transaction(async (tx) => {
    const [created] = await tx.insert(colour_periods).values({
      mode,
      period_number: calculated.periodNumber,
      starts_at: calculated.startsAt,
      ends_at: calculated.endsAt,
      server_seed: seed,
      seed_hash: hash,
    }).onConflictDoNothing({
      target: [colour_periods.mode, colour_periods.period_number],
    }).returning();

    if (!created) {
      const row = await tx.select().from(colour_periods)
        .where(and(eq(colour_periods.mode, mode), eq(colour_periods.period_number, calculated.periodNumber)))
        .limit(1).then((rows) => rows[0]);
      if (!row) throw new Error("Unable to load colour period.");
      return row;
    }

    const [round] = await tx.insert(game_rounds).values({
      game_type: "colour-prediction",
      server_seed: seed,
      server_seed_hash: hash,
      nonce: 0,
      outcome: null,
      house_edge: "0.0000",
      status: "pending",
    }).returning({ id: game_rounds.id });
    const [ready] = await tx.update(colour_periods).set({ round_id: round.id })
      .where(eq(colour_periods.id, created.id)).returning();
    return ready;
  });
}

type PlaceColourBetInput = {
  mode: ColourMode;
  selection: ColourSelection;
  amount: number;
  idempotencyKey: string;
  /** The period the player saw when they placed the bet; a slow request must not
   *  silently land the stake in a later period. */
  periodNumber?: string;
};

async function replayBet(userId: string, idempotencyKey: string) {
  const row = await db.select({
    betId: bets.id,
    periodNumber: colour_periods.period_number,
  }).from(colour_bet_idempotency)
    .innerJoin(bets, eq(bets.id, colour_bet_idempotency.bet_id))
    .innerJoin(colour_periods, eq(colour_periods.round_id, bets.round_id))
    .where(and(
      eq(colour_bet_idempotency.user_id, userId),
      eq(colour_bet_idempotency.idempotency_key, idempotencyKey),
    )).limit(1).then((rows) => rows[0]);
  if (!row) return null;
  const wallet = await db.select({ balance: wallets.balance }).from(wallets)
    .where(and(eq(wallets.user_id, userId), eq(wallets.currency, CURRENCY)))
    .limit(1).then((rows) => rows[0]);
  return { ...row, newBalance: Number(wallet?.balance ?? 0), replayed: true as const };
}

export async function placeColourBet(userId: string, input: PlaceColourBetInput) {
  if (!isColourSelection(input.selection)) throw new ColourPredictionError("Invalid selection.", 400);
  if (!Number.isFinite(input.amount) || input.amount < MIN_BET) {
    throw new ColourPredictionError(`Minimum bet is PKR ${fmtPkr(MIN_BET)}.`, 400);
  }
  if (input.amount > MAX_BET) {
    throw new ColourPredictionError(`Maximum bet is PKR ${fmtPkr(MAX_BET)}.`, 400);
  }
  if (Math.abs(input.amount * 100 - Math.round(input.amount * 100)) > 1e-8) {
    throw new ColourPredictionError("Bet amount can have at most two decimal places.", 400);
  }

  const replayed = await replayBet(userId, input.idempotencyKey);
  if (replayed) return replayed;

  await assertGamePlayable("colour-prediction");
  const now = new Date();
  const period = await ensurePeriod(input.mode, now);
  const timing = periodAt(input.mode, now.getTime());
  if (input.periodNumber && input.periodNumber !== period.period_number) {
    throw new ColourPredictionError("That period has closed. Your bet was not placed.", 409);
  }
  if (now >= timing.locksAt) throw new ColourPredictionError("Betting is locked for this period.", 409);
  if (!period.round_id) throw new Error("Colour period is missing its shared round.");
  const roundId = period.round_id;

  try {
    return await db.transaction(async (tx) => {
      // Lock order matches settleDuePeriods (period, then wallet) so a bet racing
      // settlement waits instead of deadlocking. FOR SHARE lets bets from many
      // players run concurrently while still blocking settlement's FOR UPDATE.
      const lockedPeriod = await tx.select().from(colour_periods)
        .where(eq(colour_periods.id, period.id)).for("share").then((rows) => rows[0]);
      const transactionNow = new Date();
      if (!lockedPeriod || lockedPeriod.settled_at || transactionNow >= new Date(lockedPeriod.ends_at.getTime() - LOCK_MS)) {
        throw new ColourPredictionError("Betting is locked for this period.", 409);
      }

      const [wallet] = await tx.select().from(wallets)
        .where(and(eq(wallets.user_id, userId), eq(wallets.currency, CURRENCY)))
        .for("update");
      if (!wallet) throw new ColourPredictionError("Wallet not found. Please make a deposit first.", 400);
      if (wallet.is_locked) throw new ColourPredictionError("Wallet is locked.", 403);

      const [{ value: openCount }] = await tx.select({ value: count() }).from(bets)
        .where(and(
          eq(bets.user_id, userId),
          eq(bets.round_id, roundId),
          eq(bets.status, "placed"),
        ));
      if (openCount >= MAX_OPEN_BETS) {
        throw new ColourPredictionError(`Maximum ${MAX_OPEN_BETS} open bets per period.`, 409);
      }

      const balanceBefore = Number(wallet.balance);
      if (balanceBefore < input.amount) throw new ColourPredictionError("Insufficient balance.", 400);
      const balanceAfter = balanceBefore - input.amount;
      const [bet] = await tx.insert(bets).values({
        user_id: userId,
        round_id: roundId,
        amount: input.amount.toFixed(2),
        currency: CURRENCY,
        choice: { selection: input.selection, mode: input.mode, periodNumber: period.period_number },
        payout: "0.00",
        profit: (-input.amount).toFixed(2),
        status: "placed",
      }).returning({ id: bets.id });
      await tx.insert(colour_bet_idempotency).values({
        user_id: userId,
        idempotency_key: input.idempotencyKey,
        bet_id: bet.id,
      });
      await tx.update(wallets).set({
        balance: balanceAfter.toFixed(2),
        total_wagered: (Number(wallet.total_wagered) + input.amount).toFixed(2),
        updated_at: transactionNow,
      }).where(eq(wallets.id, wallet.id));
      await tx.insert(transactions).values({
        wallet_id: wallet.id,
        type: "bet",
        amount: (-input.amount).toFixed(2),
        balance_before: balanceBefore.toFixed(2),
        balance_after: balanceAfter.toFixed(2),
        reference_type: "bet",
        reference_id: bet.id,
        description: `Colour Prediction ${input.mode} — ${input.selection}`,
        metadata: { periodNumber: period.period_number, mode: input.mode },
      });
      return { betId: bet.id, periodNumber: period.period_number, newBalance: balanceAfter, replayed: false as const };
    });
  } catch (error) {
    if (!isUniqueViolation(error)) throw error;
    const replay = await replayBet(userId, input.idempotencyKey);
    if (replay) return replay;
    throw error;
  }
}

export async function settleDuePeriods(mode: ColourMode, now = new Date()): Promise<number> {
  const due = await db.select({ id: colour_periods.id }).from(colour_periods)
    .where(and(eq(colour_periods.mode, mode), isNull(colour_periods.settled_at), lte(colour_periods.ends_at, now)))
    .orderBy(asc(colour_periods.ends_at));
  let settled = 0;

  for (const candidate of due) {
    const didSettle = await db.transaction(async (tx) => {
      const period = await tx.select().from(colour_periods)
        .where(eq(colour_periods.id, candidate.id)).for("update").then((rows) => rows[0]);
      if (!period || period.settled_at || period.ends_at > now || !period.round_id) return false;

      const resultNumber = deriveColourResult(period.server_seed, mode, period.period_number);
      const colours = numberColours(resultNumber);
      const roundBets = await tx.select().from(bets)
        .where(and(eq(bets.round_id, period.round_id), eq(bets.status, "placed")))
        // A stable user-first order keeps wallet lock acquisition consistent even
        // when different modes are being settled concurrently.
        .orderBy(asc(bets.user_id), asc(bets.created_at));

      for (const bet of roundBets) {
        const choice = bet.choice as { selection?: unknown } | null;
        if (!isColourSelection(choice?.selection)) throw new Error(`Invalid selection on bet ${bet.id}.`);
        const multiplier = colourMultiplier(choice.selection, resultNumber);
        const amount = Number(bet.amount);
        const payout = Math.round(amount * multiplier * 100) / 100;
        const won = payout > 0;

        if (won) {
          const wallet = await tx.select().from(wallets)
            .where(and(eq(wallets.user_id, bet.user_id), eq(wallets.currency, bet.currency)))
            .for("update").then((rows) => rows[0]);
          if (!wallet) throw new Error(`Wallet missing for bet ${bet.id}.`);
          const balanceBefore = Number(wallet.balance);
          const balanceAfter = balanceBefore + payout;
          await tx.update(wallets).set({
            balance: balanceAfter.toFixed(2),
            total_won: (Number(wallet.total_won) + payout).toFixed(2),
            updated_at: now,
          }).where(eq(wallets.id, wallet.id));
          await tx.insert(transactions).values({
            wallet_id: wallet.id,
            type: "win",
            amount: payout.toFixed(2),
            balance_before: balanceBefore.toFixed(2),
            balance_after: balanceAfter.toFixed(2),
            reference_type: "bet",
            reference_id: bet.id,
            description: `Colour Prediction win — ${choice.selection}`,
            metadata: { periodNumber: period.period_number, mode, resultNumber, multiplier },
          });
        }
        await tx.update(bets).set({
          payout: payout.toFixed(2),
          profit: (payout - amount).toFixed(2),
          status: won ? "won" : "lost",
        }).where(eq(bets.id, bet.id));
      }

      const outcome = { number: resultNumber, colours, big: resultNumber >= 5 };
      await tx.update(game_rounds).set({
        outcome,
        status: "completed",
        completed_at: now,
      }).where(eq(game_rounds.id, period.round_id));
      await tx.update(colour_periods).set({
        result_number: resultNumber,
        settled_at: now,
      }).where(eq(colour_periods.id, period.id));
      return true;
    });
    if (didSettle) settled += 1;
  }
  return settled;
}

export async function getColourState(mode: ColourMode, userId?: string) {
  const now = new Date();
  await settleDuePeriods(mode, now);
  const current = await ensurePeriod(mode, now);
  const timing = periodAt(mode, now.getTime());
  // Recent results and the player's bets are independent; fetch them together.
  const [recentRows, userBets] = await Promise.all([
    db.select().from(colour_periods)
      .where(and(eq(colour_periods.mode, mode), lte(colour_periods.ends_at, now), isNotNull(colour_periods.settled_at)))
      .orderBy(desc(colour_periods.ends_at)).limit(20),
    userId ? db.select({ bet: bets }).from(bets)
      .innerJoin(colour_periods, eq(colour_periods.round_id, bets.round_id))
      .where(and(eq(bets.user_id, userId), eq(colour_periods.mode, mode)))
      .orderBy(desc(bets.created_at)).limit(100)
      .then((rows) => rows.map((row) => row.bet)) : Promise.resolve([]),
  ]);
  const recent = recentRows.filter((row) => row.settled_at !== null && row.result_number !== null).map((row) => ({
    periodNumber: row.period_number,
    number: row.result_number as number,
    colours: numberColours(row.result_number as number),
    big: (row.result_number as number) >= 5,
    seed: row.server_seed,
    seedHash: row.seed_hash,
    settledAt: row.settled_at?.toISOString() ?? null,
  }));

  const mapped = userBets.map((bet) => ({
    id: bet.id,
    amount: Number(bet.amount),
    choice: bet.choice,
    payout: Number(bet.payout),
    profit: Number(bet.profit),
    status: bet.status,
    createdAt: bet.created_at.toISOString(),
  }));
  const myOpenBets = mapped.filter((bet) => bet.status === "placed");
  const myRecentBets = mapped.filter((bet) => bet.status !== "placed").slice(0, 50);

  return {
    current: {
      periodNumber: current.period_number,
      startsAt: current.starts_at.toISOString(),
      endsAt: current.ends_at.toISOString(),
      locksAt: timing.locksAt.toISOString(),
      seedHash: current.seed_hash,
    },
    recent,
    myOpenBets,
    myRecentBets,
  };
}
