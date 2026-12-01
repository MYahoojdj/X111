import assert from "node:assert/strict";
import test from "node:test";
import { BOARDING_MS, flightDeckCashout, flightDuration, parseFlightDeckSettlement } from "../lib/games/flight-deck.ts";
import {
  crashFromSeed, flightDeckOutcomes, flightDeckPhase, flightDeckRoundAt,
  flightDeckRoundFromNumber, flightDeckRoundHistory,
} from "../lib/games/flight-deck-clock.ts";

const day = Date.UTC(2026, 10, 26);

test("the local clock derives the same flight, crash, and history on every lookup", () => {
  const round = flightDeckRoundAt(day);
  assert.equal(round.flightAt, day + BOARDING_MS);
  assert.deepEqual(flightDeckRoundFromNumber(round.number, day), round);
  assert.equal(flightDeckPhase(round, day), "boarding");
  assert.equal(flightDeckPhase(round, round.crashesAt), "ended");
  assert.ok(flightDeckRoundHistory(round, false).every((entry) => entry.round < round.number));
  assert.deepEqual(flightDeckRoundHistory(round, true)[0], { round: round.number, multiplier: round.crashAt });
  assert.equal(flightDeckRoundAt(round.nextAt).number, round.number + 1);
});

test("the last round closes at midnight and settlement can resolve it from the next day", () => {
  const midnight = Date.UTC(2026, 10, 27);
  const last = flightDeckRoundAt(midnight - 1);
  assert.equal(last.nextAt, midnight);
  assert.deepEqual(flightDeckRoundHistory(flightDeckRoundAt(midnight), false)[0], { round: last.number, multiplier: last.crashAt });
  assert.deepEqual(flightDeckRoundFromNumber(last.number, midnight), last);
  assert.equal(flightDeckRoundFromNumber(last.number, midnight + 86_400_000), null);
});

test("cash-out math respects the crash boundary and legacy seeds still resolve", () => {
  const flightAt = 10_000;
  const targetTime = flightAt + flightDuration(2);
  const crash = flightAt + flightDuration(3);
  assert.equal(flightDeckCashout(flightAt, 3, null, flightAt - 1, true), null);
  assert.equal(flightDeckCashout(flightAt, 3, null, flightAt + flightDuration(1.7) + 1, true), 1.7);
  assert.equal(flightDeckCashout(flightAt, 3, 2, targetTime - 1, false), null);
  assert.equal(flightDeckCashout(flightAt, 3, 2, targetTime + 1, false), 2);
  assert.equal(flightDeckCashout(flightAt, 3, 2, crash + 1, false), 2);
  assert.equal(flightDeckCashout(flightAt, 3, 3, crash, false), null);
  assert.equal(flightDeckCashout(flightAt, 3, null, crash, true), null);
  assert.equal(crashFromSeed("0000000000000"), 1);
  assert.equal(crashFromSeed("fffffffffffff"), 25);
});

test("settlement accepts only a completed-round wager packet with valid slots and stakes", () => {
  const round = flightDeckRoundAt(day).number;
  const bet = { slot: 0, stake: 25, target: 2, cashedOutAt: 1.5 };
  assert.deepEqual(parseFlightDeckSettlement({ round, bets: [{ ...bet, payout: 500 }] }), { round, bets: [bet] });
  assert.equal(parseFlightDeckSettlement({ action: "watch", round }), null);
  assert.equal(parseFlightDeckSettlement({ round, bets: [] }), null);
  assert.equal(parseFlightDeckSettlement({ round, bets: [bet, bet] }), null);
  assert.equal(parseFlightDeckSettlement({ round, bets: [{ ...bet, stake: 5 }] }), null);
  assert.equal(parseFlightDeckSettlement({ round, bets: [{ ...bet, slot: 2 }] }), null);
  assert.equal(parseFlightDeckSettlement({ round, bets: [{ ...bet, cashedOutAt: 1.567 }] }), null);
});

test("the server computes the payout from the clock crash and the earlier valid cash-out", () => {
  const round = { ...flightDeckRoundAt(day), crashAt: 3 };
  const bets = [
    { slot: 0 as const, stake: 25, target: 2, cashedOutAt: 1.5 },
    { slot: 1 as const, stake: 50, target: 3, cashedOutAt: null },
  ];
  assert.deepEqual(flightDeckOutcomes(round, bets).map(({ payout }) => payout), [37.5, 0]);
  assert.equal(flightDeckOutcomes(round, [{ ...bets[0], cashedOutAt: null }])[0].payout, 50);
  assert.throws(() => flightDeckOutcomes(round, [{ ...bets[0], cashedOutAt: 3 }]), /Invalid cash-out multiplier/);
});
