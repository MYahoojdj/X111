import { index, integer, pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";

import { bets, game_rounds } from "./game";
import { profiles } from "./profile";

export const colour_periods = pgTable("colour_periods", {
  id:            uuid("id").primaryKey().defaultRandom(),
  mode:          text("mode").notNull(),
  period_number: text("period_number").notNull(),
  starts_at:     timestamp("starts_at", { withTimezone: true }).notNull(),
  ends_at:       timestamp("ends_at", { withTimezone: true }).notNull(),
  server_seed:   text("server_seed").notNull(),
  seed_hash:     text("seed_hash").notNull(),
  result_number: integer("result_number"),
  round_id:      uuid("round_id").references(() => game_rounds.id),
  settled_at:    timestamp("settled_at", { withTimezone: true }),
  created_at:    timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex("colour_periods_mode_number_uq").on(t.mode, t.period_number),
  uniqueIndex("colour_periods_round_uq").on(t.round_id),
  index("colour_periods_due_idx").on(t.mode, t.settled_at, t.ends_at),
]);

export const colour_bet_idempotency = pgTable("colour_bet_idempotency", {
  id:              uuid("id").primaryKey().defaultRandom(),
  user_id:         uuid("user_id").notNull().references(() => profiles.id),
  idempotency_key: uuid("idempotency_key").notNull(),
  bet_id:          uuid("bet_id").notNull().references(() => bets.id),
  created_at:      timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex("colour_bet_idempotency_user_key_uq").on(t.user_id, t.idempotency_key),
  uniqueIndex("colour_bet_idempotency_bet_uq").on(t.bet_id),
]);
