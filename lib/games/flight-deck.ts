import { MIN_BET } from "../finance-limits.ts";

export const BOARDING_MS = 6000;
export const BETWEEN_ROUNDS_MS = 2400;
export const MIN_STAKE = MIN_BET;
export const MAX_STAKE = 500;
export const MAX_MULTIPLIER = 25;
const GROWTH_PER_MS = 0.00017;

export function flightDuration(multiplier: number) {
  return Math.log(multiplier) / GROWTH_PER_MS;
}

export function flightMultiplier(elapsed: number) {
  return Math.floor(Math.exp(Math.max(0, elapsed) * GROWTH_PER_MS) * 100) / 100;
}

export function flightDeckCashout(
  flightAt: number, crashAt: number, target: number | null, now: number, manual: boolean,
) {
  if (now < flightAt) return null;
  const crashesAt = flightAt + flightDuration(crashAt);
  if (target !== null && target < crashAt && now >= flightAt + flightDuration(target)) return target;
  if (!manual || now >= crashesAt) return null;
  const multiplier = flightMultiplier(now - flightAt);
  return multiplier > 1 && multiplier < crashAt ? multiplier : null;
}

export type BetSlot = 0 | 1;
export type FlightDeckWager = {
  slot: BetSlot;
  stake: number;
  target: number | null;
  cashedOutAt: number | null;
};

export type FlightDeckSettlement = { round: number; bets: FlightDeckWager[] };

function validMultiplier(value: unknown): value is number | null {
  return value === null || typeof value === "number" && value >= 1.01 && value <= MAX_MULTIPLIER
    && Math.abs(value * 100 - Math.round(value * 100)) < 1e-8;
}

export function parseFlightDeckSettlement(body: unknown): FlightDeckSettlement | null {
  if (!body || typeof body !== "object") return null;
  const { round, bets } = body as { round?: unknown; bets?: unknown };
  if (typeof round !== "number" || !Number.isSafeInteger(round) || round < 1) return null;
  if (!Array.isArray(bets) || bets.length < 1 || bets.length > 2) return null;
  const wagers: FlightDeckWager[] = [];
  for (const bet of bets) {
    if (!bet || typeof bet !== "object") return null;
    const { slot, stake, target, cashedOutAt } = bet;
    if ((slot !== 0 && slot !== 1) || wagers.some((wager) => wager.slot === slot)) return null;
    if (typeof stake !== "number" || !Number.isInteger(stake) || stake < MIN_STAKE || stake > MAX_STAKE) return null;
    if (!validMultiplier(target) || !validMultiplier(cashedOutAt)) return null;
    wagers.push({ slot, stake, target, cashedOutAt });
  }
  return { round, bets: wagers };
}

export type FlightDeckBet = {
  id: string;
  round: number;
  slot: BetSlot;
  stake: number;
  target: number | null;
  multiplier: number | null;
  payout: number;
};

export type FlightDeckReceipt = {
  balance: number;
  bets: FlightDeckBet[];
};
