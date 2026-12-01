import assert from "node:assert/strict";
import test from "node:test";
import { createFlightDeck, flightDeckDisplay, flightDeckReducer, type FlightDeckAction } from "../components/games/flight-deck/flight-deck-state.ts";
import { flightDeckRoundAt } from "../lib/games/flight-deck-clock.ts";
import { flightDuration } from "../lib/games/flight-deck.ts";
import { catalogueFallbackGames, gameLobbyHref, parseGameParam, SLUG_TO_GAME_TYPE } from "../lib/games-catalogue.ts";
import { DEMO_PILOTS, demoBets, demoMessages } from "../components/games/flight-deck/flight-deck-demo.ts";

test("Flight Deck has its own launch entry and keeps both existing flight links", () => {
  const game = catalogueFallbackGames().find(({ slug }) => slug === "flight-deck");
  assert.equal(game?.status, "live");
  assert.equal(game?.gameType, "flight-deck");
  assert.equal(game?.payoutLabel, "Cash out in flight");
  assert.equal(gameLobbyHref("flight-deck"), "/?game=aviator");
  assert.equal(parseGameParam("aviator"), "flight-deck");
  assert.equal(parseGameParam("flight-deck"), "flight-deck");
  assert.equal(parseGameParam("skyrise"), "skyrise");
  assert.equal(parseGameParam("x111-fly"), "nexflight");
  assert.equal(gameLobbyHref("skyrise"), "/?game=skyrise");
  assert.equal(SLUG_TO_GAME_TYPE.nexflight, "skyrise");
});

const start = Date.UTC(2026, 10, 26);
function enterBetting() {
  let round = flightDeckRoundAt(start);
  while (round.crashAt < 2.5) round = flightDeckRoundAt(round.nextAt);
  return createFlightDeck(round.startsAt, 580);
}

function control(play: ReturnType<typeof createFlightDeck>, action: FlightDeckAction, now: number) {
  return flightDeckReducer(play, { type: "control", action, round: play.round.number, now });
}

test("spectating across multiple rounds never queues a settlement", () => {
  let play = enterBetting();
  for (let i = 0; i < 5; i++) {
    play = flightDeckReducer(play, { type: "tick", now: play.round.crashesAt });
    assert.equal(flightDeckDisplay(play, []).phase, "ended");
    assert.deepEqual(play.settlements, []);
    play = flightDeckReducer(play, { type: "tick", now: play.round.nextAt });
  }
});

test("two local wagers create a single settlement at crash and wait for the receipt", () => {
  let play = enterBetting();
  const { round } = play;
  play = control(play, { type: "settings", slot: 1, settings: { target: 2 } }, play.now);
  play = control(play, { type: "bet", slot: 0 }, play.now);
  play = control(play, { type: "bet", slot: 1 }, play.now);
  assert.equal(flightDeckDisplay(play, []).availableBalance, 505);
  assert.equal(play.balance, 580);
  assert.deepEqual(play.settlements, []);

  play = control(play, { type: "collect", slot: 0 }, round.flightAt + 2_000);
  assert.deepEqual(play.cashout, { id: 1, at: round.flightAt + 2_000, amountMinor: 3500 });
  assert.equal(flightDeckDisplay(play, []).panels[0].bet, null);
  play = control(play, { type: "collect", slot: 0 }, round.flightAt + 2_010);
  assert.equal(play.cashout?.id, 1);
  assert.deepEqual(play.settlements, []);
  play = flightDeckReducer(play, { type: "tick", now: round.crashesAt - 1 });
  assert.deepEqual(play.settlements, []);

  play = flightDeckReducer(play, { type: "tick", now: round.crashesAt });
  assert.equal(play.settlements.length, 1);
  const [packet] = play.settlements;
  assert.equal(packet.round, round.number);
  assert.deepEqual(packet.bets.map(({ slot, stake, target }) => ({ slot, stake, target })), [
    { slot: 0, stake: 25, target: null }, { slot: 1, stake: 50, target: 2 },
  ]);
  play = flightDeckReducer(play, { type: "tick", now: round.crashesAt + 1 });
  assert.deepEqual(play.settlements, [packet]);
  assert.equal(play.balance, 580);
  assert.deepEqual(play.bets, []);

  const receipt = {
    balance: 640.0,
    bets: [{ id: "bet-b", round: round.number, slot: 1 as const, stake: 50, target: 2, multiplier: 2, payout: 100 }],
  };
  const lastCashout = play.cashout;
  play = flightDeckReducer(play, { type: "receipt", round: round.number, receipt });
  assert.equal(play.cashout, lastCashout);
  const settled = flightDeckDisplay(play, []);
  assert.equal(settled.availableBalance, 640);
  assert.equal(settled.bets.find((bet) => bet.round === round.number && bet.slot === 1)?.payout, 100);
  assert.deepEqual(play.settlements, []);
});

test("simultaneous automatic cash-outs share one flash before settlement", () => {
  let play = enterBetting();
  for (const slot of [0, 1] as const) {
    play = control(play, { type: "settings", slot, settings: { target: 2 } }, play.now);
    play = control(play, { type: "bet", slot }, play.now);
  }
  const at = Math.ceil(play.round.flightAt + flightDuration(2));
  play = flightDeckReducer(play, { type: "tick", now: at - 1 });
  assert.equal(play.cashout, null);
  play = flightDeckReducer(play, { type: "tick", now: at });
  assert.equal(play.cashout?.at, at);
  assert.equal(play.cashout?.amountMinor, 15000);
  assert.deepEqual(play.settlements, []);
  assert.equal(play.balance, 580);
});

test("a wager cancelled during boarding produces no settlement", () => {
  let play = enterBetting();
  play = control(play, { type: "bet", slot: 0 }, play.now);
  play = control(play, { type: "cancel", slot: 0 }, play.now + 10);
  play = flightDeckReducer(play, { type: "tick", now: play.round.crashesAt });
  assert.deepEqual(play.settlements, []);
  assert.equal(flightDeckDisplay(play, []).availableBalance, 580);
});

test("queued bets and autoplay roll into the next boarding window without settling early", () => {
  let play = enterBetting();
  const original = play.round;
  play = control(play, { type: "settings", slot: 1, settings: { autoBet: true } }, play.now);
  play = control(play, { type: "bet", slot: 0 }, original.flightAt + 10);
  assert.equal(flightDeckDisplay(play, []).panels[0].nextBet?.stake, 25);

  play = flightDeckReducer(play, { type: "tick", now: original.nextAt });
  assert.equal(flightDeckDisplay(play, []).panels[0].bet?.stake, 25);
  assert.equal(flightDeckDisplay(play, []).panels[1].bet?.stake, 50);
  assert.deepEqual(play.settlements, []);
  play = flightDeckReducer(play, { type: "tick", now: play.round.crashesAt });
  assert.equal(play.settlements.length, 1);
});

test("simulated pilots show a stable roster and cash out only before the end", () => {
  const round = 2;
  const boarding = demoBets({ round, phase: "boarding", multiplier: 1 });
  assert.equal(boarding.length, DEMO_PILOTS);
  assert.ok(boarding.every(({ cashout, payout }) => cashout === null && payout === 0));
  const flying = demoBets({ round, phase: "flying", multiplier: 25 });
  assert.deepEqual(boarding.map(({ pilot, stake }) => ({ pilot, stake })), flying.map(({ pilot, stake }) => ({ pilot, stake })));
  const [{ pilot, cashout }] = flying;
  assert.ok(cashout);
  const ended = { round, phase: "ended", multiplier: cashout, rounds: [{ round, multiplier: cashout }] } as const;
  const roomState = { ...ended, rounds: [...ended.rounds] };
  const settled = demoBets(roomState);
  assert.equal(settled.find((bet) => bet.pilot === pilot)?.cashout, null);
  const timeline = demoMessages(roomState, settled);
  assert.equal(timeline.filter(({ id }) => id === `${round}-final`).length, 1);
  assert.equal(new Set(timeline.map(({ id }) => id)).size, timeline.length);
});
