import assert from "node:assert/strict";
import test from "node:test";

import {
  normalizeResetScopes,
  RESET_CONFIRMATION,
  RESET_SELECTED_CONFIRMATION,
  resetConfirmationFor,
} from "../lib/platform-reset.ts";

test("player deletion expands to every player-owned data category", () => {
  assert.deepEqual(normalizeResetScopes(["players"]), [
    "players",
    "games",
    "finance",
    "rewards",
  ]);
});

test("scope normalization ignores invalid and duplicate values", () => {
  assert.deepEqual(normalizeResetScopes(["audit", "invalid", "audit", "finance"]), [
    "finance",
    "audit",
  ]);
});

test("confirmation phrase reflects full versus partial deletion", () => {
  assert.equal(
    resetConfirmationFor(normalizeResetScopes(["players", "audit"])),
    RESET_CONFIRMATION,
  );
  assert.equal(resetConfirmationFor(["audit"]), RESET_SELECTED_CONFIRMATION);
});
