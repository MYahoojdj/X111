import assert from "node:assert/strict";
import test from "node:test";

import { identityFromEmail } from "../lib/auth/email-identity.ts";

test("email prefix becomes the player name and username", () => {
  assert.deepEqual(identityFromEmail("muhabat.khan@gmail.com"), {
    displayName: "Muhabat Khan",
    username: "muhabat_khan",
  });
});

test("plus aliases and numbers are converted cleanly", () => {
  assert.deepEqual(identityFromEmail("player.one99+promo@example.com"), {
    displayName: "Player One 99",
    username: "player_one_99",
  });
});
