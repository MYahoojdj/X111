"use client";

import { useFinanceDrawer } from "@/components/protected/finance-drawer-provider";
import { fmtWalletCredit } from "@/lib/finance-limits";

export function HeaderWallet() {
  const { openFinance, balance } = useFinanceDrawer();

  return (
    <div className="flex items-center gap-1.5">
      {/* Balance chip */}
      <button
        type="button"
        onClick={() => openFinance("menu")}
        className="flex items-center gap-1.5 rounded-[10px] border border-white/[0.08] px-2.5 py-1.5 transition-colors hover:border-blue-500/30"
        style={{ background: "rgba(255,255,255,0.03)" }}
      >
        <span className="text-[9px] font-bold uppercase tracking-widest text-white/35">
          Balance
        </span>
        {balance !== null ? (
          <span className="font-mono text-[12px] font-black text-blue-500">
            {fmtWalletCredit(balance)}
          </span>
        ) : (
          <span className="inline-block h-3 w-14 animate-pulse rounded-full bg-white/10" />
        )}
      </button>

      {/* Deposit CTA */}
      <button
        type="button"
        onClick={() => openFinance("deposit")}
        className="h-[30px] rounded-[10px] bg-blue-500 px-3 text-[11px] font-black text-[#ffffff] shadow-[0_2px_10px_rgba(34,117,236,0.35)] transition-opacity hover:opacity-90"
      >
        Deposit
      </button>
    </div>
  );
}
