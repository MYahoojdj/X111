import { and, desc, eq, gte, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  daily_spin_config, daily_spins, profiles, transactions, wallets,
  type DailySpinSegment,
} from "@/lib/supabase/schema";
import {
  DEFAULT_DAILY_SPIN_SEGMENTS, karachiSpinDay, nextKarachiReset,
  pickWeightedSegment, themedDailySpinSegments, validateSegments,
} from "@/lib/daily-spin";

export type DailySpinConfig = {
  segments: DailySpinSegment[];
  enabled: boolean;
  creditType: "cash" | "bonus";
  wageringMultiplier: number | null;
};

export async function getDailySpinConfig(): Promise<DailySpinConfig> {
  const row = await db.select().from(daily_spin_config).where(eq(daily_spin_config.id, 1)).limit(1).then((rows) => rows[0]);
  if (!row) return { segments: DEFAULT_DAILY_SPIN_SEGMENTS, enabled: true, creditType: "cash", wageringMultiplier: null };
  return {
    segments: themedDailySpinSegments(validateSegments(row.segments)),
    enabled: row.enabled,
    creditType: row.credit_type === "bonus" ? "bonus" : "cash",
    wageringMultiplier: row.wagering_multiplier == null ? null : Number(row.wagering_multiplier),
  };
}

export async function getDailySpinStatus(userId: string, now = new Date()) {
  const day = karachiSpinDay(now);
  const [config, lastSpin, wallet] = await Promise.all([
    getDailySpinConfig(),
    db.select({ amount: daily_spins.amount, spinDay: daily_spins.spin_day })
      .from(daily_spins).where(eq(daily_spins.user_id, userId))
      .orderBy(desc(daily_spins.created_at)).limit(1).then((rows) => rows[0] ?? null),
    db.select({ totalDeposited: wallets.total_deposited }).from(wallets)
      .where(and(eq(wallets.user_id, userId), eq(wallets.currency, "PKR")))
      .limit(1).then((rows) => rows[0] ?? null),
  ]);
  return {
    available: config.enabled && lastSpin?.spinDay !== day,
    hasDeposited: Number(wallet?.totalDeposited ?? 0) > 0,
    enabled: config.enabled,
    nextResetAt: nextKarachiReset(now).toISOString(),
    segments: config.segments,
    lastPrize: lastSpin ? Number(lastSpin.amount) : null,
  };
}

type SpinContext = { ip: string | null; userAgent: string | null; deviceFingerprint: string | null };
type SpinResult = { segmentIndex: number; amount: number; newBalance: number; nextResetAt: string; replayed: boolean };

export class DailySpinAlreadyClaimedError extends Error {
  constructor() { super("Today’s free spin has already been claimed."); }
}

export class DailySpinDepositRequiredError extends Error {
  constructor() { super("Make a deposit before claiming your Daily Free Spin."); }
}

function isUniqueViolation(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && (error as { code?: string }).code === "23505";
}

export async function performDailySpin(
  userId: string,
  idempotencyKey: string,
  context: SpinContext,
  now = new Date(),
): Promise<SpinResult> {
  const day = karachiSpinDay(now);
  const existingKey = await db.select().from(daily_spins)
    .where(and(eq(daily_spins.user_id, userId), eq(daily_spins.idempotency_key, idempotencyKey)))
    .limit(1).then((rows) => rows[0]);
  if (existingKey) {
    const wallet = await db.select({ balance: wallets.balance }).from(wallets)
      .where(and(eq(wallets.user_id, userId), eq(wallets.currency, "PKR"))).limit(1).then((rows) => rows[0]);
    return { segmentIndex: existingKey.segment_index, amount: Number(existingKey.amount), newBalance: Number(wallet?.balance ?? 0), nextResetAt: nextKarachiReset(now).toISOString(), replayed: true };
  }

  const config = await getDailySpinConfig();
  if (!config.enabled) throw new Error("Daily Free Spin is currently unavailable.");
  const segmentIndex = pickWeightedSegment(config.segments);
  const prize = config.segments[segmentIndex];

  try {
    const settled = await db.transaction(async (tx) => {
      const profile = await tx.select({ banned: profiles.is_banned }).from(profiles)
        .where(eq(profiles.id, userId)).for("update").then((rows) => rows[0]);
      if (!profile) throw new Error("Player profile not found.");
      if (profile.banned) throw new Error("This account cannot claim rewards.");

      await tx.insert(wallets).values({ user_id: userId, currency: "PKR", balance: "0.00" })
        .onConflictDoNothing({ target: [wallets.user_id, wallets.currency] });
      const wallet = await tx.select().from(wallets)
        .where(and(eq(wallets.user_id, userId), eq(wallets.currency, "PKR"))).for("update").then((rows) => rows[0]);
      if (!wallet) throw new Error("Wallet not found.");
      if (Number(wallet.total_deposited) <= 0) throw new DailySpinDepositRequiredError();

      const [spin] = await tx.insert(daily_spins).values({
        user_id: userId,
        spin_day: day,
        idempotency_key: idempotencyKey,
        segment_index: segmentIndex,
        amount: prize.amount.toFixed(2),
        credit_type: config.creditType,
        wagering_multiplier: config.wageringMultiplier == null ? null : String(config.wageringMultiplier),
        ip: context.ip,
        user_agent: context.userAgent,
        device_fingerprint: context.deviceFingerprint,
      }).returning({ id: daily_spins.id });

      const cashBefore = Number(wallet.balance);
      const bonusBefore = Number(wallet.bonus_balance);
      const isBonus = config.creditType === "bonus";
      const before = isBonus ? bonusBefore : cashBefore;
      const after = before + prize.amount;
      await tx.update(wallets).set({
        balance: isBonus ? wallet.balance : after.toFixed(2),
        bonus_balance: isBonus ? after.toFixed(2) : wallet.bonus_balance,
        bonus_wagering_required: isBonus
          ? (Number(wallet.bonus_wagering_required) + prize.amount * (config.wageringMultiplier ?? 0)).toFixed(2)
          : wallet.bonus_wagering_required,
        updated_at: now,
      }).where(eq(wallets.id, wallet.id));
      await tx.insert(transactions).values({
        wallet_id: wallet.id,
        type: "daily_spin_reward",
        amount: prize.amount.toFixed(2),
        balance_before: before.toFixed(2),
        balance_after: after.toFixed(2),
        reference_type: "daily_spin",
        reference_id: spin.id,
        description: `Daily Free Spin reward (${config.creditType})`,
        metadata: { creditType: config.creditType, wageringMultiplier: config.wageringMultiplier, spinDay: day },
      });
      return { newBalance: isBonus ? cashBefore : after };
    });
    return { segmentIndex, amount: prize.amount, newBalance: settled.newBalance, nextResetAt: nextKarachiReset(now).toISOString(), replayed: false };
  } catch (error) {
    if (!isUniqueViolation(error)) throw error;
    const byKey = await db.select().from(daily_spins)
      .where(and(eq(daily_spins.user_id, userId), eq(daily_spins.idempotency_key, idempotencyKey)))
      .limit(1).then((rows) => rows[0]);
    if (byKey) {
      const wallet = await db.select({ balance: wallets.balance }).from(wallets)
        .where(and(eq(wallets.user_id, userId), eq(wallets.currency, "PKR"))).limit(1).then((rows) => rows[0]);
      return { segmentIndex: byKey.segment_index, amount: Number(byKey.amount), newBalance: Number(wallet?.balance ?? 0), nextResetAt: nextKarachiReset(now).toISOString(), replayed: true };
    }
    throw new DailySpinAlreadyClaimedError();
  }
}

export async function getDailySpinAdminStats(now = new Date()) {
  const day = karachiSpinDay(now);
  const [summary, recent] = await Promise.all([
    db.select({ count: sql<number>`count(*)::int`, payout: sql<string>`coalesce(sum(${daily_spins.amount}), 0)::text` })
      .from(daily_spins).where(eq(daily_spins.spin_day, day)).then((rows) => rows[0]),
    db.select({ amount: daily_spins.amount, createdAt: daily_spins.created_at, userId: daily_spins.user_id, displayName: profiles.display_name, username: profiles.username })
      .from(daily_spins).innerJoin(profiles, eq(daily_spins.user_id, profiles.id))
      .where(gte(daily_spins.created_at, new Date(now.getTime() - 7 * 86400_000)))
      .orderBy(desc(daily_spins.created_at)).limit(20),
  ]);
  return { spinCount: Number(summary?.count ?? 0), totalPayout: Number(summary?.payout ?? 0), recent };
}
