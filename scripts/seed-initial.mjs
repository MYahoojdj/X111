// Safe, additive initializer for a fresh or existing Supabase project.
// Creates missing seed accounts and baseline rows; never deletes user data.

import postgres from "postgres";
import { createClient } from "@supabase/supabase-js";
import { randomBytes } from "node:crypto";
import envPkg from "@next/env";

envPkg.loadEnvConfig(process.cwd());

const { DB_URL, NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY } = process.env;
if (!DB_URL) throw new Error("Missing env var: DB_URL");
if (!NEXT_PUBLIC_SUPABASE_URL) throw new Error("Missing env var: NEXT_PUBLIC_SUPABASE_URL");
if (!SUPABASE_SERVICE_ROLE_KEY) throw new Error("Missing env var: SUPABASE_SERVICE_ROLE_KEY");

function projectRefFromDatabaseUrl(rawUrl) {
  const parsed = new URL(rawUrl);
  const userMatch = decodeURIComponent(parsed.username).match(/^postgres\.([a-z0-9]+)$/i);
  if (userMatch) return userMatch[1];
  return parsed.hostname.match(/^db\.([a-z0-9]+)\.supabase\.co$/i)?.[1] ?? null;
}

const publicProjectRef = new URL(NEXT_PUBLIC_SUPABASE_URL).hostname.split(".")[0];
const databaseProjectRef = projectRefFromDatabaseUrl(DB_URL);
if (databaseProjectRef && databaseProjectRef !== publicProjectRef) {
  throw new Error(`Credential mismatch: database=${databaseProjectRef}, public API=${publicProjectRef}`);
}

const sql = postgres(DB_URL, { prepare: false, max: 1, connect_timeout: 20 });
const supabase = createClient(NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false },
});

const USERS = [
  { email: "player@gmail.com", password: "12345xyz", role: "player", displayName: "Player One" },
  { email: "admin@gmail.com", password: "12345xyz", role: "admin", displayName: "Admin" },
  { email: "km4080593@gmail.com", password: "12345xyz", role: "superadmin", displayName: "Super Admin" },
];

function referralCode() {
  return randomBytes(5).toString("hex").toUpperCase();
}

async function listAuthUsers() {
  const users = [];
  for (let page = 1; ; page++) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw new Error(`Could not list auth users: ${error.message}`);
    users.push(...data.users);
    if (data.users.length < 1000) return users;
  }
}

async function ensureUser(spec, existingUsers) {
  let user = existingUsers.find((candidate) => candidate.email?.toLowerCase() === spec.email.toLowerCase());
  let created = false;
  if (!user) {
    const { data, error } = await supabase.auth.admin.createUser({
      email: spec.email,
      password: spec.password,
      email_confirm: true,
    });
    if (error) throw new Error(`Could not create ${spec.email}: ${error.message}`);
    user = data.user;
    created = true;
  }

  const username = `player_${user.id.replace(/-/g, "").slice(0, 8)}`;
  await sql`
    INSERT INTO profiles (id, username, display_name, role, referral_code)
    VALUES (${user.id}, ${username}, ${spec.displayName}, ${spec.role}, ${referralCode()})
    ON CONFLICT (id) DO UPDATE SET
      display_name = COALESCE(profiles.display_name, EXCLUDED.display_name),
      username = COALESCE(profiles.username, EXCLUDED.username)
  `;
  await sql`
    INSERT INTO wallets (user_id, currency)
    VALUES (${user.id}, 'PKR')
    ON CONFLICT (user_id, currency) DO NOTHING
  `;
  console.log(`  ${created ? "created" : "kept"}: ${spec.email} (${spec.role})`);
}

async function ensureBetTiers() {
  const tiers = [
    ["Basic", "10", "50", 70, 0],
    ["Standard", "51", "200", 70, 1],
    ["Medium", "201", "999", 70, 2],
    ["High Roller", "1000", "20000", 70, 3],
  ];
  for (const [label, min, max, probability, order] of tiers) {
    await sql`
      INSERT INTO bet_amount_tiers (label, min_amount, max_amount, win_probability, sort_order)
      SELECT ${label}, ${min}, ${max}, ${probability}, ${order}
      WHERE NOT EXISTS (SELECT 1 FROM bet_amount_tiers WHERE label = ${label})
    `;
  }
  console.log("  ensured 4 default bet tiers");
}

try {
  console.log("\n=== Safe initial data seed ===\n");
  const users = await listAuthUsers();
  for (const spec of USERS) await ensureUser(spec, users);
  await ensureBetTiers();
  console.log("\nInitial data seed complete. Existing records were preserved.\n");
} finally {
  await sql.end({ timeout: 5 });
}
