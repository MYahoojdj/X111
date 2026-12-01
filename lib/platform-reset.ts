/**
 * Shared contract for the platform reset. Kept out of the `"use server"` action
 * module because those may only export async functions — a plain const there
 * fails the build, and the confirmation phrase has to be readable by the client
 * that renders the input as well as by the server that validates it.
 */

/** Typed by the operator before the reset will run. Verified server-side. */
export const RESET_CONFIRMATION = "DELETE ALL DATA";
export const RESET_SELECTED_CONFIRMATION = "DELETE SELECTED DATA";

export const RESET_SCOPES = ["players", "games", "finance", "rewards", "audit"] as const;
export type ResetScope = (typeof RESET_SCOPES)[number];

export function normalizeResetScopes(requested: readonly string[]): ResetScope[] {
  const valid = new Set<string>(RESET_SCOPES);
  const selected = new Set<ResetScope>(
    requested.filter((scope): scope is ResetScope => valid.has(scope)),
  );
  if (selected.has("players")) {
    selected.add("games");
    selected.add("finance");
    selected.add("rewards");
  }
  return RESET_SCOPES.filter((scope) => selected.has(scope));
}

export function resetConfirmationFor(scopes: readonly ResetScope[]): string {
  return RESET_SCOPES.every((scope) => scopes.includes(scope))
    ? RESET_CONFIRMATION
    : RESET_SELECTED_CONFIRMATION;
}

export type ResetSummary = {
  scopes: ResetScope[];
  players: number;
  bets: number;
  rounds: number;
  deposits: number;
  withdrawals: number;
  housePayouts: number;
  transactions: number;
  referrals: number;
  promotionGrants: number;
  auditEntries: number;
  authUsersDeleted: number;
  authUsersFailed: string[];
};
