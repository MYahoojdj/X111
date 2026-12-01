"use client";

import { RefreshCw } from "lucide-react";
import { useFinanceDrawer } from "@/components/protected/finance-drawer-provider";
import { fmtWalletCredit } from "@/lib/finance-limits";

export function WalletBalanceLine({ fallback = 0 }: { fallback?: number }) {
  const { balance, refresh, isRefreshing } = useFinanceDrawer();

  return (
    <div className="flex min-w-0 flex-wrap items-center gap-x-2 text-sm">
      <span className="font-medium text-slate-300">Balance</span>
      <span className="break-all font-bold tabular-nums text-amber-300" aria-live="polite">
        {fmtWalletCredit(balance ?? fallback)}
      </span>
      <button
        type="button"
        aria-label="Refresh wallet balance"
        aria-disabled={isRefreshing}
        onClick={() => { if (!isRefreshing) refresh(); }}
        className="grid size-8 shrink-0 place-items-center rounded-md text-blue-400 hover:bg-blue-400/10"
      >
        <RefreshCw size={16} className={isRefreshing ? "motion-safe:animate-spin" : undefined} />
      </button>
    </div>
  );
}
