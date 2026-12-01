import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import vm from "node:vm";
import ts from "typescript";
import { aviatorBetRound, roundAt, roundAfter, phaseAt } from "../lib/skyrise-sequence.ts";

test("Aviator preview, accepted wager and stored-round settlement agree", () => {
  const now = Date.parse("2026-11-16T12:00:00Z");
  let preview = roundAt(now);
  for (let i = 0; i < 100; i++) {
    const accepted = aviatorBetRound(preview.startsAt, preview.flightAt - 500);
    const settled = roundAt(accepted.startsAt);
    assert.equal(accepted.crashAt, preview.crashAt);
    assert.equal(settled.crashAt, preview.crashAt);
    assert.equal(settled.crashesAt, preview.crashesAt);
    assert.equal(phaseAt(preview.flightAt - 500, preview), "betting");
    preview = roundAfter(preview.startsAt);
  }
});

test("server rejects stale, future, malformed and already-launched wagers", () => {
  const round = roundAt(Date.parse("2026-11-16T12:00:00Z"));
  assert.throws(() => aviatorBetRound(NaN, round.startsAt));
  assert.throws(() => aviatorBetRound(undefined as unknown as number, round.startsAt));
  assert.throws(() => aviatorBetRound(round.startsAt + 1, round.startsAt));
  assert.throws(() => aviatorBetRound(roundAfter(round.startsAt).startsAt, round.startsAt));
  assert.throws(() => aviatorBetRound(round.startsAt, round.flightAt));
  assert.throws(() => aviatorBetRound(round.startsAt, round.crashesAt));
  assert.throws(() => aviatorBetRound(round.startsAt, round.endsAt));
  assert.equal(aviatorBetRound(round.startsAt, round.flightAt - 1).crashAt, round.crashAt);
});

test("UTC midnight selects the new day's round without accepting yesterday's bet", () => {
  const midnight = Date.parse("2026-11-17T00:00:00Z");
  const previous = roundAt(midnight - 1);
  const next = roundAfter(previous.startsAt);
  assert.equal(next.startsAt, midnight);
  assert.equal(aviatorBetRound(next.startsAt, midnight).crashAt, next.crashAt);
  assert.throws(() => aviatorBetRound(previous.startsAt, midnight));
});

test("a wager received before launch survives slow authentication and wallet processing", async () => {
  // Execute the actual action with a delayed auth/database boundary, without
  // connecting a real wallet. The previous check rejected this accepted wager.
  const source = ts.createSourceFile("games.ts", fs.readFileSync(new URL("../lib/actions/games.ts", import.meta.url), "utf8"), ts.ScriptTarget.Latest, true);
  const action = source.statements.find((statement) => ts.isFunctionDeclaration(statement) && statement.name?.text === "startSkyRiseRound");
  assert.ok(action);
  const code = ts.transpileModule(action.getText(source), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const round = roundAt(Date.parse("2026-11-16T12:00:00Z"));
  let now = round.flightAt - 500;
  let tierCalls = 0;
  let personalCrashCalls = 0;
  let saved: Record<string, unknown> = {};
  const wallet = { id: "wallet", balance: "1000", total_wagered: "0" };
  const tx = {
    select: () => ({ from: () => ({ where: () => ({ for: async () => {
      now += 6000;
      return [wallet];
    } }) }) }),
    insert: () => ({ values: (values: Record<string, unknown>) => {
      if (values.game_type) saved = values;
      return { returning: async () => [{ id: "round-id" }] };
    } }),
    update: () => ({ set: () => ({ where: async () => {} }) }),
  };
  const context = {
    exports: {} as { startSkyRiseRound?: (input: unknown, receivedAt?: number) => Promise<{ crashAt: number }> },
    Date: class extends Date { static now() { return now; } },
    createClient: async () => {
      now += 2000;
      return { auth: { getClaims: async () => ({ data: { claims: { sub: "user" } } }) } };
    },
    db: { transaction: async (fn: (transaction: typeof tx) => unknown) => fn(tx) },
    wallets: {}, game_rounds: {}, transactions: {},
    MIN_BET: 10, MAX_BET: 20000,
    assertGamePlayable: async () => {},
    getPlayerWinProbability: async () => {
      tierCalls++;
      return { winProbability: 35, isPromo: false, uncapped: false };
    },
    generateServerSeed: () => ({ seed: "unused", hash: "unused" }),
    genSkyRiseCrashAt: () => {
      personalCrashCalls++;
      return { crashAt: 2.75, isWin: true, effectivePct: 35, expectedRtp: 0.97 };
    },
    eq: () => ({}), and: () => ({}), aviatorBetRound,
  };
  vm.runInNewContext(code, context);
  const result = await context.exports.startSkyRiseRound!({ variant: "aviator", sequenceStartsAt: round.startsAt, bets: [{ amount: 100, autoCashoutAt: 2 }] });
  assert.ok(now > round.flightAt);
  assert.equal(result.crashAt, round.crashAt);
  assert.equal((saved.outcome as { sequenceStartsAt: number }).sequenceStartsAt, round.startsAt);
  assert.equal(tierCalls, 0, "Aviator must not use player tiers");
  assert.equal(personalCrashCalls, 0, "Aviator must not generate a personal crash");
  const proxyArrival = round.flightAt - 500;
  now = round.flightAt + 20000;
  const delayedByProxy = await context.exports.startSkyRiseRound!({ variant: "aviator", sequenceStartsAt: round.startsAt, bets: [{ amount: 100, autoCashoutAt: 2 }] }, proxyArrival);
  assert.equal(delayedByProxy.crashAt, round.crashAt, "session verification before the route cannot invalidate an on-time wager");
  const nexflight = await context.exports.startSkyRiseRound!({ variant: "nexflight", bets: [{ amount: 100, autoCashoutAt: 2 }] });
  assert.equal(nexflight.crashAt, 2.75);
  assert.equal(tierCalls, 1, "NexFlight keeps player tiers");
  assert.equal(personalCrashCalls, 1, "NexFlight keeps server-generated crashes");
});
