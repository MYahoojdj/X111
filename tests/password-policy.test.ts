import assert from "node:assert/strict";
import test from "node:test";

import {
  MIN_PASSWORD_LENGTH,
  passwordForAuthProvider,
  passwordLengthError,
} from "../lib/auth/password-policy.ts";

test("account passwords use the short four-character minimum", () => {
  assert.equal(MIN_PASSWORD_LENGTH, 4);
  assert.match(passwordLengthError(), /4 characters/);
});

test("four-character player passwords satisfy the auth provider internally", () => {
  assert.equal(passwordForAuthProvider("1234"), "n11:1234");
  assert.equal(passwordForAuthProvider("123456"), "123456");
});
