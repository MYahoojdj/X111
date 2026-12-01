import { karachiSpinDay, nextKarachiReset } from "./daily-spin.ts";

const AMOUNTS = [500, 1000, 200, 2000] as const;
const ROTATION_START = Date.UTC(2026, 11, 1);
const DAY_MS = 86_400_000;

export type DailyRewardStatus = {
  day: string;
  amount: number;
  nextResetAt: string;
  claimedAmount: number | null;
};

export function getDailyRewardOffer(now = new Date()) {
  const day = karachiSpinDay(now);
  const daysSinceStart = (Date.parse(day) - ROTATION_START) / DAY_MS;
  const index = ((daysSinceStart % AMOUNTS.length) + AMOUNTS.length) % AMOUNTS.length;
  return { day, amount: AMOUNTS[index], nextResetAt: nextKarachiReset(now).toISOString() };
}
