import postgres from "postgres";
import envPkg from "@next/env";

const launchSlugs = [
  "skyrise",
  "nexflight",
  "lucky-seven",
  "jhandi-munda",
  "colour-prediction",
  "nex-slots",
  "lucky-wheel",
  "neon-vault",
  "rift-runner",
  "starfall",
  "flight-deck",
  "blackjack",
];

envPkg.loadEnvConfig(process.cwd());
if (!process.env.DB_URL) throw new Error("Missing env var: DB_URL");

const sql = postgres(process.env.DB_URL, {
  prepare: false,
  max: 1,
  connect_timeout: 20,
});

try {
  const games = await sql`
    SELECT slug, title, status, featured, sort_order, card_image_url, loading_image_url
    FROM games
    ORDER BY sort_order, slug
  `;

  const live = games.filter((game) => game.status === "live");
  const liveSlugs = live.map((game) => game.slug);
  const missing = launchSlugs.filter((slug) => !liveSlugs.includes(slug));
  const unexpected = liveSlugs.filter((slug) => !launchSlugs.includes(slug));
  const missingAssets = live
    .filter((game) => ["neon-vault", "rift-runner", "starfall", "flight-deck", "blackjack"].includes(game.slug))
    .filter((game) => !game.card_image_url || !game.loading_image_url)
    .map((game) => game.slug);

  console.table(live);
  console.log(`Live games: ${live.length}; hidden games: ${games.length - live.length}`);

  if (missing.length || unexpected.length || missingAssets.length) {
    throw new Error(
      `Registry mismatch. Missing: ${missing.join(", ") || "none"}; unexpected: ${unexpected.join(", ") || "none"}; missing assets: ${missingAssets.join(", ") || "none"}`,
    );
  }

  console.log("Nex11 launch registry verified.");
} finally {
  await sql.end({ timeout: 5 });
}
