// Read-only verification for a freshly migrated/seeded database.
// Usage: node scripts/verify-db.mjs

import postgres from "postgres";
import envPkg from "@next/env";

envPkg.loadEnvConfig(process.cwd());

if (!process.env.DB_URL) throw new Error("Missing env var: DB_URL");

const sql = postgres(process.env.DB_URL, {
  prepare: false,
  max: 1,
  connect_timeout: 15,
  idle_timeout: 10,
});

try {
  const tables = await sql.unsafe(`
    SELECT table_schema, table_name
    FROM information_schema.tables
    WHERE table_schema IN ('public', 'drizzle')
    ORDER BY table_schema, table_name
  `);

  let migrations = [];
  try {
    migrations = await sql.unsafe(`
      SELECT id, hash, created_at
      FROM drizzle.__drizzle_migrations
      ORDER BY created_at
    `);
  } catch (error) {
    migrations = [{ error: error instanceof Error ? error.message : String(error) }];
  }

  const counts = {};
  for (const table of ["profiles", "wallets", "bet_amount_tiers", "games"]) {
    if (!tables.some((row) => row.table_schema === "public" && row.table_name === table)) continue;
    const [row] = await sql.unsafe(`SELECT count(*)::int AS count FROM public."${table}"`);
    counts[table] = row.count;
  }

  let activity = [];
  try {
    activity = await sql.unsafe(`
      SELECT pid, state, wait_event_type, wait_event,
             round(extract(epoch FROM (now() - query_start)))::int AS age_seconds,
             left(query, 180) AS query
      FROM pg_stat_activity
      WHERE datname = current_database()
        AND pid <> pg_backend_pid()
      ORDER BY query_start
    `);
  } catch {
    // Some restricted database roles cannot inspect pg_stat_activity.
  }

  const rls = await sql.unsafe(`
    SELECT relname AS table_name, relrowsecurity AS enabled
    FROM pg_class
    JOIN pg_namespace ON pg_namespace.oid = pg_class.relnamespace
    WHERE pg_namespace.nspname = 'public'
      AND relkind = 'r'
    ORDER BY relname
  `);
  const profileColumns = await sql.unsafe(`
    SELECT column_name, column_default, is_nullable
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'profiles'
      AND column_name IN ('health', 'withdrawals_held')
    ORDER BY column_name
  `);

  console.log(JSON.stringify({
    tables: tables.map((row) => `${row.table_schema}.${row.table_name}`),
    migrations,
    counts,
    checks: {
      rlsEnabled: rls.filter((row) => row.enabled).map((row) => row.table_name),
      profileColumns,
    },
    activity,
  }, null, 2));
} finally {
  await sql.end({ timeout: 5 });
}
