// Targeted, idempotent Tower Crash registry update.
// Unlike set-launch-games.mjs, this never changes any other game's availability.
import postgres from "postgres";
import envPkg from "@next/env";

envPkg.loadEnvConfig(process.cwd());
if (!process.env.DB_URL) throw new Error("Missing env var: DB_URL");

const sql = postgres(process.env.DB_URL, { prepare: false, max: 1, connect_timeout: 20 });
try {
  const [game] = await sql`
    UPDATE games
    SET status = 'live', updated_at = now()
    WHERE slug = 'tower-crash'
    RETURNING slug, title, status, featured, sort_order, card_image_url, loading_image_url
  `;
  if (!game) throw new Error("Tower Crash registry row was not found; run db:seed-games first");
  console.log(JSON.stringify(game, null, 2));
} finally {
  await sql.end({ timeout: 5 });
}
