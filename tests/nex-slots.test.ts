import assert from "node:assert/strict";
import test from "node:test";
import { spinSlotsWithProbability } from "../lib/game-engine.ts";
import {
  NEX_SLOTS_MAX_FREE_SPINS,
  NEX_SLOTS_MAX_WIN_MULTIPLIER,
  evaluateGrid,
  freeSpinsForScatters,
  playRound,
  resolveSlotsRound,
  type SlotSymbol,
  type SlotsGrid,
} from "../lib/games/nex-slots.ts";

function gridFromRows(rows: readonly [
  readonly [SlotSymbol, SlotSymbol, SlotSymbol, SlotSymbol, SlotSymbol],
  readonly [SlotSymbol, SlotSymbol, SlotSymbol, SlotSymbol, SlotSymbol],
  readonly [SlotSymbol, SlotSymbol, SlotSymbol, SlotSymbol, SlotSymbol],
]): SlotsGrid {
  return [0, 1, 2, 3, 4].map((reel) => [
    rows[0][reel], rows[1][reel], rows[2][reel],
  ]) as SlotsGrid;
}

const neutralRows = [
  ["J", "Q", "K", "A", "GEM"],
  ["Q", "K", "A", "GEM", "BELL"],
  ["K", "A", "GEM", "BELL", "SEVEN"],
] as const;

test("paylines apply wild substitution and match only from the leftmost reel", () => {
  const wildGrid = gridFromRows([
    ["GEM", "WILD", "WILD", "GEM", "GEM"],
    neutralRows[1], neutralRows[2],
  ]);
  const wildWin = evaluateGrid(wildGrid).lineWins.find((win) => win.line === 0);
  assert.deepEqual(wildWin && { symbol: wildWin.symbol, count: wildWin.count }, {
    symbol: "GEM", count: 5,
  });

  const interrupted = gridFromRows([
    ["J", "WILD", "J", "Q", "J"],
    neutralRows[1], neutralRows[2],
  ]);
  const leftmostWin = evaluateGrid(interrupted).lineWins.find((win) => win.line === 0);
  assert.equal(leftmostWin?.count, 3);
  assert.equal(leftmostWin?.symbol, "J");
});

test("a leading wild pays only the highest eligible win on a line", () => {
  const grid = gridFromRows([
    ["WILD", "WILD", "WILD", "SEVEN", "SEVEN"],
    neutralRows[1], neutralRows[2],
  ]);
  const lineZeroWins = evaluateGrid(grid).lineWins.filter((win) => win.line === 0);
  assert.equal(lineZeroWins.length, 1);
  assert.equal(lineZeroWins[0].symbol, "SEVEN");
  assert.equal(lineZeroWins[0].count, 5);
});

test("wild does not substitute for scatter", () => {
  const grid = gridFromRows([
    ["SCATTER", "WILD", "SCATTER", "SCATTER", "J"],
    neutralRows[1], neutralRows[2],
  ]);
  const result = evaluateGrid(grid);
  assert.equal(result.scatters, 3);
  assert.equal(result.lineWins.some((win) => win.line === 0), false);
});

test("scatter awards map to 8, 10, and 12 free spins", () => {
  assert.equal(freeSpinsForScatters(2), 0);
  assert.equal(freeSpinsForScatters(3), 8);
  assert.equal(freeSpinsForScatters(4), 10);
  assert.equal(freeSpinsForScatters(5), 12);
  assert.equal(freeSpinsForScatters(15), 12);
});

test("free-spin line payouts are doubled", () => {
  const trigger = gridFromRows([
    ["SCATTER", "Q", "K", "A", "GEM"],
    ["Q", "SCATTER", "A", "GEM", "BELL"],
    ["K", "A", "SCATTER", "BELL", "SEVEN"],
  ]);
  const winning = gridFromRows([
    ["BELL", "BELL", "BELL", "J", "Q"],
    neutralRows[1], neutralRows[2],
  ]);
  let spin = 0;
  const round = resolveSlotsRound(() => (spin++ === 0 ? trigger : winning));
  const naturalLine = evaluateGrid(winning).lineWins.find((win) => win.line === 0);
  const freeLine = round.freeSpins[0].lineWins.find((win) => win.line === 0);
  assert.ok(naturalLine && freeLine);
  assert.equal(freeLine.payout, naturalLine.payout * 2);
});

test("scatter retriggers cannot exceed 50 free spins", () => {
  const allScatter = gridFromRows([
    ["SCATTER", "SCATTER", "SCATTER", "SCATTER", "SCATTER"],
    ["SCATTER", "SCATTER", "SCATTER", "SCATTER", "SCATTER"],
    ["SCATTER", "SCATTER", "SCATTER", "SCATTER", "SCATTER"],
  ]);
  const round = resolveSlotsRound(() => allScatter);
  assert.equal(round.freeSpins.length, NEX_SLOTS_MAX_FREE_SPINS);
});

test("round payouts are capped at 1000x", () => {
  const trigger = gridFromRows([
    ["SEVEN", "SEVEN", "SEVEN", "SEVEN", "SEVEN"],
    ["SCATTER", "SCATTER", "SCATTER", "J", "Q"],
    ["K", "A", "GEM", "BELL", "SEVEN"],
  ]);
  const jackpot = gridFromRows([
    ["SEVEN", "SEVEN", "SEVEN", "SEVEN", "SEVEN"],
    ["SEVEN", "SEVEN", "SEVEN", "SEVEN", "SEVEN"],
    ["SEVEN", "SEVEN", "SEVEN", "SEVEN", "SEVEN"],
  ]);
  let spin = 0;
  const round = resolveSlotsRound(() => (spin++ === 0 ? trigger : jackpot));
  assert.equal(round.totalPayout, NEX_SLOTS_MAX_WIN_MULTIPLIER);
  assert.equal(round.capped, true);
});

test("probability-controlled spins are deterministic", () => {
  const first = spinSlotsWithProbability("same-server", "same-client", 42, 37);
  const second = spinSlotsWithProbability("same-server", "same-client", 42, 37);
  assert.deepEqual(second, first);
});

test("0% never pays above stake and 100% always does", () => {
  for (let nonce = 0; nonce < 1_000; nonce += 1) {
    assert.ok(spinSlotsWithProbability("loss", "client", nonce, 0).totalPayout <= 1);
    assert.ok(spinSlotsWithProbability("win", "client", nonce, 100).totalPayout > 1);
  }
});

test("300k natural rounds have 95%-97% RTP", () => {
  let state = 0x4e455831;
  const rng = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4_294_967_296;
  };
  const rounds = 300_000;
  let payout = 0;
  for (let index = 0; index < rounds; index += 1) payout += playRound(rng).totalPayout;
  const rtp = payout / rounds;
  assert.ok(rtp >= 0.95 && rtp <= 0.97, `RTP was ${rtp}`);
});
