import { formatMultiplier, formatPkrMinor, towerCrashMultiplierScaled, towerCrashPayoutMinor, type TowerCrashRisk } from "./tower-crash";
import { towerCrashProgressToken, towerCrashLocalPlan } from "./tower-crash-engine.server";

export type TowerCrashPrivateOutcome = {
  sessionId?: string; abandoned?: boolean; browserPlay?: boolean;
  version: number; ownerId: string; risk: TowerCrashRisk; stakeMinor: string; floorsCleared: number;
  result: "active" | "crashed" | "collected" | "auto-collected"; serverSeed: string;
  seedHash: string; commitment: string; clientSeed: string; winProbabilityBps: number;
  isPromo: boolean; uncapped: boolean; gatePassed: boolean; drawAudit: Array<{ purpose: string; value: number; proof: string; passed: boolean }>;
  placements: Array<{ floor: number; x: number; palette: "green" | "charcoal" | "yellow" | "red"; perfect: boolean }>;
  terminalPayoutMinor?: string; drawScheme?: "hmac-context-v2";
};

export function towerCrashPublicState(outcome: TowerCrashPrivateOutcome, latestBalanceMinor: bigint, roundId: string) {
  const multiplier = outcome.floorsCleared > 0 ? towerCrashMultiplierScaled(outcome.risk, outcome.floorsCleared) : BigInt(0);
  const collectable = outcome.floorsCleared > 0 ? towerCrashPayoutMinor(BigInt(outcome.stakeMinor), multiplier) : BigInt(0);
  const terminal = outcome.result !== "active";
  const terminalPayout = BigInt(outcome.terminalPayoutMinor ?? "0");
  return {
    roundId, version: outcome.version, phase: terminal ? "completed" : "active", event: outcome.result,
    ...(outcome.browserPlay && !terminal ? { localSteps: towerCrashLocalPlan(outcome) } : {}),
    progressToken: terminal || outcome.browserPlay ? undefined : towerCrashProgressToken(outcome.serverSeed, roundId, outcome.version),
    floorsCleared: outcome.floorsCleared, risk: outcome.risk, stake: formatPkrMinor(BigInt(outcome.stakeMinor)),
    multiplierScaled: multiplier.toString(), multiplier: formatMultiplier(multiplier),
    collectablePayout: formatPkrMinor(terminal ? terminalPayout : collectable),
    terminalPayout: terminal ? formatPkrMinor(terminalPayout) : null,
    profit: terminal ? formatPkrMinor(terminalPayout - BigInt(outcome.stakeMinor)) : null,
    latestBalance: formatPkrMinor(latestBalanceMinor), configVersion: "tower-crash-v1",
    seedHash: outcome.seedHash, commitment: outcome.commitment, placements: outcome.placements,
  };
}

export function sanitizeTowerCrashOutcome(value: unknown) {
  const o = (value && typeof value === "object" ? value : {}) as Partial<TowerCrashPrivateOutcome>;
  return {
    version: o.version ?? 0, risk: o.risk ?? null, floorsCleared: o.floorsCleared ?? 0,
    result: o.result ?? "active", placements: Array.isArray(o.placements) ? o.placements : [],
    seedHash: o.seedHash ?? null, commitment: o.commitment ?? null,
  };
}
