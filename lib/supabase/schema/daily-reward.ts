import { sql } from "drizzle-orm";
import { check, date, integer, pgTable, timestamp, unique, uuid } from "drizzle-orm/pg-core";
import { profiles } from "./profile";

export const daily_reward_claims = pgTable("daily_reward_claims", {
  id: uuid("id").primaryKey().defaultRandom(),
  user_id: uuid("user_id").notNull().references(() => profiles.id, { onDelete: "cascade" }),
  claim_day: date("claim_day").notNull(),
  amount: integer("amount").notNull(),
  created_at: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  unique("daily_reward_claims_user_day_uq").on(t.user_id, t.claim_day),
  check("daily_reward_claims_amount_ck", sql`${t.amount} > 0`),
]);
