import postgres from "postgres";
import envPkg from "@next/env";

envPkg.loadEnvConfig(process.cwd());
if (!process.env.DB_URL) throw new Error("Missing env var: DB_URL");

const sql = postgres(process.env.DB_URL, { prepare: false, max: 1, connect_timeout: 15 });
try {
  const [config] = await sql`
    SELECT enabled, credit_type, wagering_multiplier, jsonb_array_length(segments)::int AS segment_count
    FROM daily_spin_config WHERE id = 1
  `;
  const columns = await sql`
    SELECT column_name FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'wallets'
      AND column_name IN ('bonus_balance', 'bonus_wagering_required')
    ORDER BY column_name
  `;
  const constraints = await sql`
    SELECT constraint_name FROM information_schema.table_constraints
    WHERE table_schema = 'public' AND table_name = 'daily_spins'
      AND constraint_type = 'UNIQUE'
    ORDER BY constraint_name
  `;
  const rls = await sql`
    SELECT relname, relrowsecurity FROM pg_class
    WHERE relname IN ('daily_spin_config', 'daily_spins') ORDER BY relname
  `;
  const policies = await sql`
    SELECT tablename, policyname, cmd FROM pg_policies
    WHERE schemaname = 'public' AND tablename IN ('daily_spin_config', 'daily_spins')
    ORDER BY tablename, policyname
  `;
  console.log(JSON.stringify({ config, walletColumns: columns, uniqueConstraints: constraints, rls, policies }, null, 2));
} finally {
  await sql.end({ timeout: 5 });
}
