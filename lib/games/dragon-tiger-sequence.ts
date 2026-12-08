import {
  DT_BETTING_SECONDS, DT_FREE_SECONDS, DT_BETS_LOCK_SECONDS,
  DT_NATURAL, DT_ZONES, dtReturn, dtStats, dtTotal, mulberry32, normalizeDtBets,
  sampleNaturalDtOutcome, type DtBets, type DtOutcome,
} from "./dragon-tiger.ts";

const EPOCH_MS = Date.UTC(2025, 0, 1);
const ROUND_MS = (DT_BETTING_SECONDS + DT_FREE_SECONDS) * 1000;
export const DT_RESULT_DELAY_MS = 2800;

export function dtRoundNumberAt(now: number) {
  return Math.floor((now - EPOCH_MS) / ROUND_MS);
}

export function dtRoundTimes(roundNumber: number) {
  const startsAt = EPOCH_MS + roundNumber * ROUND_MS;
  const revealAt = startsAt + DT_BETTING_SECONDS * 1000;
  return {
    startsAt,
    locksAt: revealAt - DT_BETS_LOCK_SECONDS * 1000,
    revealAt,
    resultAt: revealAt + DT_RESULT_DELAY_MS,
    endsAt: startsAt + ROUND_MS,
  };
}

export function dtLatestResultNumber(now: number) {
  const roundNumber = dtRoundNumberAt(now);
  return now >= dtRoundTimes(roundNumber).resultAt ? roundNumber : roundNumber - 1;
}

// The browser, results desk, and settlement action must all deal the same cards.
export function dtRoundOutcome(roundNumber: number) {
  return sampleNaturalDtOutcome(mulberry32(roundNumber ^ 0x9e3779b9));
}

export class DtSettlementError extends Error {}

export function validateDtSettlement(input: unknown, now: number) {
  if (typeof input !== "object" || input === null) throw new DtSettlementError("Invalid settlement");
  const { roundNumber, bets: rawBets } = input as Record<string, unknown>;
  if (typeof roundNumber !== "number" || !Number.isSafeInteger(roundNumber) || roundNumber < 0) {
    throw new DtSettlementError("Invalid round number");
  }
  const { endsAt } = dtRoundTimes(roundNumber);
  if (now < endsAt) throw new DtSettlementError("Round is still in progress");
  if (now - endsAt > 86_400_000) throw new DtSettlementError("Round has expired");
  const bets = normalizeDtBets(rawBets);
  if (!bets) throw new DtSettlementError("Invalid bets. Each zone has a minimum of PKR 10 and the round maximum is PKR 20,000.");

  return { roundNumber, bets, outcome: dtRoundOutcome(roundNumber) };
}

export function dtSettlementAmounts(bets: DtBets, outcome: DtOutcome) {
  const totalStaked = dtTotal(bets);
  const payout = dtReturn(bets, outcome.winner);
  const profit = payout - totalStaked;
  return { totalStaked, payout, profit, won: profit > 0 };
}

export function dtClockOdds(bets: DtBets) {
  const expectedRtp = DT_ZONES.reduce((sum, zone) => sum + DT_NATURAL[zone] * dtReturn(bets, zone), 0) / dtTotal(bets);
  const winProbability = dtStats(bets).winSet.reduce((sum, zone) => sum + DT_NATURAL[zone], 0) * 100;
  return { expectedRtp, winProbability };
}
