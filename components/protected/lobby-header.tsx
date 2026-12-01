"use client";

import { useRef } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import {
  ArrowDownToLine, ArrowUpFromLine, ChevronDown, ChevronLeft, ChevronRight, CircleHelp, ClipboardList, Disc3, Download, Headphones, ListStart, RefreshCw, UserRound, Wallet, Volume2, VolumeX,
} from "lucide-react";
import { useFinanceDrawer } from "@/components/protected/finance-drawer-provider";
import { useAuthModal } from "@/components/auth/auth-modal-provider";
import { useSharedAudio } from "@/components/audio/audio-provider";
import { BRAND_ASSETS, BRAND_LOGO, BRAND_NAME, INSTALL_APP_EVENT } from "@/lib/brand";
import { PaymentActionIcon } from "@/components/profile/payment-action-icon";
import { DepositBonusBadge } from "@/components/deposit-bonus-badge";
import { fmtWalletCredit } from "@/lib/finance-limits";
import { PWAInstallPrompt } from "@/components/pwa-install-prompt";
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem } from "@/components/ui/dropdown-menu";

const menuShortcuts = [
  { label: "Promo", href: "/protected/offers", image: `${BRAND_ASSETS}/promo-gift.webp` },
  { label: "Spins", icon: Disc3, tone: "bg-fuchsia-500/20 text-fuchsia-200" },
  { label: "Invite", href: "/protected/invite", image: "/brand/promotions/promo-icon-referral.png" },
  { label: "Bet records", href: "/protected/profile?panel=records", icon: ClipboardList, tone: "bg-indigo-500/20 text-indigo-200" },
  { label: "Deposit history", href: "/protected/profile?panel=deposits", icon: Wallet, tone: "bg-amber-500/15 text-amber-200" },
  { label: "Profile", href: "/protected/profile", icon: UserRound, tone: "bg-violet-500/20 text-violet-200" },
  { label: "FAQ", href: "/protected/support#faq", icon: CircleHelp, tone: "bg-cyan-500/15 text-cyan-200" },
];

const menuRow = "flex min-h-11 w-full items-center gap-2.5 px-2.5 text-left text-sm text-slate-200 hover:bg-white/5";

export function LobbyHeader({
  email,
  userName,
  avatarUrl,
  isLoggedIn,
  serverBalance,
  onHome,
}: {
  email?: string;
  userName?: string;
  avatarUrl?: string;
  isLoggedIn: boolean;
  serverBalance: number;
  onHome: () => void;
}) {
  const drawer = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  const { openFinance, balance, refresh, isRefreshing } = useFinanceDrawer();
  const { openAuth } = useAuthModal();
  const { muted, toggleMute } = useSharedAudio();
  const displayBalance = fmtWalletCredit(balance ?? serverBalance);

  function goProtected(href: string) {
    drawer.current?.close();
    if (isLoggedIn) router.push(href);
    else openAuth("login", { next: href });
  }

  function openShortcut(href?: string) {
    if (href) {
      goProtected(href);
      return;
    }
    drawer.current?.close();
    window.dispatchEvent(new Event("nex11:open-daily-spin"));
  }

  return (
    <header className="sticky top-0 z-30 border-b border-[#29384d] bg-bp-mid pt-[env(safe-area-inset-top)]">
      <PWAInstallPrompt />
      <div className="flex min-h-[55px] items-center gap-2 px-3">
        <button type="button" onClick={() => drawer.current?.showModal()} aria-label="Open menu" aria-haspopup="dialog" className="x111-icon-button -ml-1 w-8">
          <ListStart size={22} />
        </button>
        <button type="button" onClick={onHome} aria-label={`${BRAND_NAME} home`} className="mr-auto min-w-0">
          <Image src={BRAND_LOGO} alt={BRAND_NAME} width={330} height={100} className="h-auto w-[clamp(86px,32vw,144px)]" priority unoptimized />
        </button>
        {isLoggedIn ? (
          <>
            <div className="flex h-9 min-w-0 max-w-32 items-center rounded-full border border-[#2d3e55] bg-[#141e2c] pl-2.5 pr-1">
              <button type="button" onClick={() => openFinance("menu")} aria-label={`Balance ${displayBalance}`} className="min-w-0 truncate text-sm font-bold tabular-nums text-[#ffbc35] underline decoration-[#ffbc35]/70 underline-offset-4 hover:text-amber-100">
                {displayBalance}
              </button>
              <button
                type="button"
                aria-label="Refresh wallet balance"
                aria-disabled={isRefreshing}
                onClick={() => { if (!isRefreshing) refresh(); }}
                className="grid size-7 shrink-0 place-items-center rounded-full text-[#418fff] hover:bg-blue-400/10 hover:text-blue-300"
              >
                <RefreshCw size={15} strokeWidth={2.35} className={isRefreshing ? "motion-safe:animate-spin" : undefined} />
              </button>
            </div>
            <DropdownMenu modal={false}>
              <DropdownMenuTrigger asChild>
                <button type="button" className="group x111-primary relative inline-flex min-h-9 shrink-0 items-center gap-1 px-2.5 text-sm font-semibold">
                  Deposit <ChevronDown aria-hidden size={14} className="transition-transform group-data-[state=open]:rotate-180" />
                  <DepositBonusBadge className="absolute -right-1 -top-1.5" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" sideOffset={5} className="rounded-lg border-[#2c3d55] bg-[#151f2e] p-1">
                <DropdownMenuItem className="min-h-10 cursor-pointer" onSelect={() => openFinance("deposit")}>
                  <ArrowDownToLine className="text-blue-400" /> Deposit
                </DropdownMenuItem>
                <DropdownMenuItem className="min-h-10 cursor-pointer" onSelect={() => openFinance("withdraw")}>
                  <ArrowUpFromLine className="text-blue-400" /> Withdraw
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </>
        ) : (
          <>
            <button type="button" onClick={() => openAuth("login")} className="min-h-9 rounded-lg border border-blue-500/80 px-2.5 text-sm font-semibold text-blue-300 hover:bg-blue-500/10">Log in</button>
            <button type="button" onClick={() => openAuth("signup")} className="x111-primary min-h-9 px-2.5 text-sm font-semibold">Register</button>
          </>
        )}
      </div>

      <dialog ref={drawer} aria-labelledby="lobby-menu-title" className="x111-drawer w-[min(78vw,max(223px,min(62vw,calc(var(--app-frame-width)*0.62))))] bg-[#151e2b] text-bp-text backdrop:bg-[#020711]/75 backdrop:backdrop-blur-sm" onClick={(event) => { if (event.target === event.currentTarget) event.currentTarget.close(); }}>
        <div className="min-h-full space-y-3 px-3 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-[max(0.75rem,env(safe-area-inset-top))]">
          <div className="flex items-center justify-between gap-3">
            <form method="dialog"><button className="grid size-7 place-items-center rounded-full bg-white/10 text-slate-200" aria-label="Close menu"><ChevronLeft size={17} /></button></form>
            <h2 className="sr-only" id="lobby-menu-title">Main menu</h2>
            <Image src={BRAND_LOGO} alt={BRAND_NAME} width={330} height={100} className="h-auto w-[min(44vw,140px)]" unoptimized />
          </div>

          {isLoggedIn && (
            <>
              <button type="button" onClick={() => goProtected("/protected/profile")} className="flex min-h-[4.25rem] w-full items-center gap-2.5 rounded-lg bg-gradient-to-r from-[#142741] to-[#101925] px-2.5 py-2 text-left hover:brightness-110">
                <span className="grid size-11 shrink-0 place-items-center overflow-hidden rounded-full bg-[#203754] text-sky-200">
                  {avatarUrl
                    // eslint-disable-next-line @next/next/no-img-element
                    ? <img src={avatarUrl} alt="" className="size-full object-cover" />
                    : <UserRound aria-hidden size={23} />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">{userName || email || "Your profile"}</span>
                  <span className="block text-xs text-slate-400">View profile</span>
                </span>
                <ChevronRight aria-hidden size={16} className="text-slate-400" />
              </button>

              <section aria-label="Wallet" className="rounded-lg bg-gradient-to-r from-[#102440] to-[#101925] p-2.5">
                <div className="mb-2 flex min-w-0 items-center gap-1">
                  <button type="button" onClick={() => { drawer.current?.close(); openFinance("menu"); }} aria-label={`Balance ${displayBalance}`} className="truncate text-sm font-bold tabular-nums text-[#ffbc35] underline underline-offset-4">
                    {displayBalance}
                  </button>
                  <button type="button" aria-label="Refresh wallet balance" aria-disabled={isRefreshing} onClick={() => { if (!isRefreshing) refresh(); }} className="grid size-7 shrink-0 place-items-center rounded-md text-slate-300 hover:bg-white/10">
                    <RefreshCw aria-hidden size={13} className={isRefreshing ? "motion-safe:animate-spin" : undefined} />
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button type="button" onClick={() => { drawer.current?.close(); openFinance("withdraw"); }} className="x111-secondary inline-flex min-h-9 items-center justify-center gap-1 px-1 text-xs font-semibold"><PaymentActionIcon kind="withdraw" className="size-4 bg-sky-100" /> Withdraw</button>
                  <button type="button" onClick={() => { drawer.current?.close(); openFinance("deposit"); }} className="x111-primary inline-flex min-h-9 items-center justify-center gap-1 px-1 text-xs font-semibold"><PaymentActionIcon kind="deposit" className="size-5" /> Deposit</button>
                </div>
              </section>
            </>
          )}

          <nav className="grid grid-cols-3 gap-x-1 gap-y-1" aria-label="Account shortcuts">
            {menuShortcuts.map(({ label, icon: Icon, tone, href, image }) => (
              <button key={label} type="button" onClick={() => openShortcut(href)} className="flex min-h-[4.5rem] min-w-0 flex-col items-center justify-center gap-1.5 rounded-lg px-0.5 text-center text-xs leading-tight text-slate-200 hover:bg-[#233751]">
                {image ? <Image alt="" src={image} width={44} height={44} unoptimized className="size-10 object-contain" /> : Icon && <span aria-hidden className={`grid size-9 place-items-center rounded-xl ${tone}`}><Icon size={23} /></span>}
                {label}
              </button>
            ))}
          </nav>

          <div className="divide-y divide-[#29384d] overflow-hidden rounded-lg bg-[#101925]">
            <button type="button" onClick={() => goProtected("/protected/support")} className={menuRow}><Headphones aria-hidden size={18} className="shrink-0 text-sky-300" /><span className="flex-1">Customer service</span><ChevronRight aria-hidden size={15} className="text-slate-400" /></button>
            <button type="button" onClick={() => { drawer.current?.close(); window.dispatchEvent(new Event(INSTALL_APP_EVENT)); }} className={menuRow}><Download aria-hidden size={18} className="shrink-0 text-sky-300" /><span className="flex-1">Download app</span><ChevronRight aria-hidden size={15} className="text-slate-400" /></button>
            <button type="button" onClick={toggleMute} aria-label="Mute game sound" aria-pressed={muted} className={menuRow}>
              {muted ? <VolumeX aria-hidden size={18} className="shrink-0 text-sky-300" /> : <Volume2 aria-hidden size={18} className="shrink-0 text-sky-300" />} <span className="flex-1">{muted ? "Sound off" : "Sound on"}</span>
            </button>
          </div>

        </div>
      </dialog>
    </header>
  );
}
