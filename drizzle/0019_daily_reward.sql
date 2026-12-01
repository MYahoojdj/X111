CREATE TABLE IF NOT EXISTS "daily_reward_claims" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "user_id" uuid NOT NULL REFERENCES "profiles"("id") ON DELETE CASCADE,
  "claim_day" date NOT NULL,
  "amount" integer NOT NULL,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "daily_reward_claims_amount_ck" CHECK ("amount" > 0),
  CONSTRAINT "daily_reward_claims_user_day_uq" UNIQUE ("user_id", "claim_day")
);
--> statement-breakpoint
ALTER TABLE "daily_reward_claims" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON "daily_reward_claims" FROM anon, authenticated;
