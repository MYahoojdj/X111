import { DEPOSIT_BONUS_PERCENT } from "@/lib/finance-limits";
import { cn } from "@/lib/utils";

export function DepositBonusBadge({ className }: { className?: string }) {
  return (
    <span className={cn("pointer-events-none whitespace-nowrap rounded-full bg-[#bd352e] px-1 py-0.5 text-[9px] font-extrabold leading-none tabular-nums text-white", className)}>
      +{DEPOSIT_BONUS_PERCENT}%<span className="sr-only"> deposit bonus</span>
    </span>
  );
}
