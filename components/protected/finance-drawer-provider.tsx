"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { Wallet, ArrowDownToLine, ArrowUpFromLine, ShieldCheck, Lock } from "lucide-react";
import { playClick } from "@/lib/sound";
import { WITHDRAW_MIN_TOTAL_DEPOSIT, fmtPkr, fmtWalletCredit } from "@/lib/finance-limits";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { DepositSheet } from "@/components/deposit-sheet";
import { DepositBonusBadge } from "@/components/deposit-bonus-badge";
import { WithdrawSheet } from "@/components/withdraw-sheet";
import { BottomNav } from "../bottom-nav";
import { useWithdrawalWatcher } from "./use-withdrawal-watcher";
import { useAviatorOpen } from "@/lib/hooks/use-aviator-open";

type FinanceView = "menu" | "deposit" | "withdraw";

interface WalletSummary {
  balance: number;
  isLocked: boolean;
  totalDeposited: number;
}

interface FinanceDrawerContextValue {
  openFinance: (view?: FinanceView) => void;
  balance: number | null;
  totalDeposited: number | null;
  refresh: () => void;
  isRefreshing: boolean;
  isLoggedIn: boolean;
}

const FinanceDrawerContext = createContext<FinanceDrawerContextValue | null>(null);

async function fetchWalletSummary(signal?: AbortSignal) {
  const response = await fetch("/api/wallet/summary", {
    cache: "no-store",
    signal,
  });

  if (!response.ok) {
    throw new Error("Unable to load wallet details");
  }

  return (await response.json()) as WalletSummary;
}

export function ProtectedFinanceProvider({
  children,
  isLoggedIn = true,
  playerId,
}: {
  children: React.ReactNode;
  isLoggedIn?: boolean;
  playerId?: string;
}) {
  const aviatorOpen = useAviatorOpen();
  const [activeView, setActiveView] = useState<FinanceView | null>(null);
  const [summary, setSummary] = useState<WalletSummary | null>(null);
  const [loadingSummary, setLoadingSummary] = useState(false);
  const [summaryError, setSummaryError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const loadSummary = useCallback(async (): Promise<void> => {
    // Never hit /api/wallet/summary for logged-out visitors (the public lobby)
    // — it would 401 and schedule an endless retry. Guards every caller
    // (mount, refresh, openFinance) in one place.
    if (!isLoggedIn) return;
    abortRef.current?.abort();
    if (retryTimerRef.current) { clearTimeout(retryTimerRef.current); retryTimerRef.current = null; }

    const controller = new AbortController();
    abortRef.current = controller;
    setLoadingSummary(true);
    setSummaryError(null);

    try {
      const data = await fetchWalletSummary(controller.signal);
      setSummary(data);
    } catch (error) {
      if ((error as Error).name === "AbortError") return;
      setSummaryError(error instanceof Error ? error.message : "Unable to load wallet");
      // Auto-retry once after 4 s — covers transient DB hiccups
      retryTimerRef.current = setTimeout(() => {
        if (!document.querySelector('[data-wallet-refresh="manual"]')) void loadSummary();
      }, 4000);
    } finally {
      if (!controller.signal.aborted) setLoadingSummary(false);
    }
  }, [isLoggedIn]);

  useEffect(() => {
    // No ref guard — let React Strict Mode abort+remount naturally.
    // The AbortController prevents duplicate in-flight requests.
    // Skip entirely for logged-out visitors (the public lobby) — there's no
    // wallet to load and /api/wallet/summary would 401.
    if (isLoggedIn) void loadSummary();
    return () => {
      abortRef.current?.abort();
      if (retryTimerRef.current) clearTimeout(retryTimerRef.current);
    };
  }, [isLoggedIn, loadSummary]);

  // Toasts a payout once it has actually been sent, wherever the player is by then.
  useWithdrawalWatcher(isLoggedIn && !aviatorOpen, () => void loadSummary());

  // Money can move while the player is looking elsewhere — an admin approving a
  // deposit, a payout refunded — so re-read the wallet when they come back.
  useEffect(() => {
    if (!isLoggedIn) return;
    const onVisible = () => {
      // Games with their own registration/settlement balances must not refetch
      // the wallet whenever the player returns from another tab or DevTools.
      if (aviatorOpen || document.querySelector('[data-wallet-refresh="manual"]')) return;
      if (document.visibilityState === "visible") void loadSummary();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [isLoggedIn, aviatorOpen, loadSummary]);

  const openFinance = (view: FinanceView = "menu") => {
    setActiveView(view);
    if (view !== "deposit") {
      void loadSummary();
    }
  };

  const closeFinance = () => {
    setActiveView(null);
    void loadSummary();
  };

  // Withdrawals unlock only after lifetime deposits reach the threshold.
  // While the summary is still loading we treat the player as eligible so the
  // tile doesn't flash a "locked" state that then disappears.
  const totalDeposited = summary?.totalDeposited ?? 0;
  const canWithdraw = !summary || totalDeposited >= WITHDRAW_MIN_TOTAL_DEPOSIT;
  const remainingToUnlock = Math.max(0, WITHDRAW_MIN_TOTAL_DEPOSIT - totalDeposited);

  return (
    <FinanceDrawerContext.Provider value={{ openFinance, balance: summary?.balance ?? null, totalDeposited: summary?.totalDeposited ?? null, refresh: loadSummary, isRefreshing: loadingSummary, isLoggedIn }}>
      <div className="relative mx-auto flex w-full max-w-[600px] flex-col pb-[calc(var(--player-nav-height)+env(safe-area-inset-bottom))]">
        {children}
      </div>

      <BottomSheet
        open={activeView === "menu"}
        onClose={closeFinance}
        title="Wallet"
      >
        <div className="space-y-3 px-4 pb-5">
          {/* Balance hero */}
          <div className="relative overflow-hidden rounded-[28px] border border-blue-500/30 p-6"
            style={{ background: "radial-gradient(circle at top right, rgba(34,117,236,0.4), transparent 60%), linear-gradient(160deg,#192d48,#111c2b)" }}>
            <div className="pointer-events-none absolute -bottom-10 -left-6 h-28 w-28 rounded-full bg-blue-500/20 blur-2xl" />
            <div className="relative flex items-center gap-2">
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-blue-500 text-white shadow-[0_0_20px_rgba(34,117,236,0.6)]">
                <Wallet className="h-4 w-4" />
              </span>
              <p className="font-bp-mono text-[10px] font-bold uppercase tracking-[0.28em] text-white/60">
                Balance
              </p>
            </div>
            {summary ? (
              <p className="relative mt-4 font-bp-mono text-[40px] font-black leading-none tracking-tight text-bp-text">
                {fmtWalletCredit(summary.balance)}
              </p>
            ) : (
              <div className="relative mt-4 h-10 w-44 animate-pulse rounded-full bg-white/10" />
            )}
            <p className="relative mt-3 text-xs text-white/40">
              Deposit or withdraw without leaving your page.
            </p>
          </div>

          {/* Action pills */}
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => { playClick(); setActiveView("deposit"); }}
              className="flex h-[68px] items-center gap-3 rounded-full bg-blue-500 py-2 pl-2 pr-4 text-left text-white shadow-[0_0_28px_rgba(34,117,236,0.5)] transition-all hover:opacity-95 active:scale-[0.97]"
            >
              <span className="flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-full bg-white/20">
                <ArrowDownToLine className="h-5 w-5" />
              </span>
              <span className="min-w-0">
                <span className="flex flex-wrap items-center gap-1.5 text-sm font-black">Deposit <DepositBonusBadge /></span>
                <span className="block truncate text-[11px] text-white/70">Online or crypto</span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => { playClick(); setActiveView("withdraw"); }}
              disabled={loadingSummary || !canWithdraw}
              title={
                canWithdraw
                  ? undefined
                  : `Deposit ${fmtPkr(WITHDRAW_MIN_TOTAL_DEPOSIT)} in total to unlock withdrawals`
              }
              className="flex h-[68px] items-center gap-3 rounded-full border border-white/[0.1] bg-white/[0.04] py-2 pl-2 pr-4 text-left transition-all hover:bg-white/[0.08] active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-60 disabled:active:scale-100"
            >
              <span className="flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-full bg-white/[0.08] text-white/70">
                {canWithdraw ? <ArrowUpFromLine className="h-5 w-5" /> : <Lock className="h-5 w-5" />}
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-black text-bp-text">Withdraw</span>
                <span className="block truncate text-[11px] text-white/40">
                  {canWithdraw ? "JazzCash, Easypaisa, crypto" : `Locked · ${fmtPkr(remainingToUnlock)} to go`}
                </span>
              </span>
            </button>
          </div>

          {/* Withdrawal eligibility progress — only while still locked */}
          {summary && !canWithdraw && (
            <div className="rounded-[28px] border border-blue-500/20 p-5"
              style={{ background: "rgba(34,117,236,0.06)" }}>
              <div className="flex items-center justify-between gap-3">
                <p className="text-xs font-bold text-blue-500">Withdrawals locked</p>
                <p className="font-mono text-[11px] font-bold text-blue-500/80">
                  {fmtPkr(totalDeposited)} / {fmtPkr(WITHDRAW_MIN_TOTAL_DEPOSIT)}
                </p>
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/[0.08]">
                <div
                  className="h-full rounded-full bg-blue-500 transition-all"
                  style={{ width: `${Math.min(100, (totalDeposited / WITHDRAW_MIN_TOTAL_DEPOSIT) * 100)}%` }}
                />
              </div>
              <p className="mt-2 text-[11px] text-white/40">
                You need {fmtPkr(WITHDRAW_MIN_TOTAL_DEPOSIT)} in total deposits to withdraw.
                Deposit {fmtPkr(remainingToUnlock)} more to unlock.
              </p>
            </div>
          )}

          {/* Status/info row */}
          <div className="rounded-[28px] border border-white/[0.06] p-5" style={{ background: "rgba(255,255,255,0.02)" }}>
            <div className="flex items-start gap-3">
              <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-bp-win/20 bg-bp-win/10">
                <ShieldCheck className="h-4 w-4 text-bp-win" />
              </div>
              <div>
                <p className="text-xs font-bold text-bp-text">Secure wallet flow</p>
                <p className="mt-1 text-[11px] text-white/35">
                  Payment actions stay on screen — no page reloads.
                </p>
                {summary?.isLocked && (
                  <p className="mt-1.5 text-[11px] font-semibold text-blue-500">
                    A withdrawal is already pending review.
                  </p>
                )}
                {summaryError && (
                  <p className="mt-1.5 text-[11px] text-bp-lose">{summaryError}</p>
                )}
              </div>
            </div>
          </div>
        </div>
      </BottomSheet>

      <DepositSheet
        cashier
        open={activeView === "deposit"}
        onClose={closeFinance}
      />

      <BottomSheet
        open={activeView === "withdraw" && loadingSummary && !summary}
        onClose={closeFinance}
        title="Withdraw"
      >
        <div className="space-y-4 px-4 pb-5">
          <div className="rounded-[28px] border border-white/[0.08] bg-white/[0.03] p-6">
            <div className="h-5 w-28 animate-pulse rounded-full bg-white/10" />
            <div className="mt-4 h-9 w-40 animate-pulse rounded-full bg-white/10" />
            <div className="mt-3 h-4 w-52 animate-pulse rounded-full bg-white/10" />
          </div>
        </div>
      </BottomSheet>

      <WithdrawSheet
        open={activeView === "withdraw" && !loadingSummary && !!summary}
        onClose={closeFinance}
        balance={summary?.balance ?? 0}
        totalDeposited={totalDeposited}
        onDeposit={() => setActiveView("deposit")}
      />

      <BottomNav isLoggedIn={isLoggedIn} playerId={playerId} />
    </FinanceDrawerContext.Provider>
  );
}

export function useFinanceDrawer() {
  const context = useContext(FinanceDrawerContext);

  if (!context) {
    throw new Error("useFinanceDrawer must be used within ProtectedFinanceProvider");
  }

  return context;
}
