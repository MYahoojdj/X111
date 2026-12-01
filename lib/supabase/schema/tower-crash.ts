import { pgTable, uuid, text, jsonb, timestamp, uniqueIndex, index } from "drizzle-orm/pg-core";
import { profiles } from "./profile";
import { game_rounds } from "./game";

export const tower_crash_preparations = pgTable("tower_crash_preparations", {
  id: uuid("id").primaryKey().defaultRandom(),
  user_id: uuid("user_id").notNull().references(() => profiles.id),
  request_id: uuid("request_id").notNull(),
  stake_minor: text("stake_minor").notNull(),
  risk: text("risk").notNull(),
  client_seed: text("client_seed").notNull(),
  server_seed: text("server_seed").notNull(),
  seed_hash: text("seed_hash").notNull(),
  commitment: text("commitment").notNull(),
  policy_snapshot: jsonb("policy_snapshot").notNull(),
  expires_at: timestamp("expires_at", { withTimezone: true }).notNull(),
  consumed_round_id: uuid("consumed_round_id").references(() => game_rounds.id),
  created_at: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [uniqueIndex("tower_crash_preparations_user_request_uq").on(t.user_id, t.request_id), index("tower_crash_preparations_owner_idx").on(t.user_id, t.expires_at)]);

export const tower_crash_active_rounds = pgTable("tower_crash_active_rounds", {
  id: uuid("id").primaryKey().defaultRandom(),
  user_id: uuid("user_id").notNull().references(() => profiles.id),
  currency: text("currency").notNull().default("PKR"),
  round_id: uuid("round_id").notNull().references(() => game_rounds.id),
  created_at: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [uniqueIndex("tower_crash_active_user_currency_uq").on(t.user_id, t.currency), uniqueIndex("tower_crash_active_round_uq").on(t.round_id)]);

export const tower_crash_requests = pgTable("tower_crash_requests", {
  id: uuid("id").primaryKey().defaultRandom(),
  user_id: uuid("user_id").notNull().references(() => profiles.id),
  request_id: uuid("request_id").notNull(),
  action: text("action").notNull(),
  payload_hash: text("payload_hash").notNull(),
  preparation_id: uuid("preparation_id").references(() => tower_crash_preparations.id),
  round_id: uuid("round_id").references(() => game_rounds.id),
  response: jsonb("response").notNull(),
  created_at: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [uniqueIndex("tower_crash_requests_user_request_uq").on(t.user_id, t.request_id), index("tower_crash_requests_round_idx").on(t.round_id)]);
