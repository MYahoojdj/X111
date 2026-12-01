// Adapted from Paidguy/casino, pages/Blackjack.tsx at 0e2c5317d0004488ec234f20c58c1fcceba3b7a0.
// Copyright (c) 2025 Maharaja Exchange Contributors. MIT, see components/games/blackjack/license.ts.

const suits = ["♠", "♥", "♦", "♣"] as const;
const ranks = [
  { rank: "A", value: 11 },
  { rank: "2", value: 2 },
  { rank: "3", value: 3 },
  { rank: "4", value: 4 },
  { rank: "5", value: 5 },
  { rank: "6", value: 6 },
  { rank: "7", value: 7 },
  { rank: "8", value: 8 },
  { rank: "9", value: 9 },
  { rank: "10", value: 10 },
  { rank: "J", value: 10 },
  { rank: "Q", value: 10 },
  { rank: "K", value: 10 },
];

export type Card = { rank: string; value: number; suit: (typeof suits)[number] };
type Round = {
  phase: "playing" | "complete";
  player: Card[];
  dealer: Card[];
  deck: Card[];
  stake: number;
  message: string;
  payout: number;
};
export type Game = { balance: number; round: Round | null };
export type BlackjackAction = "hit" | "stand" | "double";
export type BlackjackHand = Omit<Round, "deck"> & { id: string; version: number };
export type BlackjackSnapshot = {
  balance: string;
  locked: boolean;
  round: BlackjackHand | null;
};

export function handScore(hand: Card[]) {
  let total = hand.reduce((sum, card) => sum + card.value, 0);
  let aces = hand.filter((card) => card.rank === "A").length;
  while (total > 21 && aces > 0) {
    total -= 10;
    aces -= 1;
  }
  return total;
}

export function shuffledDeck(randomBelow: (upperBound: number) => number) {
  const deck = suits.flatMap((suit) => ranks.map((rank) => ({ ...rank, suit })));
  for (let index = deck.length - 1; index > 0; index -= 1) {
    const swap = randomBelow(index + 1);
    [deck[index], deck[swap]] = [deck[swap], deck[index]];
  }
  return deck;
}

function settle(game: Game, round: Round, multiple: number, message: string): Game {
  const payout = round.stake * multiple;
  return {
    balance: game.balance + payout,
    round: { ...round, phase: "complete", payout, message },
  };
}

export function deal(game: Game, stake: number, deck: Card[]): Game {
  if (game.round?.phase === "playing" || !Number.isSafeInteger(stake) || stake <= 0 || stake > game.balance || deck.length < 4) return game;

  const round: Round = {
    phase: "playing",
    player: [deck[0], deck[2]],
    dealer: [deck[1], deck[3]],
    deck: deck.slice(4),
    stake,
    message: "Hit for another card or stand to keep your hand.",
    payout: 0,
  };
  const next = { balance: game.balance - stake, round };
  const playerBlackjack = handScore(round.player) === 21;
  const dealerBlackjack = handScore(round.dealer) === 21;
  if (playerBlackjack && dealerBlackjack) return settle(next, round, 1, "Both have blackjack. Stake returned.");
  if (playerBlackjack) return settle(next, round, 2.5, "Blackjack! Pays 3 to 2.");
  if (dealerBlackjack) return settle(next, round, 0, "Dealer has blackjack.");
  return next;
}

function settleAgainstDealer(game: Game, round: Round) {
  const dealer = [...round.dealer];
  let drawn = 0;
  while (handScore(dealer) < 17 && drawn < round.deck.length) {
    dealer.push(round.deck[drawn]);
    drawn += 1;
  }
  const nextRound = { ...round, dealer, deck: round.deck.slice(drawn) };
  const playerTotal = handScore(round.player);
  const dealerTotal = handScore(dealer);
  if (dealerTotal > 21) return settle(game, nextRound, 2, "Dealer busts. You win.");
  if (playerTotal > dealerTotal) return settle(game, nextRound, 2, "You win.");
  if (playerTotal === dealerTotal) return settle(game, nextRound, 1, "Push. Stake returned.");
  return settle(game, nextRound, 0, "Dealer wins.");
}

export function play(game: Game, action: BlackjackAction): Game {
  const round = game.round;
  if (!round || round.phase !== "playing") return game;
  if (action === "stand") return settleAgainstDealer(game, round);
  if (!round.deck.length) return game;

  const doubling = action === "double";
  if (doubling && (round.player.length !== 2 || game.balance < round.stake)) return game;

  const next = doubling ? { ...game, balance: game.balance - round.stake } : game;
  const nextRound = {
    ...round,
    player: [...round.player, round.deck[0]],
    deck: round.deck.slice(1),
    stake: doubling ? round.stake * 2 : round.stake,
  };
  const score = handScore(nextRound.player);
  if (score > 21) return settle(next, nextRound, 0, "You bust.");
  if (doubling || score === 21) return settleAgainstDealer(next, nextRound);
  return { ...next, round: nextRound };
}
