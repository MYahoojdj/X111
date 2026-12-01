import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import * as cryptoDeposits from "../lib/crypto-deposits.ts";
import * as financeLimits from "../lib/finance-limits.ts";
import {
  cryptoDepositPkr, getCryptoDepositLimits, getCryptoQuote, isCryptoNetwork, isCryptoRate, MAX_CRYPTO_DEPOSIT, MIN_CRYPTO_DEPOSIT,
  nextCryptoAmount, normalizeCryptoHash,
} from "../lib/crypto-deposits.ts";

test("quotes round up and reserve a distinct amount for the same receiving wallet", () => {
  assert.equal(nextCryptoAmount("2000.00", "280", new Set()), "7.142858");
  assert.equal(nextCryptoAmount("2000.00", "280.00", new Set(["7.142858", "7.142859"])), "7.142860");
  assert.equal(nextCryptoAmount("2500.00", "250", new Set()), "10.000000");
  assert.equal(nextCryptoAmount("1401.50", "280.02", new Set(["5.005000"]), 5.005), "5.005001");
});

test("the 5 USDT minimum follows the selected wallet rate", () => {
  assert.equal(MIN_CRYPTO_DEPOSIT, 5);
  assert.deepEqual(getCryptoDepositLimits("280.03"), { minPkr: 1400.15, maxUsdt: 71.42 });
  assert.equal(cryptoDepositPkr(5, "USDT", "280.03"), 1400.15);
  assert.equal(cryptoDepositPkr(1400.15, "PKR", "280.03"), 1400.15);
  assert.equal(nextCryptoAmount("1400.15", "280.03", new Set()), "5.000000");
});

test("the crypto deposit limit is 20,000 before bonus and the largest USDT amount rounds down", () => {
  assert.equal(MAX_CRYPTO_DEPOSIT, 20_000);
  for (const rate of ["250", "280.03", "310.11"]) {
    const { maxUsdt } = getCryptoDepositLimits(rate);
    assert.ok(cryptoDepositPkr(maxUsdt, "USDT", rate) <= MAX_CRYPTO_DEPOSIT);
    assert.ok(cryptoDepositPkr(maxUsdt + 0.01, "USDT", rate) > MAX_CRYPTO_DEPOSIT);
  }
});

test("the quote service rejects over-limit payments and issues fresh quotes at 7 percent", async () => {
  const source = readFileSync(new URL("../lib/finance/crypto-deposits.ts", import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  });
  const now = Date.now();
  const address = "0x1111111111111111111111111111111111111111";
  const account = {
    id: "merchant", is_active: true, is_deposit: true,
    credentials: { crypto_mode: "primary", network: "ERC20", wallet_address: address, pkr_per_usdt: "250" },
  };
  const accounts = {};
  const deposits = {};
  const recent = [{
    id: "old-quote", user_id: "player", status: cryptoDeposits.CRYPTO_QUOTE_STATUS, amount: "20000.00", created_at: new Date(now),
    metadata: { deposit_bonus: 10_000, crypto_quote: {
      network: "ERC20", address, rate: "250", amount: "80.000000", expiresAt: new Date(now + 900_000).toISOString(),
    } },
  }];
  const inserted: Record<string, unknown>[] = [];
  const tx = {
    execute: () => {},
    select: () => ({
      from: (table: object) => ({ where: () => table === accounts ? { for: () => [account] } : recent }),
    }),
    insert: () => ({ values: (values: Record<string, unknown>) => {
      inserted.push(values);
      return { returning: () => [{ ...values, id: "new-quote" }] };
    } }),
  };
  const noop = () => {};
  const modules: Record<string, unknown> = {
    "node:crypto": {},
    "drizzle-orm": { and: noop, desc: noop, eq: noop, sql: noop },
    "@/lib/db": { db: {
      select: () => ({ from: () => ({ where: () => ({ orderBy: () => [account] }) }) }),
      transaction: (work: (transaction: typeof tx) => unknown) => work(tx),
    } },
    "@/lib/supabase/schema": { deposits, payment_accounts: accounts },
    "@/lib/actions/wallet": { getOrCreateWallet: () => ({ id: "wallet" }) },
    "@/lib/finance-limits": financeLimits,
    "@/lib/crypto-deposits": cryptoDeposits,
  };
  const exports = {} as {
    createCryptoCheckout: (userId: string, network: "ERC20", amount: number, currency: "PKR" | "USDT") =>
      Promise<cryptoDeposits.CryptoCheckout | { error: string } | null>;
  };
  runInNewContext(outputText, { exports, require: (name: string) => modules[name] });

  for (const [amount, currency] of [[20_000.01, "PKR"], [80.01, "USDT"]] as const) {
    const result = await exports.createCryptoCheckout("player", "ERC20", amount, currency);
    assert.ok(result && "error" in result && result.error.includes("20,000"));
  }
  assert.equal(inserted.length, 0);

  const quote = await exports.createCryptoCheckout("player", "ERC20", 20_000, "PKR");
  assert.ok(quote && "pkr" in quote);
  assert.equal(quote.id, "new-quote");
  assert.equal(quote.pkr, "20000.00");
  assert.equal(quote.bonus, 1_400);
  assert.equal(quote.amount, "80.000001");
  assert.equal(inserted.length, 1);
});

test("crypto validation binds a quote to a supported network and canonicalizes transaction hashes", () => {
  const hash = "ab".repeat(32);
  assert.equal(normalizeCryptoHash("0x" + hash.toUpperCase()), hash);
  assert.equal(normalizeCryptoHash("invoice-1234"), null);
  assert.equal(isCryptoNetwork("BEP20"), false);
  assert.equal(isCryptoRate("280.001"), false);
  const snapshot = { network: "TRC20", address: "saved address", amount: "7.142858", rate: "280", expiresAt: "2026-11-23T00:30:00.000Z" };
  assert.deepEqual(getCryptoQuote({ crypto_quote: snapshot }), snapshot);
  assert.equal(getCryptoQuote({ crypto_quote: { ...snapshot, network: "BEP20" } }), null);
});
