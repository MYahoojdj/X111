import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import vm from "node:vm";
import crypto from "node:crypto";
import ts from "typescript";
import { aviatorRoundKey, roundAt, roundAfter } from "../lib/skyrise-sequence.ts";
import { validateAviatorSettlement, waitForAviatorCrash, type AviatorSettlement } from "../lib/games/aviator-settlement.ts";

let round = roundAt(Date.parse("2026-11-17T08:00:00Z"));
while (round.crashAt <= 2) round = roundAfter(round.startsAt);
const payload = (): AviatorSettlement => ({
  variant: "aviator", roundId: "00000000-0000-4000-8000-000000000001", sequenceKey: aviatorRoundKey(round),
  bets: [{ slot: "A", amount: 100, autoCashoutAt: null }], betOutcomes: [{ slot: "A", cashedOutAt: 2 }],
});

test("frontend ID and clock key settle a win without a registered round", () => {
  const result = validateAviatorSettlement(payload(), round.crashesAt + 1);
  assert.equal(result.stake, 100);
  assert.equal(result.payout, 200);
  assert.equal(result.round.crashAt, round.crashAt);
});
test("settlement maps both slots by ID instead of array order", () => {
  const input = payload();
  input.bets.push({ slot: "B", amount: 500, autoCashoutAt: null });
  input.betOutcomes = [{ slot: "B", cashedOutAt: null }, { slot: "A", cashedOutAt: 2 }];
  const result = validateAviatorSettlement(input, round.crashesAt + 1);
  assert.equal(result.stake, 600);
  assert.equal(result.payout, 200);
  assert.equal(result.outcomes[1].profit, -500);
});
test("server derives automatic cashout from the target and real clock crash", () => {
  const input = payload();
  input.bets[0].autoCashoutAt = 2;
  input.betOutcomes[0].cashedOutAt = null;
  assert.equal(validateAviatorSettlement(input, round.crashesAt + 1).payout, 200);
  let low = roundAfter(round.startsAt);
  while (low.crashAt >= 2) low = roundAfter(low.startsAt);
  input.sequenceKey = aviatorRoundKey(low);
  assert.equal(validateAviatorSettlement(input, low.crashesAt + 1).payout, 0);
});
test("server rejects live rounds, forged multipliers, duplicate slots and invalid amounts", () => {
  assert.throws(() => validateAviatorSettlement(payload(), round.flightAt));
  for (const amount of [NaN, Infinity, -100, 0, 9, 20001, 100.001]) {
    const input = payload(); input.bets[0].amount = amount;
    assert.throws(() => validateAviatorSettlement(input, round.crashesAt + 1));
  }
  for (const cashedOutAt of [NaN, Infinity, 0, round.crashAt, round.crashAt + 1]) {
    const input = payload(); input.betOutcomes[0].cashedOutAt = cashedOutAt;
    assert.throws(() => validateAviatorSettlement(input, round.crashesAt + 1));
  }
  const duplicate = payload(); duplicate.bets.push(duplicate.bets[0]);
  assert.throws(() => validateAviatorSettlement(duplicate, round.crashesAt + 1));
  const missing = payload(); missing.betOutcomes = [];
  assert.throws(() => validateAviatorSettlement(missing, round.crashesAt + 1));
});

test("one early settlement waits for the server crash, then pays once despite concurrent retries", async () => {
  const source = ts.createSourceFile("aviator.ts", fs.readFileSync(new URL("../lib/actions/aviator.ts", import.meta.url), "utf8"), ts.ScriptTarget.Latest, true);
  const action = source.statements.find((node) => ts.isFunctionDeclaration(node) && node.name?.text === "settleAviatorRound");
  assert.ok(action);
  const code = ts.transpileModule(action.getText(source), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).outputText;
  const wallet = { id: "wallet", balance: "1000", total_wagered: "0", total_won: "0" };
  let now = round.crashesAt - 12000;
  const waits: number[] = [];
  const rounds: Array<Record<string, unknown>> = [];
  const entries: Array<Record<string, unknown>> = [];
  const betRows: Array<Record<string, unknown>> = [];
  const roundTable = {}, betTable = {}, ledgerTable = {}, walletTable = {};
  const tx = {
    select: () => ({ from: (table: object) => ({ where: () => ({
      for: async () => [wallet],
      limit: async () => table === roundTable ? rounds.filter((row) => (row.outcome as { sequenceKey: string }).sequenceKey === aviatorRoundKey(round)) : [],
    }) }) }),
    insert: (table: object) => ({ values: async (values: Record<string, unknown> | Array<Record<string, unknown>>) => {
      const rows = Array.isArray(values) ? values : [values];
      (table === roundTable ? rounds : table === betTable ? betRows : entries).push(...rows);
    } }),
    update: () => ({ set: (values: object) => ({ where: async () => { Object.assign(wallet, values); } }) }),
  };
  let queue = Promise.resolve();
  const context = {
    exports: {} as { settleAviatorRound: (input: AviatorSettlement) => Promise<{ newBalance: number; replayed: boolean }> },
    crypto, Date: class extends Date { static now() { return now; } },
    createClient: async () => ({ auth: { getClaims: async () => ({ data: { claims: { sub: "test-user" } } }) } }),
    validateAviatorSettlement, assertGamePlayable: async () => {},
    waitForAviatorCrash: (crashesAt: number) => waitForAviatorCrash(crashesAt, () => now, async (ms) => {
      assert.equal(rounds.length, 0);
      assert.equal(wallet.balance, "1000", "no debit or payout before the authoritative crash");
      waits.push(ms); now += ms;
    }),
    db: { transaction: async (fn: (transaction: typeof tx) => Promise<unknown>) => {
      assert.ok(now >= round.crashesAt, "the transaction must start after the crash");
      const previous = queue;
      let release!: () => void;
      queue = new Promise<void>((resolve) => { release = resolve; });
      await previous;
      try { return await fn(tx); } finally { release(); }
    } },
    wallets: walletTable, game_rounds: roundTable, bets: betTable, transactions: ledgerTable,
    and: () => ({}), or: () => ({}), eq: () => ({}), sql: () => ({}),
  };
  vm.runInNewContext(code, context);
  const results = await Promise.all([context.exports.settleAviatorRound(payload()), context.exports.settleAviatorRound(payload())]);
  assert.equal(results[0].newBalance, 1100);
  assert.equal(results[1].replayed, true);
  const anotherId = { ...payload(), roundId: "00000000-0000-4000-8000-000000000002" };
  assert.equal((await context.exports.settleAviatorRound(anotherId)).replayed, true);
  assert.equal(wallet.balance, "1100");
  assert.equal(wallet.total_wagered, "100");
  assert.equal(wallet.total_won, "200");
  assert.equal(rounds.length, 1);
  assert.equal(betRows.length, 1);
  assert.equal(entries.length, 2);
  assert.equal(waits.length, 1);
  assert.equal(waits[0], 12025);
});

test("an early request validates its payload before waiting and rejects distant future rounds", async () => {
  const input = payload();
  assert.equal(validateAviatorSettlement(input, round.crashesAt - 10000, true).payout, 200);
  assert.throws(() => validateAviatorSettlement(input, round.crashesAt - 60001, true));
  input.bets[0].amount = NaN;
  assert.throws(() => validateAviatorSettlement(input, round.crashesAt - 10000, true));
});
