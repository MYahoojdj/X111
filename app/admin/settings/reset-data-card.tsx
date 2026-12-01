"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Check, Users, Gamepad2, Landmark, Gift, ScrollText } from "lucide-react";
import { resetPlatformData } from "@/lib/actions/platform-reset";
import {
  RESET_SCOPES,
  resetConfirmationFor,
  type ResetScope,
  type ResetSummary,
} from "@/lib/platform-reset";

const RESET_OPTIONS: Array<{
  id: ResetScope;
  label: string;
  hint: string;
  icon: typeof Users;
}> = [
  { id: "players", label: "Player accounts and logins", hint: "Also requires games, finance, and rewards", icon: Users },
  { id: "games", label: "Bets and game rounds", hint: "Includes game runtime and daily-spin history", icon: Gamepad2 },
  { id: "finance", label: "Finance and wallet ledger", hint: "Deposits, withdrawals, payouts, ledger, and balances", icon: Landmark },
  { id: "rewards", label: "Referrals and promotion grants", hint: "Keeps promotion configuration", icon: Gift },
  { id: "audit", label: "Admin audit log", hint: "A fresh reset entry is created afterwards", icon: ScrollText },
];

const KEPT = [
  "Admin and superadmin accounts",
  "The games catalogue",
  "Payment accounts and gateway credentials",
  "Bet tiers (win probabilities) and payment mode",
];

export function ResetDataCard() {
  const [phrase, setPhrase] = useState("");
  const [selected, setSelected] = useState<Set<ResetScope>>(() => new Set(RESET_SCOPES));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ResetSummary | null>(null);
  const router = useRouter();

  const allSelected = RESET_SCOPES.every((scope) => selected.has(scope));
  const confirmationPhrase = resetConfirmationFor(Array.from(selected));
  const armed = selected.size > 0 && phrase.trim() === confirmationPhrase;

  const toggleScope = (scope: ResetScope) => {
    setError(null);
    setResult(null);
    setPhrase("");
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(scope)) {
        next.delete(scope);
        // These are mandatory children of a player profile. Removing one from
        // the selection also removes the player scope rather than presenting an
        // unsafe combination that the server would expand again.
        if (scope === "games" || scope === "finance" || scope === "rewards") {
          next.delete("players");
        }
      } else {
        next.add(scope);
        if (scope === "players") {
          next.add("games");
          next.add("finance");
          next.add("rewards");
        }
      }
      return next;
    });
  };

  const toggleAll = () => {
    setError(null);
    setResult(null);
    setPhrase("");
    setSelected(allSelected ? new Set() : new Set(RESET_SCOPES));
  };

  const run = async () => {
    if (!armed) return;
    if (
      !confirm(
        `This permanently deletes the selected data categories:\n\n${RESET_OPTIONS
          .filter((option) => selected.has(option.id))
          .map((option) => `• ${option.label}`)
          .join("\n")}\n\nThis cannot be undone. Proceed?`
      )
    ) {
      return;
    }

    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const summary = await resetPlatformData(phrase.trim(), Array.from(selected));
      setResult(summary);
      setPhrase("");
      router.refresh();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Reset failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-2xl border border-red-500/30 bg-red-500/[0.04] p-4 sm:p-5">
      <div className="flex items-start gap-3">
        <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full bg-red-500/15 text-red-400">
          <AlertTriangle className="h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-red-400/80">
            Danger zone
          </p>
          <h2 className="mt-1 text-lg font-semibold tracking-tight">Reset platform data</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Wipes the platform back to a clean install. Staff keep their access, so
            you stay logged in and the app is usable immediately afterwards.
            This cannot be undone.
          </p>

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-red-500/20 bg-background/40 p-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-red-400">
                    Choose what to delete
                  </p>
                  <p className="mt-1 text-[10px] text-muted-foreground">
                    {selected.size} of {RESET_SCOPES.length} categories selected
                  </p>
                </div>
                <button
                  type="button"
                  onClick={toggleAll}
                  disabled={busy}
                  className="rounded-lg border border-red-500/20 bg-red-500/[0.06] px-2.5 py-1.5 text-[10px] font-semibold text-red-400 transition-colors hover:bg-red-500/15 disabled:opacity-40"
                >
                  {allSelected ? "Clear all" : "Select all"}
                </button>
              </div>

              <div className="mt-3 space-y-2">
                {RESET_OPTIONS.map((option) => {
                  const checked = selected.has(option.id);
                  const Icon = option.icon;
                  return (
                    <button
                      key={option.id}
                      type="button"
                      role="checkbox"
                      aria-checked={checked}
                      onClick={() => toggleScope(option.id)}
                      disabled={busy}
                      className={`flex w-full items-start gap-3 rounded-xl border px-3 py-2.5 text-left transition-colors disabled:opacity-40 ${
                        checked
                          ? "border-red-500/25 bg-red-500/[0.07]"
                          : "border-border/60 bg-background/30 hover:border-border"
                      }`}
                    >
                      <span className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-md border ${checked ? "border-red-400 bg-red-500 text-white" : "border-border bg-card text-transparent"}`}>
                        <Check className="h-3 w-3" strokeWidth={3} />
                      </span>
                      <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${checked ? "text-red-400" : "text-muted-foreground"}`} />
                      <span className="min-w-0">
                        <span className={`block text-xs font-medium ${checked ? "text-foreground" : "text-muted-foreground"}`}>
                          {option.label}
                        </span>
                        <span className="mt-0.5 block text-[10px] leading-4 text-muted-foreground/70">
                          {option.hint}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>

              {selected.has("players") && (
                <p className="mt-3 rounded-lg border border-amber-500/20 bg-amber-500/[0.06] px-3 py-2 text-[10px] leading-4 text-amber-300/80">
                  Player deletion automatically includes games, finance, and rewards because those records reference player accounts.
                </p>
              )}
            </div>
            <div className="rounded-xl border border-border/70 bg-background/40 p-3">
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-emerald-400">
                Kept
              </p>
              <ul className="mt-2 space-y-1 text-xs text-muted-foreground">
                {KEPT.map((item) => (
                  <li key={item}>&middot; {item}</li>
                ))}
              </ul>
            </div>
          </div>

          <p className="mt-4 text-xs text-muted-foreground">
            {selected.size === 0 ? (
              "Select at least one category to continue."
            ) : (
              <>
                Type <span className="font-mono font-semibold text-red-400">{confirmationPhrase}</span> to
                enable the button.
              </>
            )}
          </p>
          <div className="mt-2 flex flex-col gap-2 sm:flex-row">
            <input
              value={phrase}
              onChange={(e) => setPhrase(e.target.value)}
              placeholder={selected.size > 0 ? confirmationPhrase : "Select data categories first"}
              disabled={busy || selected.size === 0}
              spellCheck={false}
              autoComplete="off"
              className="h-10 flex-1 rounded-lg border border-border/70 bg-card px-3 font-mono text-sm text-foreground outline-none placeholder:text-muted-foreground/40 focus:border-red-500/50 disabled:opacity-50"
            />
            <button
              type="button"
              onClick={run}
              disabled={!armed || busy}
              className="h-10 shrink-0 rounded-lg bg-red-500/15 px-4 text-sm font-semibold text-red-400 transition-colors hover:bg-red-500/25 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {busy ? "Deleting..." : allSelected ? "Delete all data" : "Delete selected data"}
            </button>
          </div>

          {error && (
            <p className="mt-3 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-400">
              {error}
            </p>
          )}

          {result && (
            <div className="mt-3 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-400">
              <p className="font-semibold">Platform reset.</p>
              <p className="mt-1 text-xs text-emerald-400/70">
                Cleared: {result.scopes.map((scope) => RESET_OPTIONS.find((option) => option.id === scope)?.label ?? scope).join(", ")}
              </p>
              <ul className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-xs sm:grid-cols-3">
                {[
                  ...(result.scopes.includes("players") ? [["Players", result.players], ["Logins removed", result.authUsersDeleted]] : []),
                  ...(result.scopes.includes("games") ? [["Bets", result.bets], ["Rounds", result.rounds]] : []),
                  ...(result.scopes.includes("finance") ? [["Deposits", result.deposits], ["Withdrawals", result.withdrawals], ["House payouts", result.housePayouts], ["Ledger entries", result.transactions]] : []),
                  ...(result.scopes.includes("rewards") ? [["Referrals", result.referrals], ["Promo grants", result.promotionGrants]] : []),
                  ...(result.scopes.includes("audit") ? [["Audit entries", result.auditEntries]] : []),
                ].map(([label, n]) => (
                  <li key={label as string} className="flex justify-between gap-2">
                    <span className="text-emerald-400/70">{label}</span>
                    <span className="font-mono font-semibold tabular-nums">{n}</span>
                  </li>
                ))}
              </ul>
              {result.authUsersFailed.length > 0 && (
                <p className="mt-2 text-xs text-blue-400">
                  {result.authUsersFailed.length} login(s) could not be removed:{" "}
                  {result.authUsersFailed.join("; ")}
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
