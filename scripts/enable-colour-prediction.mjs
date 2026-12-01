// Targeted, idempotent Colour Prediction registry update.
// Usage: npm run db:enable-colour-prediction -- [live|hidden]
import postgres from "postgres";
import envPkg from "@next/env";

envPkg.loadEnvConfig(process.cwd());
if (!process.env.DB_URL) throw new Error("Missing env var: DB_URL");

const requestedStatus = process.argv[2] ?? "live";
if (requestedStatus !== "live" && requestedStatus !== "hidden") {
  throw new Error("Status must be either 'live' or 'hidden'");
}

const sql = postgres(process.env.DB_URL, { prepare: false, max: 1, connect_timeout: 20 });
try {
  const [game] = await sql`
    UPDATE games
    SET status = ${requestedStatus}, featured = ${requestedStatus === "live"}, updated_at = now()
    WHERE slug = 'colour-prediction'
    RETURNING slug, title, status, featured, sort_order
  `;
  if (!game) throw new Error("Colour Prediction registry row was not found; run db:seed-games first");
  console.log(JSON.stringify(game, null, 2));
} finally {
  await sql.end({ timeout: 5 });
}
