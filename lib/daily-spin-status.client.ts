import type { DailySpinSegment } from "@/lib/supabase/schema";

export type DailySpinStatus = {
  available: boolean;
  hasDeposited: boolean;
  enabled: boolean;
  nextResetAt: string;
  segments: DailySpinSegment[];
  lastPrize: number | null;
};

const CACHE_VERSION = 1;
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;

type CachedStatus = {
  version: number;
  expiresAt: number;
  value: DailySpinStatus;
};

function cacheKey(playerId: string) {
  return `nex11:daily-spin-status:v${CACHE_VERSION}:${playerId}`;
}

export function readDailySpinStatus(playerId: string): DailySpinStatus | null {
  if (typeof window === "undefined" || !playerId) return null;

  try {
    const raw = window.localStorage.getItem(cacheKey(playerId));
    if (!raw) return null;
    const cached = JSON.parse(raw) as CachedStatus;
    if (cached.version !== CACHE_VERSION || cached.expiresAt <= Date.now()) {
      window.localStorage.removeItem(cacheKey(playerId));
      return null;
    }
    return cached.value;
  } catch {
    return null;
  }
}

export function writeDailySpinStatus(playerId: string, value: DailySpinStatus) {
  if (typeof window === "undefined" || !playerId) return;

  try {
    const resetAt = new Date(value.nextResetAt).getTime();
    const ttlExpiresAt = Date.now() + CACHE_TTL_MS;
    const expiresAt = Number.isFinite(resetAt)
      ? Math.min(ttlExpiresAt, resetAt)
      : ttlExpiresAt;
    const cached: CachedStatus = { version: CACHE_VERSION, expiresAt, value };
    window.localStorage.setItem(cacheKey(playerId), JSON.stringify(cached));
  } catch {
    // Storage can be unavailable in private/restricted browser contexts.
  }
}

export function clearDailySpinStatus(playerId: string) {
  if (typeof window === "undefined" || !playerId) return;
  try { window.localStorage.removeItem(cacheKey(playerId)); } catch { /* no-op */ }
}

export async function getDailySpinStatus(playerId: string): Promise<DailySpinStatus> {
  const cached = readDailySpinStatus(playerId);
  if (cached) return cached;

  const response = await fetch("/api/daily-spin/status", { cache: "no-store" });
  if (!response.ok) throw new Error("Unable to load your free spin.");
  const status = await response.json() as DailySpinStatus;
  writeDailySpinStatus(playerId, status);
  return status;
}

export const DAILY_SPIN_STATUS_CACHE_MS = CACHE_TTL_MS;
