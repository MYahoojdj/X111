import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import vm from "node:vm";
import ts from "typescript";
import { dtReturn, dtTotal, emptyDtBets, type DtBets, type DtOutcome } from "../lib/games/dragon-tiger.ts";
import {
  DT_RESULT_DELAY_MS, dtLatestResultNumber, dtRoundNumberAt, dtRoundOutcome, dtRoundTimes,
  dtSettlementAmounts, validateDtSettlement,
} from "../lib/games/dragon-tiger-sequence.ts";

const ROUND = 2_500_000;
const times = dtRoundTimes(ROUND);

test("clock phases and the results desk agree at exact round boundaries", () => {
  assert.equal(dtRoundNumberAt(times.startsAt - 1), ROUND - 1);
  assert.equal(dtRoundNumberAt(times.startsAt), ROUND);
  assert.equal(dtLatestResultNumber(times.resultAt - 1), ROUND - 1);
  assert.equal(dtLatestResultNumber(times.resultAt), ROUND);
  assert.equal(dtRoundNumberAt(times.endsAt - 1), ROUND);
  assert.equal(dtRoundNumberAt(times.endsAt), ROUND + 1);
  assert.equal(dtLatestResultNumber(times.endsAt), ROUND);
});

test("clock deals always match the winner and use two different cards", () => {
  const winners = new Set();
  for (let number = ROUND; number < ROUND + 200; number++) {
    const { dragonCard, tigerCard, winner } = dtRoundOutcome(number);
    winners.add(winner);
    assert.notDeepEqual(dragonCard, tigerCard);
    const rankDifference = dragonCard.rank - tigerCard.rank;
    assert.equal(winner, rankDifference > 0 ? "dragon" : rankDifference < 0 ? "tiger" : "tie");
  }
  assert.equal(winners.size, 3);
});

test("settlement rejects early, stale, empty, and invalid bets", () => {
  const payload = { roundNumber: ROUND, bets: { dragon: 10 } };
  assert.throws(() => validateDtSettlement(payload, times.endsAt - 1), /still in progress/);
  assert.throws(() => validateDtSettlement(payload, times.endsAt + 86_400_001), /expired/);
  assert.throws(() => validateDtSettlement({ roundNumber: ROUND, bets: {} }, times.endsAt), /Invalid bets/);
  assert.throws(() => validateDtSettlement({ ...payload, roundNumber: "2500000" }, times.endsAt), /Invalid round number/);
});

test("settlement calculates the portfolio payout from the clock and ignores outcome claims", () => {
  const payload = {
    roundNumber: ROUND, bets: { dragon: 100, tiger: 50, tie: 10 }, payout: 1_000_000,
  };
  const result = validateDtSettlement(payload, times.endsAt);
  assert.deepEqual(result.outcome, dtRoundOutcome(ROUND));
  const payout = { dragon: 200, tiger: 100, tie: 90 }[result.outcome.winner];
  assert.deepEqual(dtSettlementAmounts(result.bets, result.outcome), {
    totalStaked: 160, payout, profit: payout - 160, won: payout > 160,
  });
});

test("the table reveals immediately and keeps betting while settlements finish in order", async () => {
  const source = ts.createSourceFile("game.tsx", fs.readFileSync(new URL(
    "../components/games/dragon-tiger/dragon-tiger-game.tsx", import.meta.url,
  ), "utf8"), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let loop = "";
  let settle = "";
  let place = "";
  let showResult = "";
  let viewPayout = "";
  function visit(node: ts.Node) {
    if (ts.isVariableDeclaration(node) && node.initializer) {
      const name = node.name.getText(source);
      const initializer = node.initializer.getText(source);
      if (name === "settleRound" && ts.isCallExpression(node.initializer)) settle = node.initializer.arguments[0].getText(source);
      if (name === "placeStakes" && ts.isCallExpression(node.initializer)) place = node.initializer.arguments[0].getText(source);
      if (name === "showResult") showResult = initializer;
      if (name === "payout" && initializer.startsWith("showResult")) viewPayout = initializer;
    }
    if (ts.isCallExpression(node) && node.expression.getText(source) === "useEffect" &&
        node.arguments[0]?.getText(source).includes("function startRound")) {
      loop = node.arguments[0].getText(source);
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
  assert.ok(loop && settle && place && showResult && viewPayout, "exercise the actual table callbacks and result display");
  const script = ts.transpileModule(`
    const settleRound = ${settle};
    (${loop})();
    ({
      place: ${place},
      visiblePayout: (phase, revealStep, winner, bets) => {
        const showResult = ${showResult};
        return ${viewPayout};
      }
    });
  `, {
    compilerOptions: { target: ts.ScriptTarget.ES2022 },
  }).outputText;

  let now = dtRoundTimes(ROUND - 1).startsAt;
  let tick: () => void = () => assert.fail("round loop did not start");
  let shownOutcome: DtOutcome | null = null;
  let phase = "";
  let revealStep = "";
  let pending = false;
  let wins = 0;
  const betsRef = { current: emptyDtBets() };
  const balanceRef = { current: 1000 };
  const queueRef = { current: Promise.resolve() };
  const requests: Array<{ url: string; method: string; body: { roundNumber: number; bets: DtBets } }> = [];
  const responses = Array.from({ length: 2 }, () => Promise.withResolvers<{ status: number; json: () => Promise<{ newBalance: number }> }>());
  const ignore = () => {};
  const audio = { current: null };
  const table = vm.runInNewContext(script, {
    clockReady: true, serverNow: () => now, DT_RESULT_DELAY_MS,
    dtLatestResultNumber, dtRoundNumberAt, dtRoundOutcome, dtRoundTimes, dtReturn, dtTotal, emptyDtBets,
    betsRef, balanceRef, activeRoundRef: { current: null },
    queuedStakeRef: { current: 0 }, settlementQueueRef: queueRef,
    DT_MAX_TOTAL: 20_000, DT_ZONES: ["dragon", "tie", "tiger"],
    botEventsRef: { current: [] }, botCursorRef: { current: 0 },
    makeRoster: () => [], makeBotEvents: () => [], sumEventsByBot: () => new Map(),
    setBots: ignore, setBets: ignore, setBotTotals: ignore, setSprites: ignore, setRoundSeed: ignore,
    setRevealStep: (step: string) => { revealStep = step; },
    setPhase: (next: string) => { phase = next; },
    setLocked: ignore, setCountdown: ignore,
    setOutcome: (outcome: DtOutcome | null) => { shownOutcome = outcome; },
    setHistory: ignore, addSprites: ignore, play: ignore, tickSfxRef: audio, dragonRoarRef: audio, tigerRoarRef: audio,
    playChip: ignore, hapticTap: ignore, hapticLoss: ignore, hapticWin: () => { wins++; }, fireGameResultFx: ignore,
    winSfxRef: audio, lossSfxRef: audio, setLastBets: ignore,
    setSettlementPending: (value: boolean) => { pending = value; },
    setWalletBalance: (value: number) => { balanceRef.current = value; },
    AbortSignal,
    window: { setInterval: (callback: () => void) => { tick = callback; } },
    document: { addEventListener: ignore },
    fetch: async (url: string, init: RequestInit) => {
      const response = responses[requests.length];
      requests.push({ url, method: init.method!, body: JSON.parse(String(init.body)) });
      return response.promise;
    },
  });

  now = times.startsAt;
  tick();
  await queueRef.current;
  assert.equal(requests.length, 0, "spectator round does not submit a settlement");

  const firstDeal = dtRoundOutcome(ROUND);
  const placed = { ...emptyDtBets(), [firstDeal.winner]: 100 };
  table.place(placed);
  assert.equal(balanceRef.current, 900);
  for (const time of [times.locksAt, times.revealAt, times.resultAt, times.endsAt - 1]) {
    now = time;
    tick();
    assert.equal(requests.length, 0);
  }
  assert.deepEqual(shownOutcome, firstDeal);
  assert.equal(table.visiblePayout(phase, revealStep, firstDeal.winner, betsRef.current), dtReturn(placed, firstDeal.winner));
  assert.equal(wins, 1, "win feedback happens before any settlement request");
  now = times.endsAt;
  tick();
  const firstSettled = queueRef.current;
  tick();
  await Promise.resolve();
  assert.equal(pending, true);
  assert.equal(requests.length, 1);

  const nextStakes = { ...emptyDtBets(), dragon: 50 };
  table.place(nextStakes);
  assert.equal(balanceRef.current, 850, "the next round accepts a stake while settlement is pending");
  now = dtRoundTimes(ROUND + 1).endsAt;
  tick();
  table.place({ ...emptyDtBets(), tiger: 20 });
  assert.equal(requests.length, 1, "the next settlement waits its turn");

  responses[0].resolve({ status: 200, json: async () => ({ newBalance: 1100 }) });
  await firstSettled;
  assert.equal(pending, true);
  assert.equal(balanceRef.current, 1030, "queued and current bets stay reserved after settlement");

  responses[1].resolve({ status: 200, json: async () => ({ newBalance: 1050 }) });
  await queueRef.current;
  assert.equal(pending, false);
  assert.equal(balanceRef.current, 1030, "the current bet stays reserved after the queue drains");
  assert.deepEqual(requests, [
    { url: "/api/games/dragon-tiger/settle", method: "POST", body: { roundNumber: ROUND, bets: placed } },
    { url: "/api/games/dragon-tiger/settle", method: "POST", body: { roundNumber: ROUND + 1, bets: nextStakes } },
  ]);
});
