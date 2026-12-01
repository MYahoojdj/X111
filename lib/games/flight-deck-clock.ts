import { BOARDING_MS, BETWEEN_ROUNDS_MS, MAX_MULTIPLIER, flightDuration, type FlightDeckWager } from "./flight-deck.ts";

const DAY_MS = 86_400_000;
const ROUND_STRIDE = DAY_MS / BOARDING_MS;

function crashFromDraw(draw: number) {
  return Math.min(MAX_MULTIPLIER, Math.max(1, Math.floor(95 / (1 - draw)) / 100));
}

function drawForRound(round: number) {
  let value = Math.imul(round ^ 0x7f4a7c15, 0x45d9f3b);
  value = Math.imul(value ^ (value >>> 16), 0x45d9f3b);
  return ((value ^ (value >>> 16)) >>> 0) / 2 ** 32;
}

type ClockRound = {
  number: number;
  flightAt: number;
  crashesAt: number;
  crashAt: number;
};

type ClockDay = { starts: number[]; rounds: ClockRound[] };
const days = new Map<number, ClockDay>();

function clockDay(day: number): ClockDay {
  const cached = days.get(day);
  if (cached) return cached;
  const end = (day + 1) * DAY_MS;
  const starts = [];
  const rounds: ClockRound[] = [];
  let start = day * DAY_MS;
  while (start + BOARDING_MS + BETWEEN_ROUNDS_MS <= end) {
    const number = day * ROUND_STRIDE + rounds.length;
    const crashAt = crashFromDraw(drawForRound(number));
    const flightAt = start + BOARDING_MS;
    const crashesAt = flightAt + flightDuration(crashAt);
    if (crashesAt + BETWEEN_ROUNDS_MS > end) break;
    starts.push(start);
    rounds.push({ number, flightAt, crashesAt, crashAt });
    start = crashesAt + BETWEEN_ROUNDS_MS;
  }
  const oldest = days.keys().next().value;
  if (days.size >= 2 && oldest !== undefined) days.delete(oldest);
  const schedule = { starts, rounds };
  days.set(day, schedule);
  return schedule;
}

export function flightDeckRoundAt(now: number) {
  const day = Math.floor(now / DAY_MS);
  const { starts, rounds } = clockDay(day);
  let low = 0;
  let high = starts.length - 1;
  while (low < high) {
    const mid = Math.ceil((low + high) / 2);
    if (starts[mid] <= now) low = mid;
    else high = mid - 1;
  }
  return { ...rounds[low], startsAt: starts[low], nextAt: starts[low + 1] ?? (day + 1) * DAY_MS };
}

export type FlightDeckRound = ReturnType<typeof flightDeckRoundAt>;

export function flightDeckRoundFromNumber(number: number, now: number): FlightDeckRound | null {
  if (!Number.isSafeInteger(number)) return null;
  const day = Math.floor(number / ROUND_STRIDE);
  const today = Math.floor(now / DAY_MS);
  if (day < today - 1 || day > today) return null;
  const { starts } = clockDay(day);
  const start = starts[number % ROUND_STRIDE];
  return start === undefined ? null : flightDeckRoundAt(start);
}

export function flightDeckRoundHistory(active: FlightDeckRound, ended: boolean) {
  const rounds = [];
  let previous = ended ? active : flightDeckRoundAt(active.startsAt - 1);
  for (let i = 0; i < 30; i++) {
    rounds.push({ round: previous.number, multiplier: previous.crashAt });
    previous = flightDeckRoundAt(previous.startsAt - 1);
  }
  return rounds;
}

export function flightDeckPhase(round: FlightDeckRound, now: number) {
  if (now < round.flightAt) return "boarding";
  return now < round.crashesAt ? "flying" : "ended";
}

export function flightDeckOutcomes(round: FlightDeckRound, bets: FlightDeckWager[]) {
  return bets.map(({ slot, stake, target, cashedOutAt }) => {
    if (cashedOutAt !== null && cashedOutAt >= round.crashAt) throw new Error("Invalid cash-out multiplier");
    const automatic = target !== null && target < round.crashAt ? target : null;
    const multiplier = cashedOutAt === null ? automatic
      : automatic === null ? cashedOutAt : Math.min(cashedOutAt, automatic);
    const payout = multiplier === null ? 0 : Math.round(stake * multiplier * 100) / 100;
    return { slot, stake, target, multiplier, payout };
  });
}

/** Existing server-timed wagers use their stored seed until they settle. */
export function crashFromSeed(seed: string) {
  return crashFromDraw(Number.parseInt(seed.slice(0, 13), 16) / 2 ** 52);
}
