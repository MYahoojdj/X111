CREATE TABLE IF NOT EXISTS "tower_crash_preparations" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(), "user_id" uuid NOT NULL REFERENCES "profiles"("id"),
  "request_id" uuid NOT NULL, "stake_minor" text NOT NULL, "risk" text NOT NULL,
  "client_seed" text NOT NULL, "server_seed" text NOT NULL, "seed_hash" text NOT NULL,
  "commitment" text NOT NULL, "policy_snapshot" jsonb NOT NULL, "expires_at" timestamptz NOT NULL,
  "consumed_round_id" uuid REFERENCES "game_rounds"("id"), "created_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "tower_crash_preparations_user_request_uq" UNIQUE("user_id", "request_id"),
  CONSTRAINT "tower_crash_preparations_risk_ck" CHECK (risk IN ('easy','normal','hard','extreme')),
  CONSTRAINT "tower_crash_preparations_stake_ck" CHECK (stake_minor ~ '^[0-9]+$')
);
CREATE INDEX IF NOT EXISTS "tower_crash_preparations_owner_idx" ON "tower_crash_preparations"("user_id", "expires_at");
CREATE TABLE IF NOT EXISTS "tower_crash_active_rounds" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(), "user_id" uuid NOT NULL REFERENCES "profiles"("id"),
  "currency" text NOT NULL DEFAULT 'PKR', "round_id" uuid NOT NULL REFERENCES "game_rounds"("id"),
  "created_at" timestamptz NOT NULL DEFAULT now(), UNIQUE("user_id", "currency"), UNIQUE("round_id")
);
CREATE TABLE IF NOT EXISTS "tower_crash_requests" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(), "user_id" uuid NOT NULL REFERENCES "profiles"("id"),
  "request_id" uuid NOT NULL, "action" text NOT NULL, "payload_hash" text NOT NULL,
  "preparation_id" uuid REFERENCES "tower_crash_preparations"("id"), "round_id" uuid REFERENCES "game_rounds"("id"),
  "response" jsonb NOT NULL, "created_at" timestamptz NOT NULL DEFAULT now(), UNIQUE("user_id", "request_id")
);
CREATE INDEX IF NOT EXISTS "tower_crash_requests_round_idx" ON "tower_crash_requests"("round_id");
ALTER TABLE "tower_crash_preparations" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "tower_crash_active_rounds" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "tower_crash_requests" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON "tower_crash_preparations", "tower_crash_active_rounds", "tower_crash_requests" FROM anon, authenticated;
