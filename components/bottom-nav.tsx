"use client";

import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { PlayerNavIcon, type PlayerNavIconName } from "@/components/ui/player-nav-icon";
import { cn } from "@/lib/utils";
import { BRAND_ASSETS } from "@/lib/brand";
import { useFinanceDrawer } from "@/components/protected/finance-drawer-provider";
import { useAuthModal } from "@/components/auth/auth-modal-provider";
import { useQuery } from "@tanstack/react-query";
import { useAviatorOpen } from "@/lib/hooks/use-aviator-open";
import { DAILY_SPIN_STATUS_CACHE_MS, getDailySpinStatus } from "@/lib/daily-spin-status.client";
import { DepositBonusBadge } from "@/components/deposit-bonus-badge";

export function BottomNav({ isLoggedIn = true, playerId }: { isLoggedIn?: boolean; playerId?: string }) {
  const aviatorOpen = useAviatorOpen();
  const pathname = usePathname();
  const router = useRouter();
  const { openFinance } = useFinanceDrawer();
  const { openAuth } = useAuthModal();
  const { data: spinStatus } = useQuery({
    queryKey: ["daily-spin-status", playerId],
    queryFn: () => getDailySpinStatus(playerId!),
    enabled: isLoggedIn && Boolean(playerId) && !aviatorOpen,
    staleTime: DAILY_SPIN_STATUS_CACHE_MS,
    gcTime: DAILY_SPIN_STATUS_CACHE_MS,
    refetchOnMount: false,
    refetchOnReconnect: false,
    refetchOnWindowFocus: false,
  });

  function go(href: string) {
    if (isLoggedIn) router.push(href);
    else openAuth("login", { next: href });
  }

  const items: { label: string; icon?: PlayerNavIconName; active?: boolean; badge?: boolean; onClick: () => void }[] = [
    { label: "Home", icon: "home", active: pathname === "/", onClick: () => pathname === "/" ? window.scrollTo({ top: 0 }) : router.push("/") },
    { label: "Promo", active: pathname === "/protected/offers", badge: spinStatus?.available, onClick: () => go("/protected/offers") },
    { label: "Deposit", icon: "deposit", onClick: () => isLoggedIn ? openFinance("deposit") : openAuth("login") },
    { label: "Support", icon: "support", active: pathname === "/protected/support", onClick: () => go("/protected/support") },
    { label: "Profile", icon: "profile", active: pathname === "/protected/profile", onClick: () => go("/protected/profile") },
  ];

  return (
    <nav aria-label="Bottom navigation" className="fixed bottom-0 left-1/2 z-30 grid w-full max-w-[var(--app-frame-width)] -translate-x-1/2 grid-cols-5 border-t border-[#28374a] bg-[#121c29] px-1 pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_24px_rgba(5,10,20,.32)]">
      {items.map(({ label, icon, active, onClick, badge }) => (
        <button
          key={label}
          type="button"
          onClick={onClick}
          aria-current={active ? "page" : undefined}
          className={cn("flex min-h-[var(--player-nav-height)] flex-col items-center justify-center gap-1 rounded-md pb-0.5 text-sm font-medium transition-colors", active ? "text-[#579cff]" : "text-slate-400 hover:text-white")}
        >
          <span className={cn("relative grid h-9 w-11 place-items-center", active && "text-[#579cff]")}>
            {icon
              ? <PlayerNavIcon name={icon} />
              : <Image src={`${BRAND_ASSETS}/promo-gift.webp`} alt="" width={58} height={58} unoptimized className="absolute -top-[11px] size-[58px] max-w-none object-contain" /> }
            {badge && <span aria-label="Daily spin available" className="absolute -right-1 -top-1.5 grid size-[17px] place-items-center rounded-full bg-[#e75146] text-[10px] font-bold leading-none text-white">1</span>}
            {icon === "deposit" && <DepositBonusBadge className="absolute -right-2 -top-0.5" />}
          </span>
          {label}
        </button>
      ))}
    </nav>
  );
}
