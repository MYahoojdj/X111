import { and, eq, gt, sql } from "drizzle-orm";
import { creditWallet } from "@/lib/actions/wallet";
import { getDailyRewardOffer, type DailyRewardStatus } from "@/lib/daily-reward";
import { db } from "@/lib/db";
import { daily_reward_claims, deposits, profiles, wallets } from "@/lib/supabase/schema";

export async function getDailyRewardStatus(userId?: string): Promise<DailyRewardStatus> {
  const offer = getDailyRewardOffer();
  const [claim] = userId ? await db.select({ amount: daily_reward_claims.amount })
    .from(daily_reward_claims)
    .where(and(eq(daily_reward_claims.user_id, userId), eq(daily_reward_claims.claim_day, offer.day))) : [];
  return { ...offer, claimedAmount: claim?.amount ?? null };
}

export async function claimDailyReward(userId: string, expectedDay: string) {
  const offer = getDailyRewardOffer();
  if (expectedDay !== offer.day) return { code: "day_changed" } as const;

  return db.transaction(async (tx) => {
    const claimForToday = and(eq(daily_reward_claims.user_id, userId), eq(daily_reward_claims.claim_day, offer.day));
    const [existing] = await tx.select({ amount: daily_reward_claims.amount })
      .from(daily_reward_claims).where(claimForToday);
    if (existing) return { code: "claimed", status: { ...offer, claimedAmount: existing.amount } } as const;

    const [profile] = await tx.select({ banned: profiles.is_banned }).from(profiles)
      .where(eq(profiles.id, userId)).for("share");
    if (profile?.banned) return { code: "account_ineligible" } as const;

    const [deposit] = await tx.select({ id: deposits.id }).from(deposits).where(and(
      eq(deposits.user_id, userId),
      eq(deposits.status, "confirmed"),
      gt(deposits.amount, "0"),
      sql`coalesce(${deposits.metadata}->>'payment_class', 'actual') = 'actual'`,
    )).limit(1);
    if (!deposit) return { code: "deposit_required" } as const;

    const [wallet] = await tx.select({ id: wallets.id }).from(wallets)
      .where(and(eq(wallets.user_id, userId), eq(wallets.currency, "PKR")));
    if (!wallet) throw new Error("PKR wallet not found for a depositor.");

    const [claim] = await tx.insert(daily_reward_claims)
      .values({ user_id: userId, claim_day: offer.day, amount: offer.amount })
      .onConflictDoNothing({ target: [daily_reward_claims.user_id, daily_reward_claims.claim_day] })
      .returning({ id: daily_reward_claims.id });

    if (!claim) {
      const [settled] = await tx.select({ amount: daily_reward_claims.amount })
        .from(daily_reward_claims).where(claimForToday);
      if (!settled) throw new Error("Daily reward claim could not be read after a conflict.");
      return { code: "claimed", status: { ...offer, claimedAmount: settled.amount } } as const;
    }

    await creditWallet(tx, wallet.id, offer.amount, "daily_reward", "daily_reward", claim.id, "Daily Reward claimed");
    return { code: "claimed", status: { ...offer, claimedAmount: offer.amount } } as const;
  });
}
