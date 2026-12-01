import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import test from "node:test";
import ts from "typescript";
import { aviatorBetRound, aviatorRoundKey, roundAt, roundAfter, phaseAt, POST_MS } from "../lib/skyrise-sequence.ts";
import { syncAviatorClock } from "../lib/games/aviator-clock.ts";
import type { AviatorSettlement } from "../lib/games/aviator-settlement.ts";

const source = ts.createSourceFile("game.tsx", fs.readFileSync(new URL("../components/games/skyrise/sky-rise-game.tsx", import.meta.url), "utf8"), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
let bettingEffect = "";
let postEffect = "";
let autoBetFunction = "";
let flightEffect = "";
let crashEffect = "";
let recordCashout = "";
function visit(node: ts.Node) {
  if (ts.isCallExpression(node) && node.expression.getText(source) === "useEffect" && node.arguments[0]?.getText(source).includes("const prefetchRound =")) bettingEffect = node.arguments[0].getText(source);
  if (ts.isCallExpression(node) && node.expression.getText(source) === "useEffect" && node.arguments[0]?.getText(source).includes('if (phase !== "post")')) postEffect = node.arguments[0].getText(source);
  if (ts.isFunctionDeclaration(node) && node.name?.text === "resolveAutoBet") autoBetFunction = node.getText(source);
  if (ts.isCallExpression(node) && node.expression.getText(source) === "useEffect" && node.arguments[0]?.getText(source).includes("const autoCashed = new Set")) flightEffect = node.arguments[0].getText(source);
  if (ts.isCallExpression(node) && node.expression.getText(source) === "useEffect" && node.arguments[0]?.getText(source).includes('if (phase !== "crash")')) crashEffect = node.arguments[0].getText(source);
  if (ts.isVariableDeclaration(node) && node.name.getText(source) === "recordAviatorCashout" && node.initializer && ts.isCallExpression(node.initializer)) recordCashout = node.initializer.arguments[0].getText(source);
  ts.forEachChild(node, visit);
}
visit(source);
assert.ok(bettingEffect, "load the actual betting effect, not a duplicate implementation");
const code = ts.transpileModule(`(${bettingEffect})();`, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
type Bet = { status: string; autoBet: boolean; amount: number; autoCashout: boolean; autoCashoutTarget: number };
const flush = async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); };

async function flight(late: boolean, lateSecondSlot = false, initialBet?: Bet, timestamp = Date.parse("2026-11-16T18:23:00Z"), ready = true, variant = "aviator") {
  const round = roundAt(timestamp);
  let now = round.flightAt - 2500;
  const frames: Array<() => void> = [];
  const a = { current: initialBet ?? { status: "queued", autoBet: true, amount: 100, autoCashout: true, autoCashoutTarget: 2 } as Bet };
  const b = { current: { ...a.current, status: "idle", amount: 500 } };
  const phases: string[] = [];
  const errors: string[] = [];
  const requests: Array<Record<string, unknown>> = [];
  const context = {
    phase: "betting", clockReady: ready, variant, BETS_LOCK_SECONDS: 1, ROUND_BETTING_SECONDS: 5, phaseAt,
    currentRound: () => round, serverNow: () => now, roundAfter, aviatorRoundKey,
    sharedRoundRef: { current: round }, flightStartRef: { current: 0 },
    crashedRef: { current: false }, betsLockedRef: { current: false },
    pendingFlightRef: { current: false }, prefetchedCrashRef: { current: null },
    countdownOverRef: { current: false }, skyRiseRoundIdRef: { current: null },
    crypto: { randomUUID: () => "00000000-0000-4000-8000-000000000001" },
    aviatorRoundRef: { current: null as null | AviatorSettlement },
    queuedStakesRef: { current: new Map([["A", 100]]) },
    aviatorDeltasRef: { current: new Map<string, number>() },
    settlementQueueRef: { current: Promise.resolve() },
    recordAviatorCashout: undefined as unknown as (slot: string, cashout: number) => void,
    betARef: a, betBRef: b,
    setBetA: (update: Bet | ((bet: Bet) => Bet)) => { a.current = typeof update === "function" ? update(a.current) : update; },
    setBetB: (update: Bet | ((bet: Bet) => Bet)) => { b.current = typeof update === "function" ? update(b.current) : update; },
    setPhase: (phase: string) => phases.push(phase),
    setBetError: (error: string) => errors.push(error),
    setCountdown: () => {}, setRoundSeed: () => {}, setBalance: () => {},
    setMultiplier: () => {}, setCrashAt: (crash: number) => assert.equal(crash, variant === "aviator" ? round.crashAt : 2.75),
    decodeCrashAt: () => 2.75, genCrashMultiplier: () => 1.5,
    requestAnimationFrame: (fn: () => void) => { frames.push(fn); return frames.length; },
    cancelAnimationFrame: () => {},
    fetch: async (_url: string, init: { body: string }) => {
      const body = JSON.parse(init.body);
      requests.push(body);
      if (body.variant === "aviator") assert.equal(aviatorBetRound(body.sequenceKey, now).crashAt, round.crashAt);
      return { ok: !late, json: async () => late
        ? { error: "Aviator betting has closed for this round" }
        : { roundId: "accepted-round", newBalance: 900 } };
    },
  };
  context.recordAviatorCashout = vm.runInNewContext(ts.transpileModule(`(${recordCashout})`, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText, context);
  vm.runInNewContext(code, context);
  frames.shift()?.();
  if (lateSecondSlot) b.current.status = "queued";
  await flush();
  now = variant === "nexflight" ? round.flightAt + 2500 : round.flightAt;
  frames.shift()?.();
  await flush();
  return { a: a.current, b: b.current, phases, errors, requests, context, round, advance: (time: number) => { now = time; } };
}

test("Aviator accepted autoplay stake becomes cashout-ready at launch", async () => {
  const result = await flight(false);
  assert.equal(result.a.status, "inflight");
  assert.equal(result.a.autoBet, true);
  assert.equal(result.context.aviatorRoundRef.current?.roundId, "00000000-0000-4000-8000-000000000001");
  assert.equal(result.requests.length, 0, "Aviator never registers a round before flight");
  assert.equal(result.phases.at(-1), "flight");
  assert.deepEqual(result.errors, []);
});

test("NexFlight still registers its bet and uses the server round ID", async () => {
  const result = await flight(false, false, undefined, undefined, true, "nexflight");
  assert.equal(result.requests.length, 1);
  assert.equal(result.requests[0].variant, "nexflight");
  assert.equal(result.context.skyRiseRoundIdRef.current, "accepted-round");
  assert.equal(result.context.aviatorRoundRef.current, null);
  assert.equal(result.a.status, "inflight");
});

test("Aviator cannot submit or start a round until server clock synchronization completes", async () => {
  const result = await flight(false, false, undefined, undefined, false);
  assert.equal(result.requests.length, 0);
  assert.equal(result.phases.length, 0);
  assert.equal(result.a.status, "queued");
});

test("server placement availability cannot prevent an Aviator flight", async () => {
  const result = await flight(true);
  assert.equal(result.a.status, "inflight");
  assert.equal(result.requests.length, 0);
  assert.equal(result.a.autoBet, true);
  assert.equal(result.context.skyRiseRoundIdRef.current, null);
  assert.equal(result.phases.at(-1), "flight");
  assert.deepEqual(result.errors, []);
});

test("both slots queued before launch are included in Aviator's local round", async () => {
  const result = await flight(false, true);
  assert.equal(result.a.status, "inflight");
  assert.equal(result.b.status, "inflight");
  assert.equal(result.context.aviatorRoundRef.current?.bets.length, 2);
  assert.equal(result.requests.length, 0);
});

test("Aviator sends one settlement payload with its frontend ID and immutable bet slots", async () => {
  const result = await flight(false);
  result.context.phase = "crash";
  const packet = result.context.aviatorRoundRef.current!;
  packet.betOutcomes[0].cashedOutAt = null;
  const requests: Array<{ url: string; payload: AviatorSettlement }> = [];
  const ctx = {
    ...result.context, crashAt: result.round.crashAt,
    hapticLoss: () => {}, setHistory: () => {},
    window: { setTimeout: () => 1, clearTimeout: () => {} },
    fetch: async (url: string, init: { body: string }) => {
      requests.push({ url, payload: JSON.parse(init.body) });
      return { ok: true, json: async () => ({ newBalance: 900 }) };
    },
  };
  vm.runInNewContext(ts.transpileModule(`(${crashEffect})();`, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText, ctx);
  await ctx.settlementQueueRef.current;
  assert.equal(requests.length, 1);
  assert.equal(requests[0].url, "/api/games/skyrise/settle");
  assert.equal(requests[0].payload.roundId, packet.roundId);
  assert.equal(requests[0].payload.bets[0].amount, 100);
  assert.equal(requests[0].payload.betOutcomes[0].slot, "A");
});

test("round identity is exact despite submillisecond browser/server timestamp differences", () => {
  const round = roundAt(Date.parse("2026-11-16T18:23:00Z"));
  assert.equal(aviatorBetRound(aviatorRoundKey(round), round.flightAt - 1000).crashAt, round.crashAt);
  assert.equal(aviatorBetRound(round.startsAt + 0.000244140625, round.flightAt - 1000).crashAt, round.crashAt);
  assert.equal(aviatorBetRound(round.startsAt - 0.000244140625, round.flightAt - 1000).crashAt, round.crashAt);
  assert.throws(() => aviatorBetRound(aviatorRoundKey(roundAfter(round.startsAt)), round.flightAt - 1000));
});

test("autoplay requeues after both wins and losses over consecutive clock rounds", async () => {
  const postCode = ts.transpileModule(`${autoBetFunction}\n(${postEffect})();`, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  let queued: Bet | undefined;
  let timestamp = Date.parse("2026-11-16T18:23:00Z");
  for (const outcome of ["lost", "cashed", "lost"]) {
    const result = await flight(false, false, queued, timestamp);
    assert.equal(result.a.status, "inflight");
    result.context.betARef.current.status = outcome;
    result.context.phase = "post";
    result.advance(result.round.endsAt + 10);
    const postContext = {
      ...result.context, POST_MS, phaseAt, roundAt,
      balanceRef: { current: 1000 },
      setLiveBets: () => {}, randomBets: () => [],
      window: { setTimeout: (fn: () => void) => { fn(); return 1; }, clearTimeout: () => {} },
    };
    vm.runInNewContext(postCode, postContext);
    queued = result.context.betARef.current;
    assert.equal(queued.status, "queued");
    assert.equal(queued.autoBet, true);
    assert.equal(result.phases.at(-1), "betting");
    timestamp = result.round.endsAt + 10;
  }
});

test("actual flight and crash effects retain winning and losing button states", async () => {
  let round = roundAt(Date.parse("2026-11-16T18:23:00Z"));
  while (round.crashAt <= 2) round = roundAfter(round.startsAt);
  for (const autoCashout of [true, false]) {
    const result = await flight(false, false, { status: "queued", autoBet: true, amount: 100, autoCashout, autoCashoutTarget: 2 }, round.startsAt);
    const frames: Array<() => void> = [];
    result.context.phase = "flight";
    const ctx = {
      ...result.context,
      ROUND_SPEED: 1, FLIGHT_GROWTH: 0.15,
      crashAtRef: { current: round.crashAt },
      requestAnimationFrame: (fn: () => void) => { frames.push(fn); return 1; },
      setLiveBets: () => {}, winSfxRef: { current: null }, crashSfxRef: { current: null },
      hapticCashout: () => {}, fireCashoutConfetti: () => {}, triggerCashoutFlash: () => {},
      hapticLoss: () => {}, setHistory: () => {},
      crashAt: round.crashAt,
      window: { setTimeout: () => 1, clearTimeout: () => {} },
    };
    vm.runInNewContext(ts.transpileModule(`(${flightEffect})();`, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText, ctx);
    result.advance(round.crashesAt + 1);
    frames.shift()!();
    assert.equal(result.phases.at(-1), "crash");
    ctx.phase = "crash";
    // Settlement is independently covered by the server action test; inspect
    // the local status transitions without contacting a real wallet.
    ctx.skyRiseRoundIdRef.current = null;
    ctx.aviatorRoundRef.current = null;
    vm.runInNewContext(ts.transpileModule(`(${crashEffect})();`, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText, ctx);
    assert.equal(ctx.betARef.current.status, autoCashout ? "cashed" : "lost");
    assert.equal(ctx.betARef.current.autoBet, true);
  }
});

test("cold route compilation cannot shift Aviator ahead of the server's betting window", async () => {
  const round = roundAt(Date.parse("2026-11-16T18:39:12Z"));
  let clientTime = round.startsAt - 30000;
  let request = 0;
  const offset = await syncAviatorClock(async () => {
    // Compile the route for 20s on first access; later requests are warm.
    const processing = request++ === 0 ? 20000 : request === 2 ? 2000 : 0;
    clientTime += 10 + processing;
    const now = clientTime;
    clientTime += 10;
    return { now };
  }, () => clientTime);
  assert.equal(offset, -10);
  // The old single-sample estimator added half the compile time (10 seconds).
  assert.throws(() => aviatorBetRound(aviatorRoundKey(round), round.flightAt + 10000));
  assert.equal(aviatorBetRound(aviatorRoundKey(round), round.flightAt - 1000 + offset).index, round.index);
});

test("slow session verification is excluded from the server clock offset", async () => {
  let clientTime = 100000;
  const offset = await syncAviatorClock(async () => {
    clientTime += 10;
    const receivedAt = clientTime;
    clientTime += 20000;
    const now = clientTime;
    clientTime += 10;
    return { receivedAt, now };
  }, () => clientTime);
  assert.equal(offset, -10, "the client stays one response trip behind, excluding 20 seconds of server work");
});

test("asymmetric request latency cannot put the flight ahead of the server", async () => {
  let clientTime = 100000;
  const trueClockDifference = 7000;
  const offset = await syncAviatorClock(async () => {
    clientTime += 12000; // request queues for 12 seconds
    const receivedAt = clientTime + trueClockDifference;
    clientTime += 3000; // server work
    const now = clientTime + trueClockDifference;
    clientTime += 10; // fast response
    return { receivedAt, now };
  }, () => clientTime);
  assert.equal(offset, trueClockDifference - 10);
  assert.ok(offset <= trueClockDifference, "a midpoint estimate would have advanced the plane by almost six seconds");
});
