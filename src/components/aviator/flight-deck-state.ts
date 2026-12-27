import {
  MAX_STAKE, MIN_STAKE, flightDeckCashout, flightMultiplier,
  type BetSlot, type FlightDeckBet, type FlightDeckReceipt, type FlightDeckSettlement, type FlightDeckWager,
} from "./flight-deck";
import { flightDeckPhase, flightDeckRoundAt, type FlightDeckRound } from "./flight-deck-clock";

const SLOTS = [0, 1] as const;
type Slots<T> = [T, T];
export type FlightDeckPhase = ReturnType<typeof flightDeckPhase>;
export type BetSettings = { stake: number; autoBet: boolean; target: number | null };
export type DeckPanel = BetSettings & {
  bet: FlightDeckWager | null;
  nextBet: FlightDeckWager | null;
};

type Cashout = { id: number; at: number; amountMinor: number; round: number };

export type FlightDeckState = {
  phase: FlightDeckPhase;
  round: number;
  startsAt: number;
  now: number;
  multiplier: number;
  availableBalance: number;
  panels: Slots<DeckPanel>;
  rounds: { round: number; multiplier: number }[];
  bets: FlightDeckBet[];
};

export type FlightDeckAction =
  | { type: "bet" | "cancel" | "collect"; slot: BetSlot }
  | { type: "settings"; slot: BetSlot; settings: Partial<BetSettings> };

export type Play = {
  now: number;
  round: FlightDeckRound;
  balance: number;
  settings: Slots<BetSettings>;
  wagers: Slots<FlightDeckWager | null>;
  queued: Slots<FlightDeckWager | null>;
  settlements: FlightDeckSettlement[];
  bets: FlightDeckBet[];
  cashout: Cashout | null;
  error: string | null;
};

type PlayAction =
  | { type: "tick"; now: number }
  | { type: "control"; action: FlightDeckAction; now: number; round: number }
  | { type: "receipt"; round: number; receipt: FlightDeckReceipt }
  | { type: "error"; round: number; error: string }
  | { type: "connection-error"; error: string }
  | { type: "balance"; balance: number };

function inSlot<T>(slots: Slots<T>, slot: BetSlot, value: T): Slots<T> {
  return slot === 0 ? [value, slots[1]] : [slots[0], value];
}

function stakeIn(bets: (FlightDeckWager | null)[]) {
  return bets.reduce((total, bet) => total + (bet?.stake ?? 0), 0);
}

function availableBalance(play: Play) {
  const unsettled = play.settlements.reduce((total, settlement) => total + stakeIn(settlement.bets), 0);
  return Math.max(0, play.balance - unsettled - stakeIn(play.wagers) - stakeIn(play.queued));
}

function newWager(slot: BetSlot, { stake, target }: BetSettings): FlightDeckWager {
  return { slot, stake, target, cashedOutAt: null };
}

export function createFlightDeck(now: number, balance: number): Play {
  return {
    now, round: flightDeckRoundAt(now), balance,
    settings: [{ stake: 25, autoBet: false, target: null }, { stake: 50, autoBet: false, target: null }],
    wagers: [null, null], queued: [null, null], settlements: [], bets: [], cashout: null, error: null,
  };
}

function recordCashout(play: Play, wager: FlightDeckWager, multiplier: number) {
  play.wagers = inSlot(play.wagers, wager.slot, { ...wager, cashedOutAt: multiplier });
  const previous = play.cashout;
  const amountMinor = Math.round(wager.stake * multiplier * 100);
  play.cashout = {
    id: (previous?.id ?? 0) + 1,
    at: play.now,
    round: play.round.number,
    amountMinor: amountMinor + (previous?.at === play.now ? previous.amountMinor : 0),
  };
}

function advance(play: Play, now: number): Play {
  const next = flightDeckRoundAt(now);
  const state = { ...play, now };
  if (next.number === play.round.number && now >= play.round.flightAt) {
    for (const wager of play.wagers) {
      if (wager?.cashedOutAt !== null || wager.target === null) continue;
      const cashedOutAt = flightDeckCashout(play.round.flightAt, play.round.crashAt, wager.target, now, false);
      if (cashedOutAt !== null) recordCashout(state, wager, cashedOutAt);
    }
  }
  const bets = state.wagers.filter((bet): bet is FlightDeckWager => bet !== null);
  if (now >= play.round.crashesAt && bets.length) {
    state.settlements = [...play.settlements, { round: play.round.number, bets }];
    state.wagers = [null, null];
  }
  if (next.number !== play.round.number) {
    state.round = next;
    state.queued = [null, null];
    // A tab resuming after boarding cannot backdate queued bets.
    if (now >= next.flightAt) return state;
    const queued = next.startsAt === play.round.nextAt ? play.queued : [null, null] as const;
    for (const slot of SLOTS) {
      if (queued[slot] && queued[slot].stake <= availableBalance(state)) {
        state.wagers = inSlot(state.wagers, slot, queued[slot]);
      }
    }
    for (const slot of SLOTS) {
      const settings = state.settings[slot];
      if (state.error || !settings.autoBet || state.wagers[slot]) continue;
      if (settings.stake <= availableBalance(state)) {
        state.wagers = inSlot(state.wagers, slot, newWager(slot, settings));
      } else {
        state.settings = inSlot(state.settings, slot, { ...settings, autoBet: false });
      }
    }
  }
  return state;
}

export function flightDeckReducer(play: Play, event: PlayAction): Play {
  if (event.type === "balance") return { ...play, balance: event.balance };
  if (event.type === "connection-error") return { ...play, error: event.error };
  if (event.type === "receipt" || event.type === "error") {
    if (!play.settlements.some(({ round }) => round === event.round)) return play;
    if (event.type === "error") return { ...play, error: event.error };
    const settlements = play.settlements.filter(({ round }) => round !== event.round);
    const { balance, bets } = event.receipt;
    return { ...play, balance, settlements, bets: [...bets, ...play.bets].slice(0, 30), error: null };
  }

  const state = advance(play, event.now);
  if (event.type === "tick" || state.round.number !== event.round) return state;
  const { action } = event;
  const { slot } = action;
  const settings = state.settings[slot];
  if (action.type === "settings") {
    const updated = { ...settings, ...action.settings };
    updated.stake = Math.min(MAX_STAKE, Math.max(MIN_STAKE, updated.stake));
    return { ...state, settings: inSlot(state.settings, slot, updated) };
  }

  const phase = flightDeckPhase(state.round, state.now);
  const wager = state.wagers[slot];
  if (action.type === "cancel") {
    if (state.queued[slot]) state.queued = inSlot(state.queued, slot, null);
    else if (phase === "boarding") state.wagers = inSlot(state.wagers, slot, null);
    return { ...state, settings: inSlot(state.settings, slot, { ...settings, autoBet: false }) };
  }
  if (action.type === "collect" && phase === "flying" && wager?.cashedOutAt === null) {
    const cashedOutAt = flightDeckCashout(state.round.flightAt, state.round.crashAt, wager.target, state.now, true);
    if (cashedOutAt !== null) recordCashout(state, wager, cashedOutAt);
  }
  if (action.type === "bet" && !state.error && !state.queued[slot] && wager?.cashedOutAt !== null && settings.stake <= availableBalance(state)) {
    const bet = newWager(slot, settings);
    if (phase === "boarding") state.wagers = inSlot(state.wagers, slot, bet);
    else state.queued = inSlot(state.queued, slot, bet);
    state.error = null;
  }
  return state;
}

export function flightDeckDisplay(play: Play, rounds: FlightDeckState["rounds"]): FlightDeckState {
  const { round, now } = play;
  const phase = flightDeckPhase(round, now);
  function panel(slot: BetSlot): DeckPanel {
    const wager = play.wagers[slot];
    return {
      ...play.settings[slot],
      bet: wager?.cashedOutAt === null ? wager : null,
      nextBet: play.queued[slot],
    };
  }
  return {
    phase, round: round.number, now, startsAt: round.startsAt,
    multiplier: phase === "flying" ? flightMultiplier(now - round.flightAt) : phase === "ended" ? round.crashAt : 1,
    availableBalance: availableBalance(play), panels: [panel(0), panel(1)], rounds, bets: play.bets,
  };
}
