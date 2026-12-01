export const TOWER_CRASH_MODEL_VERSION = "tower-crash-v1";
export const TOWER_CRASH_MAX_FLOORS = 20;
export const TOWER_CRASH_MAX_MULTIPLIER_SCALED = BigInt(20_000_000);
export const TOWER_CRASH_SCALE = BigInt(10_000);

export const TOWER_CRASH_RISKS = {
  easy: { label: "Easy", safeNumerator: BigInt(90), safePercent: 90 },
  normal: { label: "Normal", safeNumerator: BigInt(80), safePercent: 80 },
  hard: { label: "Hard", safeNumerator: BigInt(65), safePercent: 65 },
  extreme: { label: "Extreme", safeNumerator: BigInt(50), safePercent: 50 },
} as const;

export type TowerCrashRisk = keyof typeof TOWER_CRASH_RISKS;
export function isTowerCrashRisk(value: unknown): value is TowerCrashRisk {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(TOWER_CRASH_RISKS, value);
}

/** floor(min(2000, (99 / pPercent)^floor) * 10,000), using integers only. */
export function towerCrashMultiplierScaled(risk: TowerCrashRisk, floor: number): bigint {
  if (!Number.isInteger(floor) || floor < 0) throw new Error("Invalid floor");
  if (floor === 0) return TOWER_CRASH_SCALE;
  const denominator = TOWER_CRASH_RISKS[risk].safeNumerator ** BigInt(floor);
  const numerator = BigInt(99) ** BigInt(floor) * TOWER_CRASH_SCALE;
  const scaled = numerator / denominator;
  return scaled > TOWER_CRASH_MAX_MULTIPLIER_SCALED ? TOWER_CRASH_MAX_MULTIPLIER_SCALED : scaled;
}

export function towerCrashTerminal(risk: TowerCrashRisk, floor: number): boolean {
  if (floor >= TOWER_CRASH_MAX_FLOORS) return true;
  return towerCrashMultiplierScaled(risk, floor) >= TOWER_CRASH_MAX_MULTIPLIER_SCALED;
}

export function towerCrashPayoutMinor(stakeMinor: bigint, multiplierScaled: bigint): bigint {
  return stakeMinor * multiplierScaled / TOWER_CRASH_SCALE;
}

export function parsePkrMinor(value: unknown): bigint {
  if (typeof value !== "string" || !/^(?:0|[1-9]\d*)(?:\.\d{1,2})?$/.test(value)) throw new Error("INVALID_AMOUNT");
  const [whole, fraction = ""] = value.split(".");
  return BigInt(whole) * BigInt(100) + BigInt((fraction + "00").slice(0, 2));
}

export function formatPkrMinor(value: bigint): string {
  const sign = value < BigInt(0) ? "-" : "";
  const absolute = value < BigInt(0) ? -value : value;
  return `${sign}${absolute / BigInt(100)}.${String(absolute % BigInt(100)).padStart(2, "0")}`;
}

export function formatMultiplier(scaled: bigint): string {
  return `${scaled / TOWER_CRASH_SCALE}.${String(scaled % TOWER_CRASH_SCALE).padStart(4, "0")}`;
}

export const TOWER_CRASH_PUBLIC_CONFIG = {
  modelVersion: TOWER_CRASH_MODEL_VERSION,
  edgeBasisPoints: 100,
  maxFloors: TOWER_CRASH_MAX_FLOORS,
  maxMultiplier: 2000,
  risks: Object.fromEntries(Object.entries(TOWER_CRASH_RISKS).map(([key, value]) => [key, { label: value.label, conditionalSafePercent: value.safePercent }])),
} as const;
