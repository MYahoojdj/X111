// Reliable Supabase migration runner.
// Uses Drizzle's migration parser/hash format, but keeps the entire operation on
// one session-pooler connection and prints progress for every migration.

import postgres from "postgres";
import envPkg from "@next/env";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { readMigrationFiles } from "drizzle-orm/migrator";

envPkg.loadEnvConfig(process.cwd());

if (!process.env.DB_URL) throw new Error("Missing env var: DB_URL");

const savedUrl = new URL(process.env.DB_URL);
// Supabase's 6543 transaction pooler cannot reliably hold the migration's
// multi-statement transaction. Its 5432 session pooler uses the same account.
if (savedUrl.port === "6543") savedUrl.port = "5432";

const migrationsFolder = join(process.cwd(), "drizzle");
const journal = JSON.parse(readFileSync(join(migrationsFolder, "meta", "_journal.json"), "utf8"));
const migrations = readMigrationFiles({ migrationsFolder });

if (migrations.length !== journal.entries.length) {
  throw new Error(`Migration journal mismatch: ${journal.entries.length} entries, ${migrations.length} files`);
}

const sql = postgres(savedUrl.toString(), {
  prepare: false,
  max: 1,
  connect_timeout: 20,
  idle_timeout: 20,
});

try {
  await sql.unsafe("CREATE SCHEMA IF NOT EXISTS drizzle");
  await sql.unsafe(`
    CREATE TABLE IF NOT EXISTS drizzle.__drizzle_migrations (
      id serial PRIMARY KEY,
      hash text NOT NULL,
      created_at bigint
    )
  `);

  const [last] = await sql.unsafe(`
    SELECT id, hash, created_at
    FROM drizzle.__drizzle_migrations
    ORDER BY created_at DESC
    LIMIT 1
  `);

  let applied = 0;
  await sql.begin(async (tx) => {
    await tx.unsafe("SET LOCAL lock_timeout = '15s'");
    await tx.unsafe("SET LOCAL statement_timeout = '60s'");

    for (let index = 0; index < migrations.length; index++) {
      const migration = migrations[index];
      const entry = journal.entries[index];
      if (last && Number(last.created_at) >= migration.folderMillis) continue;

      console.log(`[${index + 1}/${migrations.length}] ${entry.tag}`);
      for (let statement = 0; statement < migration.sql.length; statement++) {
        try {
          await tx.unsafe(migration.sql[statement]);
        } catch (error) {
          throw new Error(
            `${entry.tag}, statement ${statement + 1}/${migration.sql.length}: ` +
            (error instanceof Error ? error.message : String(error)),
            { cause: error },
          );
        }
      }
      await tx.unsafe(
        "INSERT INTO drizzle.__drizzle_migrations (hash, created_at) VALUES ($1, $2)",
        [migration.hash, migration.folderMillis],
      );
      applied++;
    }
  });

  console.log(`Migration state verified: ${applied} applied now, ${migrations.length} registered total.`);
} finally {
  await sql.end({ timeout: 5 });
}
