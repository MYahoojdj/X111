"use server";

import { createClient as createAdminClient } from "@supabase/supabase-js";
import { sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { db } from "@/lib/db";
import { admin_audit_log } from "@/lib/supabase/schema";
import { verifyCapability } from "@/lib/auth/permissions";
import {
  normalizeResetScopes,
  resetConfirmationFor,
  type ResetScope,
  type ResetSummary,
} from "@/lib/platform-reset";

// A fixed literal rather than a bound parameter — the roles are a constant, so
// there is nothing to inject, and it keeps the generated SQL obvious.
const IS_STAFF = sql`role IN ('admin', 'superadmin')`;

/**
 * Selectively clear platform data while keeping staff able to log in.
 *
 * Deleted: every player account (database row *and* Supabase login) plus all
 * gameplay and money history — bets, rounds, deposits, withdrawals, wallet
 * ledger, referrals, promo grants, and the admin audit log.
 *
 * Kept: admin/superadmin accounts, the games catalogue, payment accounts, bet
 * tiers and platform settings, so the app is usable the moment this finishes.
 *
 * Staff wallets survive but are zeroed: their ledger rows are gone, so leaving
 * a balance behind would be a number with nothing backing it.
 *
 * Irreversible. There is no backup taken here — take one first if the data
 * matters.
 */
export async function resetPlatformData(
  confirmation: string,
  requestedScopes: ResetScope[],
): Promise<ResetSummary> {
  const admin = await verifyCapability("reset_platform_data");

  // Normalize again on the server so a custom client cannot bypass the player
  // dependency rules enforced by the checkbox UI.
  const normalizedScopes = normalizeResetScopes(requestedScopes);
  if (normalizedScopes.length === 0) throw new Error("Select at least one data category to delete.");
  const scopes = new Set<ResetScope>(normalizedScopes);
  const expectedConfirmation = resetConfirmationFor(normalizedScopes);
  if (confirmation !== expectedConfirmation) {
    throw new Error(`Type "${expectedConfirmation}" exactly to confirm.`);
  }

  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;

  // Refuse up front rather than half-way: deleting profiles without deleting
  // logins would let a player sign back in and be handed a fresh empty profile
  // by ensureUserProfile, which looks like the reset silently failed.
  if (scopes.has("players") && (!serviceKey || !supabaseUrl)) {
    throw new Error(
      "SUPABASE_SERVICE_ROLE_KEY / NEXT_PUBLIC_SUPABASE_URL are required to remove player logins. Nothing was deleted."
    );
  }

  // Staff survive; everyone else goes. Collected before the delete so the auth
  // sweep afterwards knows which logins to keep.
  const staffRows = await db.execute<{ id: string }>(sql`
    SELECT id::text AS id FROM profiles WHERE ${IS_STAFF}
  `);
  const staffIds = new Set(Array.from(staffRows).map((r) => r.id));

  const countRows = await db.execute<Record<string, string>>(sql`
    SELECT
      (SELECT COUNT(*) FROM profiles WHERE NOT (${IS_STAFF}))::text AS players,
      (SELECT COUNT(*) FROM bets)::text              AS bets,
      (SELECT COUNT(*) FROM game_rounds)::text       AS rounds,
      (SELECT COUNT(*) FROM deposits)::text          AS deposits,
      (SELECT COUNT(*) FROM withdrawals)::text       AS withdrawals,
      (SELECT COUNT(*) FROM house_payouts)::text     AS house_payouts,
      (SELECT COUNT(*) FROM transactions)::text      AS transactions,
      (SELECT COUNT(*) FROM referrals)::text         AS referrals,
      (SELECT COUNT(*) FROM promotion_players)::text AS promotion_grants,
      (SELECT COUNT(*) FROM admin_audit_log)::text   AS audit_entries
  `);
  const c = Array.from(countRows)[0] ?? {};

  // One transaction: either the whole platform resets or nothing does.
  await db.transaction(async (tx) => {
    // Referral earnings point at bets, so either related scope must clear them
    // before referrals or gameplay history can be removed.
    if (scopes.has("games") || scopes.has("rewards")) {
      await tx.execute(sql`DELETE FROM referral_earnings`);
    }

    if (scopes.has("rewards")) {
      await tx.execute(sql`DELETE FROM referrals`);
      await tx.execute(sql`DELETE FROM promotion_players`);
    }

    if (scopes.has("games")) {
      // Keep this order aligned with the live FK graph: game-specific tables
      // reference profiles plus generic bets / game_rounds rows.
      await tx.execute(sql`DELETE FROM colour_bet_idempotency`);
      await tx.execute(sql`DELETE FROM daily_spins`);
      await tx.execute(sql`DELETE FROM tower_crash_requests`);
      await tx.execute(sql`DELETE FROM tower_crash_active_rounds`);
      await tx.execute(sql`DELETE FROM tower_crash_preparations`);
      await tx.execute(sql`DELETE FROM colour_periods`);
      await tx.execute(sql`DELETE FROM bets`);
      await tx.execute(sql`DELETE FROM game_rounds`);
    }

    if (scopes.has("finance")) {
      await tx.execute(sql`DELETE FROM transactions`);
      await tx.execute(sql`DELETE FROM deposits`);
      await tx.execute(sql`DELETE FROM withdrawals`);
      await tx.execute(sql`DELETE FROM house_payouts`);
    }

    if (scopes.has("audit")) {
      await tx.execute(sql`DELETE FROM admin_audit_log`);
    }

    if (scopes.has("players")) {
      // Preserve staff audit history during a partial reset, but remove entries
      // owned by a demoted staff account that is now part of the player set.
      if (!scopes.has("audit")) {
        await tx.execute(sql`
          DELETE FROM admin_audit_log
          WHERE admin_id IN (SELECT id FROM profiles WHERE NOT (${IS_STAFF}))
        `);
      }

      // Break self/config references that point at a profile being removed.
      await tx.execute(sql`
        UPDATE profiles SET referred_by = NULL
        WHERE referred_by IN (SELECT id FROM profiles WHERE NOT (${IS_STAFF}))
      `);
      await tx.execute(sql`
        UPDATE promotions SET created_by = NULL
        WHERE created_by IN (SELECT id FROM profiles WHERE NOT (${IS_STAFF}))
      `);

      await tx.execute(sql`
        DELETE FROM wallets
        WHERE user_id IN (SELECT id FROM profiles WHERE NOT (${IS_STAFF}))
      `);
      await tx.execute(sql`DELETE FROM profiles WHERE NOT (${IS_STAFF})`);
    }

    if (scopes.has("finance")) {
      // With ledger and finance history gone, every surviving wallet must start
      // from a matching zero balance.
      await tx.execute(sql`
        UPDATE wallets
        SET balance = 0, total_deposited = 0, total_withdrawn = 0,
            total_wagered = 0, total_won = 0, updated_at = now()
      `);
    }
  });

  let authUsersDeleted = 0;
  const authUsersFailed: string[] = [];

  if (scopes.has("players")) {
    // Remove the logins. Anything that is not a surviving staff account goes,
    // which also sweeps up auth users that never had a profile row.
    const supabase = createAdminClient(supabaseUrl!, serviceKey!, {
      auth: { persistSession: false },
    });

    // Enumerate the full list first. Deleting while paging would shift rows
    // between pages and silently skip accounts.
    const PER_PAGE = 200;
    const doomed: { id: string; email?: string }[] = [];

    for (let page = 1; page <= 100; page++) {
      const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: PER_PAGE });
      if (error) {
        authUsersFailed.push(`listUsers page ${page}: ${error.message}`);
        break;
      }
      for (const user of data.users) {
        if (!staffIds.has(user.id)) doomed.push({ id: user.id, email: user.email });
      }
      if (data.users.length < PER_PAGE) break;
    }

    for (const user of doomed) {
      const { error: delErr } = await supabase.auth.admin.deleteUser(user.id);
      if (delErr) authUsersFailed.push(`${user.email ?? user.id}: ${delErr.message}`);
      else authUsersDeleted++;
    }
  }

  const summary: ResetSummary = {
    scopes: normalizedScopes,
    players: scopes.has("players") ? Number(c.players ?? 0) : 0,
    bets: scopes.has("games") ? Number(c.bets ?? 0) : 0,
    rounds: scopes.has("games") ? Number(c.rounds ?? 0) : 0,
    deposits: scopes.has("finance") ? Number(c.deposits ?? 0) : 0,
    withdrawals: scopes.has("finance") ? Number(c.withdrawals ?? 0) : 0,
    housePayouts: scopes.has("finance") ? Number(c.house_payouts ?? 0) : 0,
    transactions: scopes.has("finance") ? Number(c.transactions ?? 0) : 0,
    referrals: scopes.has("rewards") ? Number(c.referrals ?? 0) : 0,
    promotionGrants: scopes.has("rewards") ? Number(c.promotion_grants ?? 0) : 0,
    auditEntries: scopes.has("audit") ? Number(c.audit_entries ?? 0) : 0,
    authUsersDeleted,
    authUsersFailed,
  };

  // First entry in the freshly-cleared log: who wiped what, and when.
  await db.insert(admin_audit_log).values({
    admin_id: admin.id,
    action: "reset_platform_data",
    target_type: "platform",
    target_id: admin.id,
    details: summary,
  });

  revalidatePath("/admin", "layout");
  revalidatePath("/protected", "layout");

  return summary;
}
