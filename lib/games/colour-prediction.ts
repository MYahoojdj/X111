export const COLOUR_MODES = ["1m", "3m", "5m"] as const;
export type ColourMode = (typeof COLOUR_MODES)[number];

export const LOCK_MS = 5_000;

export const COLOUR_SELECTIONS = [
  "green", "red", "violet", "0", "1", "2", "3", "4", "5", "6", "7", "8", "9", "big", "small",
] as const;
export type ColourSelection = (typeof COLOUR_SELECTIONS)[number];
export type DrawColour = "green" | "red" | "violet";

const MODE_LENGTH_MS: Record<ColourMode, number> = {
  "1m": 60_000,
  "3m": 180_000,
  "5m": 300_000,
};

export function isColourMode(value: unknown): value is ColourMode {
  return typeof value === "string" && (COLOUR_MODES as readonly string[]).includes(value);
}

export function isColourSelection(value: unknown): value is ColourSelection {
  return typeof value === "string" && (COLOUR_SELECTIONS as readonly string[]).includes(value);
}

export function periodAt(mode: ColourMode, epochMs: number) {
  if (!Number.isFinite(epochMs)) throw new Error("Invalid period time");
  const lengthMs = MODE_LENGTH_MS[mode];
  const periodIndex = Math.floor(epochMs / lengthMs);
  const startsAtMs = periodIndex * lengthMs;
  const startsAt = new Date(startsAtMs);
  const endsAt = new Date(startsAtMs + lengthMs);
  const midnightMs = Date.UTC(
    startsAt.getUTCFullYear(), startsAt.getUTCMonth(), startsAt.getUTCDate(),
  );
  const indexWithinDay = Math.floor((startsAtMs - midnightMs) / lengthMs);
  const date = [
    startsAt.getUTCFullYear().toString().padStart(4, "0"),
    (startsAt.getUTCMonth() + 1).toString().padStart(2, "0"),
    startsAt.getUTCDate().toString().padStart(2, "0"),
  ].join("");
  const modeDigit = mode[0];

  return {
    periodNumber: `${date}${modeDigit}${indexWithinDay.toString().padStart(4, "0")}`,
    startsAt,
    endsAt,
    locksAt: new Date(endsAt.getTime() - LOCK_MS),
  };
}

export function numberColours(number: number): DrawColour[] {
  if (!Number.isInteger(number) || number < 0 || number > 9) throw new Error("Invalid result number");
  if (number === 0) return ["red", "violet"];
  if (number === 5) return ["green", "violet"];
  return number % 2 === 0 ? ["red"] : ["green"];
}

export function colourMultiplier(selection: ColourSelection, number: number): number {
  if (!Number.isInteger(number) || number < 0 || number > 9) throw new Error("Invalid result number");
  if (selection === "green") return number === 5 ? 1.5 : [1, 3, 7, 9].includes(number) ? 2 : 0;
  if (selection === "red") return number === 0 ? 1.5 : [2, 4, 6, 8].includes(number) ? 2 : 0;
  if (selection === "violet") return number === 0 || number === 5 ? 4.5 : 0;
  if (selection === "big") return number >= 5 ? 1.96 : 0;
  if (selection === "small") return number <= 4 ? 1.96 : 0;
  return number === Number(selection) ? 9 : 0;
}

/** Expected return per unit stake under the shared, uniform 0-9 draw. */
export function colourRtp(selection: ColourSelection): number {
  return Array.from({ length: 10 }, (_, number) => colourMultiplier(selection, number))
    .reduce((sum, multiplier) => sum + multiplier, 0) / 10;
}

/** Records-panel label for a colour bet: pending until its period settles. */
export function colourRecordLabel(choice: unknown, outcome: unknown): string {
  const period = typeof choice === "object" && choice !== null && "periodNumber" in choice
    && typeof choice.periodNumber === "string" ? choice.periodNumber : "unknown";
  if (typeof outcome !== "object" || outcome === null || !("number" in outcome) || typeof outcome.number !== "number") {
    return `Pending · period ${period}`;
  }
  const colours = "colours" in outcome && Array.isArray(outcome.colours)
    ? outcome.colours.filter((colour): colour is string => typeof colour === "string").join(" + ")
    : "";
  return `Result ${outcome.number}${colours ? ` · ${colours}` : ""}`;
}
