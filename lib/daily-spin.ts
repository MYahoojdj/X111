import type { DailySpinSegment } from "@/lib/supabase/schema";

// Client components (the admin form) import this module, so it uses Web Crypto
// (available in browsers and Node 19+) instead of node:crypto.
/** Unbiased crypto-secure integer in [0, max) via rejection sampling. */
function randomInt(max: number): number {
  if (!Number.isInteger(max) || max <= 0 || max > 2 ** 32) throw new RangeError("max must be an integer in (0, 2^32].");
  const limit = 2 ** 32 - (2 ** 32 % max);
  const buffer = new Uint32Array(1);
  let value: number;
  do {
    globalThis.crypto.getRandomValues(buffer);
    value = buffer[0];
  } while (value >= limit);
  return value % max;
}

export const KARACHI_OFFSET_MS = 5 * 60 * 60 * 1000;

export const DEFAULT_DAILY_SPIN_SEGMENTS: DailySpinSegment[] = [
  { label: "PKR 25", amount: 25, weight: 40, color: "#155ba9" },
  { label: "PKR 50", amount: 50, weight: 25, color: "#153763" },
  { label: "PKR 100", amount: 100, weight: 15, color: "#13668d" },
  { label: "PKR 250", amount: 250, weight: 10, color: "#1d4281" },
  { label: "PKR 500", amount: 500, weight: 6, color: "#176cc9" },
  { label: "PKR 1,000", amount: 1000, weight: 3, color: "#154471" },
  { label: "PKR 2,500", amount: 2500, weight: 0.9, color: "#1c6581" },
  { label: "PKR 5,000", amount: 5000, weight: 0.1, color: "#0848c1" },
];

const legacyDefaultColors: Readonly<Record<number, string>> = {
  25: "#7c3aed",
  50: "#c026d3",
  100: "#4f46e5",
  250: "#db2777",
  500: "#6d28d9",
  1000: "#9333ea",
  2500: "#be185d",
  5000: "#d97706",
};

/** Give saved and cached default colors the new palette while honoring custom colors. */
export function themedDailySpinSegments(segments: DailySpinSegment[]): DailySpinSegment[] {
  return segments.map((segment) => {
    if (segment.color.toLowerCase() !== legacyDefaultColors[segment.amount]) return segment;
    const current = DEFAULT_DAILY_SPIN_SEGMENTS.find(({ amount }) => amount === segment.amount);
    return current ? { ...segment, color: current.color } : segment;
  });
}

export function karachiSpinDay(now = new Date()): string {
  return new Date(now.getTime() + KARACHI_OFFSET_MS).toISOString().slice(0, 10);
}

export function nextKarachiReset(now = new Date()): Date {
  const shifted = new Date(now.getTime() + KARACHI_OFFSET_MS);
  const nextLocalMidnightAsUtc = Date.UTC(
    shifted.getUTCFullYear(), shifted.getUTCMonth(), shifted.getUTCDate() + 1,
  );
  return new Date(nextLocalMidnightAsUtc - KARACHI_OFFSET_MS);
}

export function validateSegments(input: DailySpinSegment[]): DailySpinSegment[] {
  if (!Array.isArray(input) || input.length < 2 || input.length > 24) {
    throw new Error("Use between 2 and 24 prize segments.");
  }
  const clean = input.map((segment) => ({
    label: String(segment.label).trim().slice(0, 30),
    amount: Number(segment.amount),
    weight: Number(segment.weight),
    color: String(segment.color).trim(),
  }));
  for (const segment of clean) {
    if (!segment.label) throw new Error("Every segment needs a label.");
    if (!Number.isFinite(segment.amount) || segment.amount < 25 || segment.amount > 5000) {
      throw new Error("Prize amounts must be between PKR 25 and PKR 5,000.");
    }
    if (!Number.isFinite(segment.weight) || segment.weight <= 0) throw new Error("Every weight must be greater than zero.");
    if (!/^#[0-9a-f]{6}$/i.test(segment.color)) throw new Error("Colors must be six-digit hex values.");
  }
  const total = clean.reduce((sum, segment) => sum + segment.weight, 0);
  if (Math.abs(total - 100) > 0.0001) throw new Error(`Weights must total 100% (currently ${total}%).`);
  return clean;
}

export function expectedValue(segments: DailySpinSegment[]): number {
  return segments.reduce((sum, segment) => sum + segment.amount * segment.weight / 100, 0);
}

/** Crypto-secure weighted selection. Integer micro-percent units preserve decimal weights. */
export function pickWeightedSegment(segments: DailySpinSegment[]): number {
  const scale = 10_000;
  const weights = segments.map((segment) => Math.round(segment.weight * scale));
  const total = weights.reduce((sum, value) => sum + value, 0);
  let draw = randomInt(total);
  for (let index = 0; index < weights.length; index += 1) {
    if (draw < weights[index]) return index;
    draw -= weights[index];
  }
  return weights.length - 1;
}
