// Lucky Seven — two dice, bet on the total. Client-safe: shared by the server
// action (lib/actions/games.ts) and the UI so the displayed odds are the same
// numbers the server pays out on.
//
// 36 equally likely (d1, d2) pairs: 15 sum below 7, 6 sum exactly 7, 15 sum above 7.

export type SevenSide = "under" | "seven" | "over";

export const SEVEN_SIDES: readonly SevenSide[] = ["under", "seven", "over"] as const;
export const SEVEN_HOUSE_EDGE = 0.02;

export const SEVEN_COMBOS: Record<SevenSide, number> = { under: 15, seven: 6, over: 15 };

export function isSevenSide(v: unknown): v is SevenSide {
  return v === "under" || v === "seven" || v === "over";
}

/** True win chance of a side, in percent (41.67 / 16.67 / 41.67). */
export function sevenWinChancePct(side: SevenSide): number {
  return (SEVEN_COMBOS[side] / 36) * 100;
}

/** Payout multiplier with the house edge baked in: 2.35× / 5.88× / 2.35×. */
export function sevenMultiplier(side: SevenSide): number {
  return parseFloat(((1 - SEVEN_HOUSE_EDGE) / (SEVEN_COMBOS[side] / 36)).toFixed(2));
}

export function sevenSideOf(d1: number, d2: number): SevenSide {
  const t = d1 + d2;
  return t < 7 ? "under" : t > 7 ? "over" : "seven";
}

export function sevenWins(d1: number, d2: number, side: SevenSide): boolean {
  return sevenSideOf(d1, d2) === side;
}

/** Every (d1, d2) pair whose result is (or is not) `side`. */
export function sevenPairs(side: SevenSide, matching: boolean): [number, number][] {
  const out: [number, number][] = [];
  for (let a = 1; a <= 6; a++) {
    for (let b = 1; b <= 6; b++) {
      if (sevenWins(a, b, side) === matching) out.push([a, b]);
    }
  }
  return out;
}
