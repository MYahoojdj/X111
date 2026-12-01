import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

import { deriveColourResult } from "../lib/games/colour-prediction-result.ts";
import {
  COLOUR_SELECTIONS,
  colourMultiplier,
  colourRtp,
  numberColours,
  periodAt,
  type ColourSelection,
} from "../lib/games/colour-prediction.ts";

test("periods align to UTC boundaries and lock five seconds before the end", () => {
  const justBefore = periodAt("1m", Date.parse("2026-11-03T00:00:59.999Z"));
  const boundary = periodAt("1m", Date.parse("2026-11-03T00:01:00.000Z"));
  assert.equal(justBefore.periodNumber, "2026110310000");
  assert.equal(boundary.periodNumber, "2026110310001");
  assert.equal(justBefore.startsAt.toISOString(), "2026-11-03T00:00:00.000Z");
  assert.equal(justBefore.endsAt.toISOString(), "2026-11-03T00:01:00.000Z");
  assert.equal(justBefore.locksAt.toISOString(), "2026-11-03T00:00:55.000Z");

  assert.equal(periodAt("3m", Date.parse("2026-11-03T23:59:59.999Z")).periodNumber, "2026110330479");
  assert.equal(periodAt("5m", Date.parse("2026-11-04T00:00:00.000Z")).periodNumber, "2026110450000");
  assert.equal(periodAt("1m", Date.parse("2026-11-03T06:52:00.000Z")).periodNumber, "2026110310412");
});

test("number-to-colour mapping matches Wingo rules", () => {
  assert.deepEqual(numberColours(0), ["red", "violet"]);
  assert.deepEqual(numberColours(5), ["green", "violet"]);
  for (const number of [1, 3, 7, 9]) assert.deepEqual(numberColours(number), ["green"]);
  for (const number of [2, 4, 6, 8]) assert.deepEqual(numberColours(number), ["red"]);
});

test("multipliers and every selection RTP match the paytable", () => {
  const expected = (selection: ColourSelection) => {
    if (selection === "green" || selection === "red") return 0.95;
    if (selection === "violet" || /^\d$/.test(selection)) return 0.9;
    return 0.98;
  };
  for (const selection of COLOUR_SELECTIONS) {
    assert.ok(Math.abs(colourRtp(selection) - expected(selection)) < 1e-12, selection);
  }
  assert.equal(colourMultiplier("green", 5), 1.5);
  assert.equal(colourMultiplier("red", 0), 1.5);
  assert.equal(colourMultiplier("violet", 5), 4.5);
  assert.equal(colourMultiplier("7", 7), 9);
  assert.equal(colourMultiplier("big", 5), 1.96);
  assert.equal(colourMultiplier("small", 4), 1.96);
});

test("shared result derivation is deterministic and approximately uniform", () => {
  const periodNumber = "2026110310412";
  assert.equal(
    deriveColourResult("same-server-seed", "1m", periodNumber),
    deriveColourResult("same-server-seed", "1m", periodNumber),
  );

  const counts = Array.from({ length: 10 }, () => 0);
  const runs = 100_000;
  for (let index = 0; index < runs; index += 1) {
    counts[deriveColourResult(`seed-${index}`, "1m", periodNumber)] += 1;
  }
  for (const [number, observed] of counts.entries()) {
    assert.ok(Math.abs(observed - runs / 10) < 500, `${number}: ${observed}`);
  }
});

test("migration contains period and idempotency uniqueness constraints", () => {
  const sql = fs.readFileSync(path.join(process.cwd(), "drizzle", "0018_colour_prediction.sql"), "utf8");
  assert.match(sql, /UNIQUE \("mode", "period_number"\)/);
  assert.match(sql, /UNIQUE \("user_id", "idempotency_key"\)/);
});
