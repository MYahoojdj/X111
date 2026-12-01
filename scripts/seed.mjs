// scripts/seed.mjs
// Usage: npm run db:seed
// Deletes ALL data from the database and auth, then creates two seed users.
// Requires SUPABASE_SERVICE_ROLE_KEY in .env.local

import postgres from "postgres";
import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import { randomBytes } from "crypto";

// ── Load .env.local ──────────────────────────────────────────────────────────
const __dirname = dirname(fileURLToPath(import.meta.url));
const envPath = join(__dirname, "../.env.local");
try {
  const raw = readFileSync(envPath, "utf8");
  for (const line of raw.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    const val = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, "");
    if (!(key in process.env)) process.env[key] = val;
  }
} catch {
  // .env.local not found — assume vars are already exported
}

// ── Validate required env vars ───────────────────────────────────────────────
const {
  DB_URL,
  NEXT_PUBLIC_SUPABASE_URL,
  SUPABASE_SERVICE_ROLE_KEY,
} = process.env;

if (!DB_URL) throw new Error("Missing env var: DB_URL");
if (!NEXT_PUBLIC_SUPABASE_URL) throw new Error("Missing env var: NEXT_PUBLIC_SUPABASE_URL");
if (!SUPABASE_SERVICE_ROLE_KEY) {
  throw new Error(
    "Missing env var: SUPABASE_SERVICE_ROLE_KEY\n" +
    "Add it to .env.local — find it in Supabase → Project Settings → API → service_role key"
  );
}

// A seed is intentionally destructive, so all three credentials must belong to
// the same Supabase project. This catches the common "new API keys + old DB_URL"
// mistake before any auth user is deleted or any table is truncated.
function projectRefFromDatabaseUrl(rawUrl) {
  const parsed = new URL(rawUrl);
  const userMatch = decodeURIComponent(parsed.username).match(/^postgres\.([a-z0-9]+)$/i);
  if (userMatch) return userMatch[1];
  const hostMatch = parsed.hostname.match(/^db\.([a-z0-9]+)\.supabase\.co$/i);
  return hostMatch?.[1] ?? null;
}

function projectRefFromServiceKey(key) {
  const parts = key.split(".");
  if (parts.length !== 3) return null; // New sb_secret_* keys are not JWTs.
  try {
    const payload = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
    return typeof payload.ref === "string" ? payload.ref : null;
  } catch {
    return null;
  }
}

const publicProjectRef = new URL(NEXT_PUBLIC_SUPABASE_URL).hostname.split(".")[0];
const databaseProjectRef = projectRefFromDatabaseUrl(DB_URL);
const serviceKeyProjectRef = projectRefFromServiceKey(SUPABASE_SERVICE_ROLE_KEY);

if (databaseProjectRef && databaseProjectRef !== publicProjectRef) {
  throw new Error(
    `Refusing destructive seed: DB_URL targets Supabase project ${databaseProjectRef}, ` +
    `but NEXT_PUBLIC_SUPABASE_URL targets ${publicProjectRef}. Update DB_URL first.`
  );
}
if (serviceKeyProjectRef && serviceKeyProjectRef !== publicProjectRef) {
  throw new Error(
    `Refusing destructive seed: SUPABASE_SERVICE_ROLE_KEY targets ${serviceKeyProjectRef}, ` +
    `but NEXT_PUBLIC_SUPABASE_URL targets ${publicProjectRef}.`
  );
}

// ── Clients ──────────────────────────────────────────────────────────────────
const sql = postgres(DB_URL, { prepare: false });
const supabase = createClient(NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false },
});

// ── Helpers ──────────────────────────────────────────────────────────────────
function genReferralCode() {
  return randomBytes(4).toString("hex").toUpperCase();
}

// ── Steps ────────────────────────────────────────────────────────────────────
async function deleteAllAuthUsers() {
  const { data, error } = await supabase.auth.admin.listUsers({ perPage: 1000 });
  if (error) throw new Error(`listUsers failed: ${error.message}`);
  for (const user of data.users) {
    const { error: delErr } = await supabase.auth.admin.deleteUser(user.id);
    if (delErr) console.warn(`  warn: could not delete auth user ${user.email}: ${delErr.message}`);
  }
  console.log(`  deleted ${data.users.length} auth user(s)`);
}

async function truncateAllTables() {
  // Single TRUNCATE CASCADE handles all FK deps in one shot
  await sql`
    TRUNCATE
      referral_earnings,
      admin_audit_log,
      promotion_players,
      promotions,
      bets,
      game_rounds,
      referrals,
      transactions,
      deposits,
      withdrawals,
      wallets,
      payment_accounts,
      profiles,
      bet_amount_tiers
    RESTART IDENTITY CASCADE
  `;
  console.log("  truncated all tables");
}

async function createSeedUser(email, password, role, displayName) {
  // 1. Create Supabase auth user (email already confirmed)
  const { data: authData, error: authErr } = await supabase.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  if (authErr) throw new Error(`createUser(${email}) failed: ${authErr.message}`);

  const userId = authData.user.id;
  const username = `player_${userId.replace(/-/g, "").slice(0, 8)}`;
  const referralCode = genReferralCode();

  // 2. Insert profile row
  await sql`
    INSERT INTO profiles (id, username, display_name, role, referral_code)
    VALUES (${userId}, ${username}, ${displayName}, ${role}, ${referralCode})
  `;

  // 3. Insert wallet row
  await sql`
    INSERT INTO wallets (id, user_id, currency)
    VALUES (gen_random_uuid(), ${userId}, 'PKR')
  `;

  console.log(`  created: ${email}  role=${role}  id=${userId}`);
}

async function seedBetAmountTiers() {
  await sql`
    INSERT INTO bet_amount_tiers (label, min_amount, max_amount, win_probability, sort_order)
    VALUES
      ('Basic',       10,   50,   70, 0),
      ('Standard',    51,   200,  70, 1),
      ('Medium',      201,  999,  70, 2),
      ('High Roller', 1000, 20000, 70, 3)
  `;
  console.log("  seeded 4 bet amount tiers");
}

// ── Main ─────────────────────────────────────────────────────────────────────
async function main() {
  console.log("\n=== Nex11 DB Seed ===\n");

  console.log("[1/4] Removing auth users...");
  await deleteAllAuthUsers();

  console.log("[2/4] Clearing all tables...");
  await truncateAllTables();

  console.log("[3/4] Creating seed users...");
  await createSeedUser("player@gmail.com",  "12345xyz", "player",     "Player One");
  await createSeedUser("admin@gmail.com",   "12345xyz", "admin", "Admin");
  await createSeedUser("km4080593@gmail.com",   "12345xyz", "superadmin", "Super Admin");

  console.log("[4/4] Seeding bet amount tiers...");
  await seedBetAmountTiers();

  console.log("\n✓ Seed complete!\n");
  console.log("  player@gmail.com  / 12345xyz  (player)");
  console.log("  admin@gmail.com   / 12345xyz  (admin)");
  console.log("  km4080593@gmail.com   / 12345xyz  (superadmin)\n");
}

main()
  .catch((e) => {
    console.error("\n✗", e.message);
    process.exit(1);
  })
  .finally(() => sql.end());
