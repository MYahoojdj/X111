ALTER TABLE "game_rounds" ALTER COLUMN "outcome" DROP NOT NULL;

CREATE TABLE IF NOT EXISTS "colour_periods" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "mode" text NOT NULL,
  "period_number" text NOT NULL,
  "starts_at" timestamptz NOT NULL,
  "ends_at" timestamptz NOT NULL,
  "server_seed" text NOT NULL,
  "seed_hash" text NOT NULL,
  "result_number" integer,
  "round_id" uuid REFERENCES "game_rounds"("id"),
  "settled_at" timestamptz,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "colour_periods_mode_ck" CHECK ("mode" IN ('1m', '3m', '5m')),
  CONSTRAINT "colour_periods_result_ck" CHECK ("result_number" IS NULL OR "result_number" BETWEEN 0 AND 9),
  CONSTRAINT "colour_periods_times_ck" CHECK ("starts_at" < "ends_at"),
  CONSTRAINT "colour_periods_mode_number_uq" UNIQUE ("mode", "period_number"),
  CONSTRAINT "colour_periods_round_uq" UNIQUE ("round_id")
);
CREATE INDEX IF NOT EXISTS "colour_periods_due_idx" ON "colour_periods"("mode", "settled_at", "ends_at");

-- A narrow link table keeps shared `bets` untouched while making retries replay-safe.
CREATE TABLE IF NOT EXISTS "colour_bet_idempotency" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "user_id" uuid NOT NULL REFERENCES "profiles"("id"),
  "idempotency_key" uuid NOT NULL,
  "bet_id" uuid NOT NULL REFERENCES "bets"("id"),
  "created_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "colour_bet_idempotency_user_key_uq" UNIQUE ("user_id", "idempotency_key"),
  CONSTRAINT "colour_bet_idempotency_bet_uq" UNIQUE ("bet_id")
);

ALTER TABLE "colour_periods" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "colour_bet_idempotency" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON "colour_periods", "colour_bet_idempotency" FROM anon, authenticated;
