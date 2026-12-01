import { createHmac } from "node:crypto";
import { deal, play, shuffledDeck, type BlackjackAction, type BlackjackHand } from "./blackjack.ts";

export type BlackjackMove = { requestId: string; action: BlackjackAction };
export type BlackjackRecord = {
  initialStake: number;
  moves: BlackjackMove[];
};

export function blackjackDeck(serverSeed: string, roundId: string) {
  let counter = 0;
  return shuffledDeck((upperBound) => {
    const ceiling = 2 ** 32 - (2 ** 32 % upperBound);
    let value: number;
    do {
      value = createHmac("sha256", serverSeed)
        .update("blackjack:v1:" + roundId + ":" + counter++)
        .digest()
        .readUInt32BE(0);
    } while (value >= ceiling);
    return value % upperBound;
  });
}

export function replayBlackjack(serverSeed: string, roundId: string, record: BlackjackRecord) {
  // The wallet authorizes and tracks money separately. This balance permits at most one double.
  let game = deal({ balance: record.initialStake * 2, round: null }, record.initialStake, blackjackDeck(serverSeed, roundId));
  for (const { action } of record.moves) game = play(game, action);
  return game;
}

export function publicBlackjackHand(roundId: string, version: number, game: ReturnType<typeof replayBlackjack>): BlackjackHand {
  const round = game.round;
  if (!round) throw new Error("Invalid stored Blackjack hand");
  const { phase, player, dealer, stake, message, payout } = round;
  return {
    id: roundId,
    version,
    phase,
    player,
    dealer: phase === "playing" ? dealer.slice(0, 1) : dealer,
    stake: stake / 100,
    payout: payout / 100,
    message,
  };
}
