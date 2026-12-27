// Pure angle maths for the Lucky Wheel. No DOM, no React: unit-testable.
//
// Conventions
//  - theta is the wheel rotation in radians, clockwise-positive, unbounded.
//  - Slot i is centred at i * SLOT_ANGLE (clockwise from 12 o'clock) when
//    theta = 0, and spans +-SLOT_ANGLE / 2 around that.
//  - The pointer is fixed at 12 o'clock, so the wheel-frame angle under the
//    pointer is -theta.

import { WHEEL_SLOTS } from "../../lib/games/lucky-wheel";

export const TAU = Math.PI * 2;
export const SLOT_ANGLE = TAU / WHEEL_SLOTS;

export const mod = (a: number, n: number): number => ((a % n) + n) % n;

/** Cubic ease-out: f(0)=0, f(1)=1, f'(0)=3, f'(1)=0. */
export const easeOutCubic = (q: number): number => {
  const c = Math.min(1, Math.max(0, q));
  return 1 - Math.pow(1 - c, 3);
};

export const smoothstep = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/**
 * Wheel angle (mod TAU) that puts slot `slot` under the pointer, displaced from
 * its centre by `offsetFrac` slot-widths (|offsetFrac| < 0.5 stays in-slot).
 */
export function targetAngleMod(slot: number, offsetFrac: number): number {
  return mod(-(slot * SLOT_ANGLE) - offsetFrac * SLOT_ANGLE, TAU);
}

/** Index of the slot currently under the pointer. */
export function slotUnderPointer(theta: number): number {
  return mod(Math.round(-theta / SLOT_ANGLE), WHEEL_SLOTS);
}

/** Integer that changes exactly when a slot boundary passes the pointer. */
export function crossingIndex(theta: number): number {
  return Math.floor(-theta / SLOT_ANGLE + 0.5);
}

export interface DecelPlan {
  /** Final (unbounded) wheel angle. */
  theta1: number;
  /** Total angular distance travelled. */
  distance: number;
  /** Duration in seconds, derived so initial speed equals omega0. */
  duration: number;
}

/**
 * Plan a cubic ease-out from (theta0, omega0) that finishes with `slot` under
 * the pointer after at least `extraTurns` full revolutions. Because
 * f'(0) = 3 the duration is 3 * distance / omega0, so the speed at the first
 * frame equals omega0: no velocity jump.
 */
export function planDecel(
  theta0: number,
  omega0: number,
  slot: number,
  offsetFrac: number,
  extraTurns: number,
): DecelPlan {
  const w = Math.max(0.5, omega0);
  const base = theta0 + extraTurns * TAU;
  const theta1 = base + mod(targetAngleMod(slot, offsetFrac) - base, TAU);
  const distance = theta1 - theta0;
  return { theta1, distance, duration: (3 * distance) / w };
}
