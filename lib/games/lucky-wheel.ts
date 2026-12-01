// Lucky Wheel — a 24-slot wheel with 11 red, 11 black and 2 green slots.
// Client-safe: the slot layout lives here so the UI draws exactly the wheel the
// server resolves against.

export type WheelColor = "red" | "black" | "green";

export const WHEEL_COLORS: readonly WheelColor[] = ["red", "black", "green"] as const;
export const WHEEL_SLOTS = 24;
export const WHEEL_HOUSE_EDGE = 0.02;

export function isWheelColor(v: unknown): v is WheelColor {
  return v === "red" || v === "black" || v === "green";
}

/**
 * Colour of slot `i` (0–23, clockwise from the top). Greens sit opposite each
 * other at 0 and 12; reds/blacks alternate and flip parity across the halves so
 * the totals are exactly 11 / 11 / 2.
 */
export function wheelSlotColor(i: number): WheelColor {
  const n = ((i % WHEEL_SLOTS) + WHEEL_SLOTS) % WHEEL_SLOTS;
  if (n % 12 === 0) return "green";
  const odd = n % 2 === 1;
  if (n < 12) return odd ? "red" : "black";
  return odd ? "black" : "red";
}

export const WHEEL_LAYOUT: WheelColor[] = Array.from({ length: WHEEL_SLOTS }, (_, i) => wheelSlotColor(i));

export const WHEEL_COUNTS: Record<WheelColor, number> = WHEEL_LAYOUT.reduce(
  (acc, c) => ({ ...acc, [c]: acc[c] + 1 }),
  { red: 0, black: 0, green: 0 } as Record<WheelColor, number>,
);

/** True win chance of a colour, in percent (45.83 / 45.83 / 8.33). */
export function wheelWinChancePct(color: WheelColor): number {
  return (WHEEL_COUNTS[color] / WHEEL_SLOTS) * 100;
}

/** Payout multiplier with the house edge baked in: 2.14× / 2.14× / 11.76×. */
export function wheelMultiplier(color: WheelColor): number {
  return parseFloat(((1 - WHEEL_HOUSE_EDGE) / (WHEEL_COUNTS[color] / WHEEL_SLOTS)).toFixed(2));
}

/** Slot indices whose colour is (or is not) `color`. */
export function wheelSlots(color: WheelColor, matching: boolean): number[] {
  const out: number[] = [];
  for (let i = 0; i < WHEEL_SLOTS; i++) if ((WHEEL_LAYOUT[i] === color) === matching) out.push(i);
  return out;
}
