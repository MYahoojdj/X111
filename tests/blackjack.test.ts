import assert from "node:assert/strict";
import test from "node:test";
import { deal, handScore, play, type Card, type Game } from "../lib/games/blackjack.ts";
import { blackjackDeck, publicBlackjackHand, replayBlackjack } from "../lib/games/blackjack-deck.ts";

const initial: Game = { balance: 100_000, round: null };
const suits = ["♠", "♥", "♦", "♣"] as const;
const card = (rank: string, index = 0): Card => ({
  rank, suit: suits[index % suits.length], value: rank === "A" ? 11 : /^[JQK]$/.test(rank) ? 10 : Number(rank),
});
const deck = (...ranks: string[]) => ranks.map(card);

test("blackjack settles naturals at 3:2 and simultaneous naturals push", () => {
  const natural = deal(initial, 2_500, deck("A", "9", "K", "7"));
  assert.equal(natural.balance, 103_750);
  assert.equal(natural.round?.payout, 6_250);
  assert.equal(deal(initial, 2_500, deck("9", "A", "7", "K")).balance, 97_500);
  assert.equal(deal(initial, 2_500, deck("A", "A", "K", "K")).balance, 100_000);
});

test("aces adjust, stand ties return the stake and soft 17 stands", () => {
  assert.equal(handScore(deck("A", "A", "9")), 21);
  const hand = deal(initial, 1_000, deck("9", "A", "8", "6", "10"));
  const settled = play(hand, "stand");
  assert.equal(settled.round?.dealer.length, 2);
  assert.equal(settled.balance, initial.balance);
});

test("double requires available funds, draws once and settles once", () => {
  const hand = deal(initial, 10_000, deck("10", "10", "6", "6", "5", "10"));
  assert.equal(hand.balance, 90_000);
  const result = play(hand, "double");
  assert.equal(result.round?.player.length, 3);
  assert.equal(result.round?.stake, 20_000);
  assert.equal(result.round?.payout, 40_000);
  assert.equal(result.balance, 120_000);
  assert.equal(play(result, "double"), result);
  const smallWallet = deal({ balance: 10_000, round: null }, 10_000, deck("10", "10", "6", "6", "5"));
  assert.equal(play(smallWallet, "double"), smallWallet);
});

test("server shuffle is reproducible, contains 52 distinct cards and binds to the round", () => {
  const seed = "c".repeat(64);
  const roundId = "a";
  const first = blackjackDeck(seed, roundId);
  assert.equal(new Set(first.map(({ rank, suit }) => rank + suit)).size, 52);
  assert.deepEqual(first, blackjackDeck(seed, roundId));
  assert.notDeepEqual(first, blackjackDeck(seed, "another round"));
});

test("an active hand hides the dealer hole card and no snapshot exposes the deck", () => {
  const hand = deal(initial, 10_000, deck("10", "10", "6", "6", "5", "10"));
  const visible = publicBlackjackHand("round", 0, hand);
  assert.equal(visible.dealer.length, 1);
  assert.ok(!("deck" in visible));
  assert.equal(visible.stake, 100);
  const settled = publicBlackjackHand("round", 1, play(hand, "stand"));
  assert.equal(settled.dealer.length, 3);
  assert.ok(!("deck" in settled));

  const record = { initialStake: 1_000, moves: [] };
  assert.deepEqual(replayBlackjack("seed", "round", record), replayBlackjack("seed", "round", record));
});
