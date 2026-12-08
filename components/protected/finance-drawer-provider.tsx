"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { Wallet, ArrowDownToLine, ArrowUpFromLine } from "lucide-react";
import { playClick } from "@/lib/sound";
import { fmtWalletCredit } from "@/lib/finance-limits";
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

  const totalDeposited = summary?.totalDeposited ?? 0;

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
          <div className="mt-3 relative overflow-hidden rounded-[24px] border border-blue-400/25 p-5 sm:p-6"
            style={{ background: "radial-gradient(circle at 100% 0%, rgba(52,132,255,0.32), transparent 52%), linear-gradient(145deg,#1b304c,#111c2b 78%)" }}>
            <div className="pointer-events-none absolute -bottom-12 -left-4 h-32 w-32 rounded-full bg-blue-500/20 blur-3xl" />
            <div className="relative flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-500/20 text-blue-200 ring-1 ring-inset ring-blue-300/20">
                  <Wallet className="h-4 w-4" />
                </span>
                <p className="text-xs font-semibold tracking-wide text-white/70">
                  Available balance
                </p>
              </div>
            </div>
            {summary ? (
              <p className="relative mt-5 break-words font-bp-mono text-[clamp(2rem,9vw,2.75rem)] font-black leading-none tracking-tight tabular-nums text-bp-text">
                {fmtWalletCredit(summary.balance)}
              </p>
            ) : (
              <div className="relative mt-5 h-11 w-48 animate-pulse rounded-lg bg-white/10" />
            )}
            {summary?.isLocked && (
              <p className="relative mt-3 text-[11px] font-medium text-blue-200/75">
                A withdrawal is already pending review.
              </p>
            )}
            {summaryError && (
              <p role="alert" className="relative mt-3 text-[11px] text-bp-lose">{summaryError}</p>
            )}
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
              className="flex h-[68px] items-center gap-3 rounded-full border border-blue-400/25 bg-blue-500/[0.08] py-2 pl-2 pr-4 text-left transition-all hover:border-blue-300/40 hover:bg-blue-500/[0.14] active:scale-[0.97]"
            >
              <span className="flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-full bg-blue-400/15 text-blue-200">
                <ArrowUpFromLine className="h-5 w-5" />
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-black text-bp-text">Withdraw</span>
                <span className="block truncate text-[11px] text-white/55">
                  JazzCash, Easypaisa, crypto
                </span>
              </span>
            </button>
          </div>
        </div>
      </BottomSheet>

      <DepositSheet
        cashier
        open={activeView === "deposit"}
        onClose={closeFinance}
      />

      <BottomSheet
        open={activeView === "withdraw" && (loadingSummary || !summary)}
        onClose={closeFinance}
        title="Withdraw"
      >
        <div className="space-y-4 px-4 pb-5">
          {summaryError && !loadingSummary ? (
            <div className="rounded-2xl border border-red-400/20 bg-red-400/[0.06] p-5">
              <p role="alert" className="text-sm text-bp-lose">{summaryError}</p>
              <button
                type="button"
                onClick={() => { void loadSummary(); }}
                className="mt-4 rounded-lg bg-blue-500 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-blue-400"
              >
                Try again
              </button>
            </div>
          ) : (
            <div className="rounded-2xl border border-white/[0.08] bg-white/[0.03] p-6">
              <div className="h-5 w-28 animate-pulse rounded-full bg-white/10" />
              <div className="mt-4 h-9 w-40 animate-pulse rounded-full bg-white/10" />
              <div className="mt-3 h-4 w-52 animate-pulse rounded-full bg-white/10" />
            </div>
          )}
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
