import {
  pgTable, uuid, text, boolean, integer, numeric, jsonb, timestamp,
  date, index, uniqueIndex,
} from "drizzle-orm/pg-core";

import { profiles } from "./profile";

export type DailySpinSegment = {
  label: string;
  amount: number;
  weight: number;
  color: string;
};

export const daily_spin_config = pgTable("daily_spin_config", {
  id:                    integer("id").primaryKey().default(1),
  segments:              jsonb("segments").$type<DailySpinSegment[]>().notNull(),
  enabled:               boolean("enabled").notNull().default(true),
  credit_type:           text("credit_type").notNull().default("cash"),
  wagering_multiplier:   numeric("wagering_multiplier", { precision: 8, scale: 2 }),
  updated_at:             timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const daily_spins = pgTable("daily_spins", {
  id:                  uuid("id").primaryKey().defaultRandom(),
  user_id:             uuid("user_id").notNull().references(() => profiles.id),
  spin_day:            date("spin_day").notNull(),
  idempotency_key:     uuid("idempotency_key").notNull(),
  segment_index:       integer("segment_index").notNull(),
  amount:              numeric("amount", { precision: 18, scale: 2 }).notNull(),
  credit_type:         text("credit_type").notNull(),
  wagering_multiplier: numeric("wagering_multiplier", { precision: 8, scale: 2 }),
  ip:                   text("ip"),
  user_agent:           text("user_agent"),
  device_fingerprint:  text("device_fingerprint"),
  created_at:           timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex("daily_spins_user_day_uq").on(t.user_id, t.spin_day),
  uniqueIndex("daily_spins_user_idempotency_uq").on(t.user_id, t.idempotency_key),
  index("daily_spins_day_created_idx").on(t.spin_day, t.created_at),
  index("daily_spins_device_idx").on(t.device_fingerprint, t.created_at),
]);
