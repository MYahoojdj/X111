import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import {
  DEFAULT_DAILY_SPIN_SEGMENTS,
  karachiSpinDay,
  nextKarachiReset,
  pickWeightedSegment,
  themedDailySpinSegments,
} from "../lib/daily-spin.ts";

test("weighted picker follows configured distribution over 1,000,000 spins", () => {
  const runs = 1_000_000;
  const counts = DEFAULT_DAILY_SPIN_SEGMENTS.map(() => 0);
  for (let index = 0; index < runs; index += 1) counts[pickWeightedSegment(DEFAULT_DAILY_SPIN_SEGMENTS)] += 1;
  DEFAULT_DAILY_SPIN_SEGMENTS.forEach((segment, index) => {
    const actualPercent = counts[index] / runs * 100;
    const standardDeviationPercent = Math.sqrt((segment.weight / 100) * (1 - segment.weight / 100) / runs) * 100;
    const tolerance = Math.max(0.03, standardDeviationPercent * 6);
    assert.ok(Math.abs(actualPercent - segment.weight) <= tolerance, `${segment.label}: expected ${segment.weight}%, got ${actualPercent.toFixed(4)}%`);
  });
});

test("Karachi spin day changes exactly at midnight PKT", () => {
  const before = new Date("2026-11-03T18:59:59.999Z"); // 23:59:59.999 PKT
  const after = new Date("2026-11-03T19:00:00.000Z");  // 00:00:00 PKT
  assert.equal(karachiSpinDay(before), "2026-11-03");
  assert.equal(karachiSpinDay(after), "2026-11-04");
  assert.equal(nextKarachiReset(before).toISOString(), "2026-11-03T19:00:00.000Z");
  assert.equal(nextKarachiReset(after).toISOString(), "2026-11-04T19:00:00.000Z");
});

test("legacy default colors are restyled without changing prizes, order or custom colors", () => {
  const top = { ...DEFAULT_DAILY_SPIN_SEGMENTS[7], color: "#D97706" };
  const custom = { ...DEFAULT_DAILY_SPIN_SEGMENTS[0], color: "#009944" };
  const legacy = { ...DEFAULT_DAILY_SPIN_SEGMENTS[1], color: "#c026d3", weight: 30 };
  assert.deepEqual(themedDailySpinSegments([top, custom, legacy]), [
    DEFAULT_DAILY_SPIN_SEGMENTS[7],
    custom,
    { ...DEFAULT_DAILY_SPIN_SEGMENTS[1], weight: 30 },
  ]);
});

test("migration enforces one spin per player/day and idempotent requests", async () => {
  const migration = await readFile(new URL("../drizzle/0017_daily_free_spin.sql", import.meta.url), "utf8");
  assert.match(migration, /UNIQUE \("user_id", "spin_day"\)/);
  assert.match(migration, /UNIQUE \("user_id", "idempotency_key"\)/);
  assert.match(migration, /auth\.uid\(\) = user_id/);
  assert.match(migration, /REVOKE ALL ON "daily_spin_config", "daily_spins" FROM anon, authenticated/);
});
