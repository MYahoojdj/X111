import { formatMultiplier, formatPkrMinor, parsePkrMinor, towerCrashMultiplierScaled, towerCrashPayoutMinor, towerCrashTerminal } from "./tower-crash";

export type MoneyPlacement = { floor: number; x: number; palette: "green" | "charcoal" | "yellow" | "red"; perfect: boolean };
export type TowerLocalStep = MoneyPlacement & { safe: boolean };
export type TowerRound = { roundId: string; version: number; localSteps?: TowerLocalStep[]; phase: "active" | "completed"; event: string; floorsCleared: number;
  risk: "easy" | "normal" | "hard" | "extreme"; stake: string; multiplierScaled: string; multiplier: string;
  collectablePayout: string; terminalPayout: string | null; profit: string | null; latestBalance: string; placements: MoneyPlacement[] };
export type TowerStartRequest = { requestId: string; prepareRequestId: string; sessionId: string; amount: string; risk: string; clientSeed: string };
export type TowerSettleRequest = { requestId: string; roundId: string; sessionId: string; floorsPlayed: number; result: "collect" | "lose" };

// Every build after registration is synchronous browser state, with no transport
// or storage. Only terminal play is sent back for financial settlement.
export function advanceTowerInBrowser(round: TowerRound, steps: TowerLocalStep[]): TowerRound {
  if (round.phase !== "active") throw new TowerRequestError("ROUND_COMPLETED", 409);
  const step = steps[round.floorsCleared];
  if (!step || step.floor !== round.floorsCleared + 1) throw new TowerRequestError("INVALID_RESPONSE", 502);
  const floorsCleared = round.floorsCleared + (step.safe ? 1 : 0);
  const capped = step.safe && towerCrashTerminal(round.risk, floorsCleared);
  const terminal = !step.safe || capped;
  const multiplier = towerCrashMultiplierScaled(round.risk, floorsCleared);
  const payout = step.safe ? towerCrashPayoutMinor(parsePkrMinor(round.stake), multiplier) : BigInt(0);
  const placement: MoneyPlacement = { floor: step.floor, x: step.x, palette: step.palette, perfect: step.perfect };
  return { ...round, localSteps: undefined, version: round.version + 1, floorsCleared,
    phase: terminal ? "completed" : "active", event: !step.safe ? "crashed" : capped ? "auto-collected" : "active",
    placements: step.safe ? [...round.placements, placement] : round.placements,
    multiplierScaled: multiplier.toString(), multiplier: formatMultiplier(multiplier), collectablePayout: formatPkrMinor(payout),
    terminalPayout: terminal ? formatPkrMinor(payout) : null, profit: terminal ? formatPkrMinor(payout - parsePkrMinor(round.stake)) : null };
}
export function collectTowerInBrowser(round: TowerRound): TowerRound {
  if (round.phase !== "active" || round.floorsCleared < 1) throw new TowerRequestError("NOT_COLLECTABLE", 422);
  return { ...round, localSteps: undefined, phase: "completed", event: "collected",
    terminalPayout: round.collectablePayout, profit: formatPkrMinor(parsePkrMinor(round.collectablePayout) - parsePkrMinor(round.stake)) };
}
export class TowerRequestError extends Error {
  constructor(public code: string, public status: number) { super(code); }
}
export const isRetryableTowerError = (error: TowerRequestError) => error.status === 0 || error.status >= 500 || error.status === 408 || error.status === 429;

// crypto.randomUUID only exists in secure contexts; phones testing over LAN HTTP lack it.
export function towerRequestId() {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = bytes[6] & 0x0f | 0x40; bytes[8] = bytes[8] & 0x3f | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export async function towerApi<T = Record<string, unknown>>(path: "start" | "settle", body: TowerStartRequest | TowerSettleRequest): Promise<T> {
  const controller = new AbortController(), timeout = setTimeout(() => controller.abort(), 20_000);
  try {
    const response = await fetch(`/api/games/tower-crash/${path}`, { signal: controller.signal, cache: "no-store", method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const data = await response.json().catch(() => null);
    if (!response.ok) throw new TowerRequestError(data?.error ?? "REQUEST_FAILED", response.status);
    if (!data || typeof data !== "object") throw new TowerRequestError("INVALID_RESPONSE", 502);
    return data as T;
  } catch (error) {
    if (error instanceof TowerRequestError) throw error;
    throw new TowerRequestError("CONNECTION_LOST", 0);
  } finally { clearTimeout(timeout); }
}
export function clearLegacyTowerStorage() {
  try {
    for (const key of ["nex11:tower-crash:pending", "nex11:tower-crash:round", "nex11:tower-crash:progress", "tower-crash-practice-best"]) localStorage.removeItem(key);
  } catch {}
}
export function towerErrorMessage(code: string) {
  const messages: Record<string, string> = {
    GAME_NOT_CONFIGURED: "wallet play is being set up. You can play Practice while it becomes available.",
    GAME_UNAVAILABLE: "wallet play is temporarily unavailable. Practice is available below.",
    UNAUTHORIZED: "Your session has expired. Sign in again to continue wallet play.",
    INSUFFICIENT_BALANCE: "Your balance is too low for this stake. Choose a smaller amount or make a deposit.",
    WALLET_LOCKED: "New wagers are unavailable for this wallet.",
    CONNECTION_LOST: "We couldn't reach the server. Check your connection and try again. You won't be charged twice.",
    ACTIVE_ROUND_EXISTS: "Another tower is still open on this account. Finish it before starting another.",
    PREPARATION_EXPIRED: "The start offer expired before the stake was accepted. You can start again.",
    AMOUNT_OUT_OF_RANGE: "Choose a stake within the displayed limits.", INVALID_AMOUNT: "Enter a valid amount with up to two decimal places.",
  };
  return messages[code] ?? "We could not start the round. Please try again.";
}
