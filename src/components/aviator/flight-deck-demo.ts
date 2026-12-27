import type { FlightDeckPhase, FlightDeckState } from "./flight-deck-state";

const callsigns = [
  "Tern", "Cirrus", "Kestrel", "Jetstream", "Vale", "Nimbus",
  "Beacon", "Lark", "Sparrow", "Glider", "Stratus", "Orion",
  "Drift", "Vela", "Comet", "Peregrine", "Solstice", "Nightingale",
  "Soar", "Alto",
] as const;

export const DEMO_PILOTS = callsigns.length;
export const demoNumber = new Intl.NumberFormat("en", { maximumFractionDigits: 2 });

type DemoRound = { round: number; phase: FlightDeckPhase; multiplier: number };

export type DemoBet = {
  pilot: string;
  stake: number;
  cashout: number | null;
  payout: number;
};

export type DemoMessage = {
  id: string;
  author: string;
  text: string;
  round: number;
  order: number;
};

function rngForRound(round: number) {
  let seed = Math.imul(round, 1597334677) >>> 0;
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
}

export function demoBets({ round, phase, multiplier }: DemoRound): DemoBet[] {
  const random = rngForRound(round);
  return callsigns.map((pilot) => {
    const stake = 10 + 5 * Math.floor(random() ** 2 * 46);
    const target = Math.round((1.12 + random() ** 2.8 * 8) * 100) / 100;
    const cashout = phase !== "boarding" && (phase === "ended" ? target < multiplier : target <= multiplier)
      ? target
      : null;
    return { pilot, stake, cashout, payout: cashout === null ? 0 : Math.round(stake * cashout * 100) / 100 };
  }).sort((a, b) => b.stake - a.stake || a.pilot.localeCompare(b.pilot));
}

const pilotChat = [
  ["Kaun ready hai?", "Ready ✈️", "First round for me."],
  ["Small one this round.", "Same here.", "Watching this one."],
  ["Auto 1.50× set.", "Manual for me.", "Good luck, pilots."],
  ["That was quick.", "Haan, next flight.", "Ready again."],
] as const;

function roundMessages(recent: DemoRound, bets: DemoBet[]): DemoMessage[] {
  const { round, phase, multiplier } = recent;
  const [opener, response, followUp] = pilotChat[(round - 1) % pilotChat.length];
  const messages: DemoMessage[] = [
    { id: `${round}-setup`, round, order: 0, author: "Deck Control", text: `Round ${round} boarding.` },
    { id: `${round}-pilot`, round, order: .1, author: callsigns[round % DEMO_PILOTS], text: opener },
    { id: `${round}-ready`, round, order: .2, author: callsigns[(round + 4) % DEMO_PILOTS], text: response },
    { id: `${round}-spotter`, round, order: .3, author: callsigns[(round + 8) % DEMO_PILOTS], text: followUp },
  ];
  if (phase !== "boarding") {
    messages.push({ id: `${round}-takeoff`, round, order: 1, author: "Deck Control", text: "Airborne ✈️" });
  }
  const cashouts = bets.flatMap(({ pilot, cashout }) => cashout === null ? [] : [{ pilot, cashout }]);
  cashouts.sort((a, b) => a.cashout - b.cashout).slice(0, 5).forEach(({ pilot, cashout }) => {
    messages.push({ id: `${round}-${pilot}`, round, order: cashout, author: pilot, text: `Out at ${cashout.toFixed(2)}×` });
  });
  if (phase === "ended") {
    messages.push({ id: `${round}-final`, round, order: 26, author: "Deck Control", text: `Round closed at ${multiplier.toFixed(2)}×` });
  }
  return messages;
}

export function demoMessages(state: DemoRound & Pick<FlightDeckState, "rounds">, currentBets: DemoBet[]): DemoMessage[] {
  const previous = state.rounds.filter(({ round }) => round < state.round).slice(0, 2).reverse();
  return [
    ...previous.flatMap(({ round, multiplier }) => {
      const ended = { round, multiplier, phase: "ended" } as const;
      return roundMessages(ended, demoBets(ended));
    }),
    ...roundMessages(state, currentBets),
  ];
}
