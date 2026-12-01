import assert from "node:assert/strict";
import test from "node:test";
import { getDailyRewardOffer } from "../lib/daily-reward.ts";

test("daily reward changes at midnight Pakistan time", () => {
  assert.deepEqual(getDailyRewardOffer(new Date("2026-12-01T18:59:59.999Z")), {
    day: "2026-12-01",
    amount: 500,
    nextResetAt: "2026-12-01T19:00:00.000Z",
  });
  assert.deepEqual(getDailyRewardOffer(new Date("2026-12-01T19:00:00.000Z")), {
    day: "2026-12-02",
    amount: 1000,
    nextResetAt: "2026-12-02T19:00:00.000Z",
  });
});

test("reward amounts repeat every four Pakistan calendar days", () => {
  const amounts = [30, 1, 2, 3, 4, 5].map((day, index) =>
    getDailyRewardOffer(new Date(Date.UTC(2026, index === 0 ? 10 : 11, day))).amount,
  );
  assert.deepEqual(amounts, [2000, 500, 1000, 200, 2000, 500]);
});
