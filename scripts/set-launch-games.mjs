// Enable and order the approved Nex11 launch set. Games outside this list are
// deliberately left untouched so operator choices survive this targeted update.

import postgres from "postgres";
import envPkg from "@next/env";

envPkg.loadEnvConfig(process.cwd());
if (!process.env.DB_URL) throw new Error("Missing env var: DB_URL");

const sql = postgres(process.env.DB_URL, { prepare: false, max: 1, connect_timeout: 20 });

try {
  const updated = await sql`
    UPDATE games
    SET
      status = CASE
        WHEN slug IN ('skyrise', 'nexflight', 'lucky-seven', 'jhandi-munda', 'colour-prediction', 'nex-slots', 'lucky-wheel', 'neon-vault', 'rift-runner', 'starfall', 'flight-deck', 'blackjack') THEN 'live'
        ELSE status
      END,
      featured = slug IN ('skyrise', 'nexflight', 'lucky-seven', 'jhandi-munda', 'colour-prediction', 'nex-slots', 'lucky-wheel', 'neon-vault', 'rift-runner', 'starfall', 'flight-deck', 'blackjack'),
      sort_order = CASE slug
        WHEN 'skyrise' THEN 0
        WHEN 'nexflight' THEN 1
        WHEN 'lucky-seven' THEN 2
        WHEN 'jhandi-munda' THEN 3
        WHEN 'colour-prediction' THEN 4
        WHEN 'nex-slots' THEN 5
        WHEN 'lucky-wheel' THEN 6
        WHEN 'neon-vault' THEN 7
        WHEN 'rift-runner' THEN 8
        WHEN 'starfall' THEN 9
        WHEN 'flight-deck' THEN 10
        WHEN 'blackjack' THEN 11
        ELSE sort_order
      END,
      updated_at = now()
    WHERE slug IN ('skyrise', 'nexflight', 'lucky-seven', 'jhandi-munda', 'colour-prediction', 'nex-slots', 'lucky-wheel', 'neon-vault', 'rift-runner', 'starfall', 'flight-deck', 'blackjack')
    RETURNING slug, status, sort_order
  `;
  console.log(JSON.stringify(updated.sort((a, b) => a.sort_order - b.sort_order), null, 2));
} finally {
  await sql.end({ timeout: 5 });
}
