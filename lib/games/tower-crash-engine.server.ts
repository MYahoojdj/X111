import "server-only";
import crypto from "crypto";
import { TOWER_CRASH_RISKS, towerCrashTerminal, type TowerCrashRisk } from "./tower-crash";
import type { TowerCrashPrivateOutcome } from "./tower-crash-public";

// Start/end-only play deliberately exposes this sequence to the browser.
// Settlement checks amounts and outcomes, but cannot prevent looking ahead.
export function towerCrashLocalPlan(outcome: TowerCrashPrivateOutcome) {
  const plan = [];
  for (let floor = 1; floor <= 20; floor++) {
    const draw = towerCrashDraw(outcome.serverSeed, `floor:${floor}`, outcome.drawScheme ? { clientSeed: outcome.clientSeed, nonce: 0 } : undefined);
    const safe = (floor !== 1 || outcome.gatePassed) && draw.value < TOWER_CRASH_RISKS[outcome.risk].safePercent / 100;
    plan.push({ floor, safe, x: safe ? (parseInt(draw.proof.slice(0, 6), 16) / 0xffffff - .5) * .16 : .68,
      palette: (["green", "charcoal", "yellow", "red"] as const)[(floor - 1) % 4], perfect: safe && parseInt(draw.proof.slice(6, 10), 16) % 5 === 0 });
    if (!safe || towerCrashTerminal(outcome.risk, floor)) break;
  }
  return plan;
}

export function settleTowerCrashLocalOutcome(outcome: TowerCrashPrivateOutcome, floorsPlayed: number, result: "collect" | "lose") {
  if (!Number.isInteger(floorsPlayed) || floorsPlayed < 1 || floorsPlayed > 20 || !["collect", "lose"].includes(result)) throw new Error("INVALID_INPUT");
  const next = structuredClone(outcome);
  next.floorsCleared = 0; next.placements = []; next.drawAudit = next.drawAudit.filter(draw => draw.purpose === "gate");
  next.result = "active";
  for (const step of towerCrashLocalPlan(outcome).slice(0, floorsPlayed)) {
    const draw = towerCrashDraw(outcome.serverSeed, `floor:${step.floor}`, outcome.drawScheme ? { clientSeed: outcome.clientSeed, nonce: 0 } : undefined);
    next.drawAudit.push({ purpose: `floor:${step.floor}`, value: draw.value, proof: draw.proof, passed: step.safe });
    if (!step.safe) { next.result = "crashed"; break; }
    next.floorsCleared = step.floor;
    next.placements.push({ floor: step.floor, x: step.x, palette: step.palette, perfect: step.perfect });
    if (towerCrashTerminal(next.risk, step.floor)) { next.result = "auto-collected"; break; }
  }
  if (result === "lose") next.result = "crashed";
  else if (next.result === "active") next.result = "collected";
  next.version = floorsPlayed + 1;
  return next;
}

export function towerCrashProgressToken(seed: string, roundId: string, version: number) {
  return crypto.createHmac("sha256", Buffer.from(seed, "hex")).update(JSON.stringify(["tower-progress-v1", roundId, version])).digest("hex");
}

export function createTowerCrashSeed() {
  const seed = crypto.randomBytes(32).toString("hex");
  return { seed, seedHash: crypto.createHash("sha256").update(seed).digest("hex") };
}

export function canonicalTowerCrashCommitment(input: {
  seedHash: string; clientSeed: string; nonce: number; risk: TowerCrashRisk;
  stakeMinor: string; winProbabilityBps: number; drawScheme?: "hmac-context-v2";
}) {
  const canonical = JSON.stringify({
    v: "tower-crash-v1", seedHash: input.seedHash, clientSeed: input.clientSeed,
    nonce: input.nonce, risk: input.risk, stakeMinor: input.stakeMinor,
    winProbabilityBps: input.winProbabilityBps, edgeBps: 100, maxFloors: 20,
    maxMultiplierScaled: "20000000", ...(input.drawScheme ? { drawScheme: input.drawScheme } : {}),
  });
  return crypto.createHash("sha256").update(canonical).digest("hex");
}

export function towerCrashDraw(seed: string, purpose: "gate" | `floor:${number}`, context?: { clientSeed: string; nonce: number }) {
  const message = context ? JSON.stringify(["tower-crash-v2", context.clientSeed, context.nonce, purpose]) : `tower-crash-v1\0${purpose}`;
  const digest = crypto.createHmac("sha256", Buffer.from(seed, "hex")).update(message).digest();
  const integer = digest.readBigUInt64BE(0);
  return { value: context ? Number(integer >> BigInt(11)) / 2 ** 53 : Number(integer) / 2 ** 64, proof: digest.toString("hex") };
}
