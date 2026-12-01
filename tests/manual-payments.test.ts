import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import * as manualPayments from "../lib/manual-payments.ts";
import * as limits from "../lib/finance-limits.ts";
import * as cryptoDeposits from "../lib/crypto-deposits.ts";

const proof = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jX4sAAAAASUVORK5CYII=";
const accountId = "00000000-0000-4000-8000-000000000001";
const depositBody = { gateway: "jazzcash", accountId, amount: limits.MIN_DEPOSIT, proof };

function depositRoute() {
  const source = readFileSync(new URL("../app/api/deposits/initiate/route.ts", import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  });
  const inserts: unknown[] = [];
  const accountRequests: unknown[][] = [];
  const modules: Record<string, unknown> = {
    "next/server": { NextResponse: Response },
    "@/lib/supabase/server": { createClient: () => ({ auth: { getClaims: () => ({ data: { claims: { sub: "player" } } }) } }) },
    "@/lib/db": { db: { insert: () => ({ values: (value: unknown) => {
      inserts.push(value);
      return { returning: () => [{ id: "deposit" }] };
    } }) } },
    "@/lib/supabase/schema": { deposits: { id: "id" } },
    "@/lib/actions/payment-accounts": { getManualDepositAccount: (gateway: string, id: string) => {
      accountRequests.push([gateway, id]);
      return manualPayments.isLocalPaymentGateway(gateway) && id === accountId ? {
        id, credentials: { account_title: "Merchant", till_id: "9001", qr_image: proof },
      } : null;
    } },
    "@/lib/actions/wallet": { getOrCreateWallet: () => ({ id: "wallet" }) },
    "@/lib/finance-limits": limits,
    "@/lib/manual-payments": manualPayments,
    "@/lib/notifications/discord": { notifyDeposit: () => {} },
  };
  const exports = {} as { POST: (req: Request) => Promise<Response> };
  runInNewContext(outputText, { exports, console, require: (name: string) => {
    assert.ok(name in modules, `Unexpected deposit dependency ${name}`);
    return modules[name];
  } });
  const post = (body: object) => exports.POST(new Request("http://localhost/api/deposits/initiate", {
    method: "POST", body: JSON.stringify(body),
  }));
  return { post, inserts, accountRequests };
}

test("JazzCash and Easypaisa deposits with a screenshot and no TID wait for approval", async () => {
  for (const gateway of manualPayments.LOCAL_PAYMENT_GATEWAYS) {
    const { post, inserts, accountRequests } = depositRoute();
    const result = await post({ ...depositBody, gateway });
    assert.equal(result.status, 200);
    assert.deepEqual(await result.json(), { status: "pending", depositId: "deposit" });
    assert.deepEqual(accountRequests, [[gateway, accountId]]);
    assert.deepEqual(JSON.parse(JSON.stringify(inserts)), [{
      user_id: "player", wallet_id: "wallet", payment_account_id: accountId,
      amount: depositBody.amount.toFixed(2), currency: "PKR", status: "pending", proof_url: proof,
      metadata: { manual: true, deposit_bonus: 70, sender_ref: null, receiving_account: { title: "Merchant", number: null, till_id: "9001" } },
    }]);
  }
});

test("local deposits keep references supplied by older clients", async () => {
  const { post, inserts, accountRequests } = depositRoute();
  const result = await post({ ...depositBody, senderRef: "TX-1234" });
  assert.equal(result.status, 200);
  assert.deepEqual(await result.json(), { status: "pending", depositId: "deposit" });
  assert.deepEqual(accountRequests, [["jazzcash", accountId]]);
  assert.deepEqual(JSON.parse(JSON.stringify(inserts)), [{
    user_id: "player", wallet_id: "wallet", payment_account_id: accountId,
    amount: depositBody.amount.toFixed(2), currency: "PKR", status: "pending", proof_url: proof,
    metadata: { manual: true, deposit_bonus: 70, sender_ref: "TX-1234", receiving_account: { title: "Merchant", number: null, till_id: "9001" } },
  }]);
});

test("local deposits reject invalid references, inactive accounts, retired gateways and missing or invalid proof", async () => {
  const { post, inserts } = depositRoute();
  for (const change of [
    { senderRef: "" }, { accountId: "00000000-0000-4000-8000-000000000002" }, { gateway: "retired" }, { proof: undefined },
    { proof: "data:image/svg+xml;base64,PHN2Zy8+" },
    { amount: 999.99 }, { amount: 20_000.01 },
  ]) {
    assert.equal((await post({ ...depositBody, ...change })).status, 400);
  }
  assert.equal(inserts.length, 0);
});

test("new deposits earn 7 percent, rounded to two decimal places", () => {
  assert.equal(limits.MIN_DEPOSIT, 1_000);
  assert.equal(limits.DEPOSIT_BONUS_PERCENT, 7);
  assert.equal(limits.calculateDepositBonus(1_000), 70);
  assert.equal(limits.calculateDepositBonus(1_000.07), 70);
  assert.equal(limits.calculateDepositBonus(1_000.08), 70.01);
  assert.equal(limits.calculateDepositBonus(1_400), 98);
  assert.equal(limits.getDepositBonus({ manual: true }), 0);
  assert.equal(limits.getDepositBonus({ deposit_bonus: 500 }), 500);
});

test("approval credits the principal and promised bonus once for the same deposit", async () => {
  const source = readFileSync(new URL("../lib/actions/admin.ts", import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  });
  const deposit = {
    status: "pending", id: "deposit", wallet_id: "wallet", amount: "1000.00", currency: "PKR",
    metadata: { deposit_bonus: 500 }, proof_url: proof,
  };
  const credits: unknown[][] = [];
  const tx = {
    select: () => {
      const query = {
        from: () => query, innerJoin: () => query, where: () => query,
        for: () => [{ deposit, gateway: "jazzcash" }], limit: () => [],
      };
      return query;
    },
    execute: () => {},
    update: () => ({ set: (values: { status: string }) => ({ where: () => { deposit.status = values.status; } }) }),
    insert: () => ({ values: () => {} }),
  };
  const noop = () => {};
  const modules: Record<string, unknown> = {
    "@/lib/db": { db: { transaction: (work: (db: typeof tx) => unknown) => work(tx) } },
    "@/lib/supabase/schema": { deposits: {}, payment_accounts: {}, withdrawals: {} },
    "drizzle-orm": { sql: noop, eq: noop, and: noop },
    "next/cache": { revalidatePath: noop },
    "./wallet": { creditWallet: (_tx: unknown, ...args: unknown[]) => { credits.push(args); } },
    "@/lib/auth/permissions": { verifyCapability: () => ({ id: "admin", username: "reviewer" }) },
    "@/lib/notifications/discord": { notifyDeposit: noop },
    "@/lib/crypto-deposits": cryptoDeposits,
    "@/lib/manual-payments": manualPayments,
    "@/lib/finance-limits": limits,
  };
  const exports = {} as { adminForceCompleteDeposit: (id: string, reference: string) => Promise<void> };
  runInNewContext(outputText, { exports, require: (name: string) => modules[name] ?? {} });

  await exports.adminForceCompleteDeposit(deposit.id, "TX-1234");
  await assert.rejects(exports.adminForceCompleteDeposit(deposit.id, "TX-1234"), /Only pending deposits/);
  assert.deepEqual(credits.map((args) => args.slice(0, 5)), [
    ["wallet", 1_000, "deposit", "deposit", "deposit"],
    ["wallet", 500, "deposit_bonus", "deposit", "deposit"],
  ]);
});

test("receipt formatting is normalized and unresolved legacy payouts stay outside manual settlement", () => {
  assert.equal(manualPayments.normalizePaymentReference(" tx-12 34 "), "TX1234");
  assert.equal(manualPayments.normalizePaymentReference("---"), null);
  assert.equal(manualPayments.canReviewWithdrawal("pending", null), true);
  assert.equal(manualPayments.canReviewWithdrawal("pending", { provider: "legacy", dispatch: "manual_review" }), true);
  assert.equal(manualPayments.canReviewWithdrawal("pending", { provider: "legacy", dispatch: "unknown" }), false);
  assert.equal(manualPayments.canReviewWithdrawal("processing", null), false);
  assert.equal(manualPayments.canReviewWithdrawal("completed", null), false);
});
