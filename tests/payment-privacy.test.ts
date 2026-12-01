import assert from "node:assert/strict";
import test from "node:test";

import {
  maskPaymentDestination,
  maskWithdrawalDescription,
  paymentGatewayFromDescription,
} from "../lib/payment-privacy.ts";

test("payment destinations reveal only their final three characters", () => {
  assert.equal(maskPaymentDestination("03134455878"), "••••••••878");
  assert.equal(maskPaymentDestination("12"), "••••••••12");
  assert.equal(maskPaymentDestination(""), "");
});

test("legacy withdrawal descriptions are masked", () => {
  assert.equal(
    maskWithdrawalDescription("Withdrawal via jazzcash to 03134455878"),
    "Withdrawal via jazzcash to ••••••••878",
  );
});

test("supported provider is detected for record icons", () => {
  assert.equal(paymentGatewayFromDescription("Withdrawal via JazzCash to ••••••••878"), "jazzcash");
  assert.equal(paymentGatewayFromDescription("Withdrawal via Easypaisa to ••••••••345"), "easypaisa");
  assert.equal(paymentGatewayFromDescription("Bet settled"), null);
});
