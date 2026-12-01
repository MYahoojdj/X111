ALTER TABLE "wallets" ADD COLUMN IF NOT EXISTS "bonus_balance" numeric(18,2) NOT NULL DEFAULT 0;
ALTER TABLE "wallets" ADD COLUMN IF NOT EXISTS "bonus_wagering_required" numeric(18,2) NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS "daily_spin_config" (
  "id" integer PRIMARY KEY DEFAULT 1,
  "segments" jsonb NOT NULL,
  "enabled" boolean NOT NULL DEFAULT true,
  "credit_type" text NOT NULL DEFAULT 'cash',
  "wagering_multiplier" numeric(8,2),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "daily_spin_config_singleton_ck" CHECK (id = 1),
  CONSTRAINT "daily_spin_config_credit_type_ck" CHECK (credit_type IN ('cash', 'bonus')),
  CONSTRAINT "daily_spin_config_wager_ck" CHECK (wagering_multiplier IS NULL OR wagering_multiplier >= 0)
);

CREATE TABLE IF NOT EXISTS "daily_spins" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "user_id" uuid NOT NULL REFERENCES "profiles"("id"),
  "spin_day" date NOT NULL,
  "idempotency_key" uuid NOT NULL,
  "segment_index" integer NOT NULL,
  "amount" numeric(18,2) NOT NULL,
  "credit_type" text NOT NULL,
  "wagering_multiplier" numeric(8,2),
  "ip" text,
  "user_agent" text,
  "device_fingerprint" text,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "daily_spins_credit_type_ck" CHECK (credit_type IN ('cash', 'bonus')),
  CONSTRAINT "daily_spins_amount_ck" CHECK (amount >= 25 AND amount <= 5000),
  CONSTRAINT "daily_spins_segment_ck" CHECK (segment_index >= 0),
  CONSTRAINT "daily_spins_user_day_uq" UNIQUE ("user_id", "spin_day"),
  CONSTRAINT "daily_spins_user_idempotency_uq" UNIQUE ("user_id", "idempotency_key")
);
CREATE INDEX IF NOT EXISTS "daily_spins_day_created_idx" ON "daily_spins"("spin_day", "created_at");
CREATE INDEX IF NOT EXISTS "daily_spins_device_idx" ON "daily_spins"("device_fingerprint", "created_at");

INSERT INTO "daily_spin_config" ("id", "segments") VALUES (1, '[
  {"label":"PKR 25","amount":25,"weight":40,"color":"#7c3aed"},
  {"label":"PKR 50","amount":50,"weight":25,"color":"#c026d3"},
  {"label":"PKR 100","amount":100,"weight":15,"color":"#4f46e5"},
  {"label":"PKR 250","amount":250,"weight":10,"color":"#db2777"},
  {"label":"PKR 500","amount":500,"weight":6,"color":"#6d28d9"},
  {"label":"PKR 1,000","amount":1000,"weight":3,"color":"#9333ea"},
  {"label":"PKR 2,500","amount":2500,"weight":0.9,"color":"#be185d"},
  {"label":"PKR 5,000","amount":5000,"weight":0.1,"color":"#d97706"}
]'::jsonb) ON CONFLICT (id) DO NOTHING;

ALTER TABLE "daily_spin_config" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "daily_spins" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON "daily_spin_config", "daily_spins" FROM anon, authenticated;
GRANT SELECT ON "daily_spin_config", "daily_spins" TO authenticated;
DROP POLICY IF EXISTS "daily_spin_config_read" ON "daily_spin_config";
CREATE POLICY "daily_spin_config_read" ON "daily_spin_config" FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "daily_spins_read_own" ON "daily_spins";
CREATE POLICY "daily_spins_read_own" ON "daily_spins" FOR SELECT TO authenticated USING (auth.uid() = user_id);
