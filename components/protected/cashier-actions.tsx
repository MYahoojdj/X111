"use client";

import Link from "next/link";
import { History } from "lucide-react";
import { PlayerNavIcon } from "@/components/ui/player-nav-icon";

export function CashierActions({ history, onNavigate, showSupport = true }: {
  history: "deposits" | "withdrawals";
  onNavigate: () => void;
  showSupport?: boolean;
}) {
  return (
    <div className="flex items-center text-blue-400">
      {showSupport && (
        <Link href="/protected/support" onClick={onNavigate} aria-label="Payment support" className="grid size-9 place-items-center rounded-md hover:bg-blue-400/10">
          <PlayerNavIcon name="support" className="size-6" />
        </Link>
      )}
      <Link href={`/protected/profile?panel=${history}`} onClick={onNavigate} aria-label={history === "deposits" ? "Deposit history" : "Withdrawal history"} className="grid size-9 place-items-center rounded-md hover:bg-blue-400/10">
        <History size={20} />
      </Link>
    </div>
  );
}
