"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import {
  ChevronLeft,
  ChevronRight,
  FileText,
  HelpCircle,
  KeyRound,
  LogOut,
  Search,
  Users,
  Copy,
  Check,
  Pencil,
  Heart,
} from "lucide-react";

import { WalletBalanceLine } from "@/components/protected/wallet-balance-line";
import { DepositBonusBadge } from "@/components/deposit-bonus-badge";
import { PaymentActionIcon } from "@/components/profile/payment-action-icon";
import { PlayerNavIcon } from "@/components/ui/player-nav-icon";
import { T } from "@/components/theme";
import { RecordsPanel } from "@/components/profile/records-panel";
import { PaymentsHistoryPanel } from "@/components/profile/payments-history-panel";
import { ProfileEditPanel } from "@/components/profile/profile-edit-panel";
import { InvitePanel } from "@/components/profile/invite-panel";
import { PlayerSearchModal } from "@/components/profile/player-search-modal";
import { ProtectedFinanceProvider } from "@/components/protected/finance-drawer-provider";
import { FinanceDrawerTrigger } from "@/components/protected/finance-drawer-trigger";
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog";

type Panel = null | "records" | "profile" | "invite" | "deposits" | "withdrawals";

/** Health colour bands — the admin Users table uses the same thresholds. */
function healthColor(health: number) {
  return health > 20 ? T.win : T.lose;
}

function HealthBar({ health }: { health: number }) {
  const color = healthColor(health);

  return (
    <div className="flex items-center gap-3">
      <Heart size={13} color={color} fill={`${color}55`} className="shrink-0" />
      <span className="text-[11px] font-medium text-white/50">Health</span>
      <div
        role="progressbar"
        aria-label="Health"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={health}
        className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/[0.07]"
      >
        <div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${health}%`, background: color }} />
      </div>
      <span className="text-[11px] font-semibold tabular-nums" style={{ color }}>{health}%</span>
    </div>
  );
}

function CopyBtn({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      onClick={async (e) => {
        e.stopPropagation();
        await navigator.clipboard.writeText(value);
        setCopied(true);
        setTimeout(() => setCopied(false), 1600);
      }}
      aria-label={copied ? label + " copied" : "Copy " + label}
      className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md text-white/35 transition-colors hover:bg-white/[0.06] hover:text-white/80"
    >
      {copied ? <Check size={11} color="#5eead4" /> : <Copy size={11} />}
    </button>
  );
}

/** One row in a grouped settings-style list. */
function Row({
  icon,
  label,
  hint,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  hint?: string;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className="group flex w-full items-center min-h-[54px] gap-2.5 px-3 py-2 text-left transition-colors hover:bg-white/[0.03] active:bg-white/[0.05]"
    >
      <span className="grid size-8 shrink-0 place-items-center text-blue-400">{icon}</span>
      <span className="min-w-0 flex-1 min-[420px]:flex min-[420px]:items-center min-[420px]:justify-between min-[420px]:gap-3">
        <span className="block text-sm font-medium text-white">{label}</span>
        {hint && <span className="mt-0.5 block text-xs leading-snug text-slate-400 min-[420px]:mt-0 min-[420px]:max-w-[52%] min-[420px]:text-right">{hint}</span>}
      </span>
      <ChevronRight size={16} className="shrink-0 text-white/25 transition group-hover:translate-x-0.5 group-hover:text-white/50" />
    </button>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <p className="mb-1.5 px-1 text-xs font-medium text-slate-400">{title}</p>
      <div className="divide-y divide-[#25364a] overflow-hidden rounded-lg border border-[#2a3b52] bg-[#15202e]">{children}</div>
    </section>
  );
}

export interface ProfileClientProps {
  profile?: {
    id?: string;
    username?: string;
    display_name?: string;
    phone?: string;
    email?: string;
    avatar_url?: string;
    referral_code?: string;
    kyc_status?: string;
    health?: number;
    role?: string;
    created_at?: string;
  };
  wallet?: {
    balance: number;
    total_deposited: number;
    total_withdrawn: number;
    total_wagered: number;
    total_won: number;
    isLocked?: boolean;
    currency?: string;
  };
  betSummary?: { totalBets: number };
  referralSummary?: { referralCount: number; totalEarned: string };
  recentReferrals?: Array<{
    totalEarned: string;
    status: string;
    createdAt: string;
  }>;
  signOutAction: () => Promise<{ error: string } | void>;
  defaultPanel?: NonNullable<Panel>;
}

export default function ProfileClient({
  profile,
  wallet,
  betSummary,
  referralSummary,
  recentReferrals = [],
  signOutAction,
  defaultPanel,
}: ProfileClientProps) {
  const router = useRouter();
  const [panel, setPanel] = useState<Panel>(defaultPanel ?? null);
  useEffect(() => { setPanel(defaultPanel ?? null); }, [defaultPanel]);
  const [signingOut, setSigningOut] = useState(false);
  const [signOutOpen, setSignOutOpen] = useState(false);
  const [signOutError, setSignOutError] = useState<string | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);

  const balance = wallet?.balance ?? 0;
  const avatarLabel =
    profile?.display_name?.[0]?.toUpperCase() ??
    profile?.username?.[0]?.toUpperCase() ??
    "?";

  const handleSignOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    setSignOutError(null);
    try {
      const result = await signOutAction();
      if (result?.error) setSignOutError(result.error);
    } catch {
      setSignOutError("Could not sign out. Please try again.");
    } finally {
      setSigningOut(false);
    }
  };

  const closePanel = () => {
    setPanel(null);
    if (defaultPanel) router.replace("/protected/profile", { scroll: false });
  };

  // Panels render inside the finance provider so the bottom nav (rendered by
  // the provider) stays visible, and inside a full-height shell so short panels
  // don't collapse to their content height.
  const panelNode =
    panel === "records" ? (
      <RecordsPanel onBack={closePanel} />
    ) : panel === "deposits" ? (
      <PaymentsHistoryPanel kind="deposit" onBack={closePanel} />
    ) : panel === "withdrawals" ? (
      <PaymentsHistoryPanel kind="withdrawal" onBack={closePanel} />
    ) : panel === "profile" ? (
      <ProfileEditPanel
        onBack={closePanel}
        profile={{
          id: profile?.id,
          username: profile?.username,
          display_name: profile?.display_name,
          phone: profile?.phone,
          email: profile?.email,
          avatar_url: profile?.avatar_url,
          created_at: profile?.created_at,
        }}
      />
    ) : panel === "invite" ? (
      <InvitePanel
        onBack={closePanel}
        referralCode={profile?.referral_code}
        recentReferrals={recentReferrals}
      />
    ) : null;

  if (panelNode) {
    return (
      <ProtectedFinanceProvider playerId={profile?.id}>
        {/* Pinned to the viewport so the panel never adds document height —
            in flow it could still push the page taller than the screen, which
            let the whole page scroll and dragged the action bar off the nav.
            The finance sheets and bottom navigation render above it.
            The layer slides in from the right like a slide-over. */}
        <div
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 30,
            display: "flex",
            justifyContent: "center",
            paddingBottom: "calc(var(--player-nav-height) + env(safe-area-inset-bottom))",
            background: "rgba(2,5,12,0.7)",
          }}
        >
          <motion.div
            key={panel}
            initial={{ x: 48, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
            style={{
              display: "flex",
              flexDirection: "column",
              width: "100%",
              maxWidth: "var(--app-frame-width)",
              minHeight: 0,
              overflow: "hidden",
              background: T.bg,
              fontFamily: T.uiFont,
              boxShadow: "-24px 0 60px rgba(0,0,0,0.5)",
            }}
          >
            {panelNode}
          </motion.div>
        </div>
      </ProtectedFinanceProvider>
    );
  }

  const stats = [
    { label: "Total bets", value: (betSummary?.totalBets ?? 0).toLocaleString("en-PK") },
    { label: "Referrals", value: String(referralSummary?.referralCount ?? 0) },
    { label: "Earned", value: Number(referralSummary?.totalEarned ?? 0).toLocaleString("en") },
  ];
  const memberSince = profile?.created_at
    ? new Date(profile.created_at).toLocaleDateString("en-PK", { month: "short", year: "numeric" })
    : null;

  return (
    <ProtectedFinanceProvider playerId={profile?.id}>
      <div
        className="relative flex min-h-[calc(100dvh-var(--player-nav-height))] flex-col bg-bp-bg font-bp-ui text-bp-text"
        style={{ paddingBottom: "calc(1rem + env(safe-area-inset-bottom))" }}
      >
        <div className="w-full">
          <section className="relative isolate overflow-hidden border-b border-[#324255] bg-[linear-gradient(155deg,#334459,#1d2b3b_58%,#151f2b)] px-3.5 pb-3 pt-[max(0.5rem,env(safe-area-inset-top))]">
            <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 opacity-50 [background:repeating-radial-gradient(ellipse_at_108%_-48%,transparent_0_46px,#a5c3de30_47px_48px,transparent_49px_66px)]" />
            <div className="flex items-center justify-between">
              <button type="button" onClick={() => router.push("/")} aria-label="Back to lobby" className="x111-icon-button -ml-2"><ChevronLeft size={23} /></button>
              <h1 className="text-sm font-medium text-slate-200">My account</h1>
              <button type="button" onClick={() => router.push("/protected/support")} aria-label="Support" className="x111-icon-button -mr-2"><PlayerNavIcon name="support" className="size-6 text-blue-400" /></button>
            </div>
          <header className="mt-2 flex items-start gap-3.5">
            <div className="relative shrink-0">
              <div className="rounded-full bg-gradient-to-b from-white/30 to-white/5 p-px">
                {profile?.avatar_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={profile.avatar_url} alt="avatar" className="h-14 w-14 rounded-full object-cover" />
                ) : (
                  <div className="grid h-14 w-14 place-items-center rounded-full bg-[#263e5c] text-xl font-bold text-white/85">
                    {avatarLabel}
                  </div>
                )}
              </div>
              <span aria-label="Active" className="absolute bottom-0.5 right-0.5 h-3 w-3 rounded-full border-2 border-[#101925] bg-emerald-400" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[17px] font-semibold leading-tight tracking-tight">
                {profile?.display_name || profile?.username || "—"}
              </p>
              <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-white/45">
                {profile?.username && (
                  <span className="flex items-center gap-1">@{profile.username}<CopyBtn value={profile.username} label="username" /></span>
                )}
                {profile?.id && (
                  <span className="flex items-center gap-1 font-bp-mono">ID {profile.id.slice(0, 8)}<CopyBtn value={profile.id} label="player ID" /></span>
                )}
              </div>
              <WalletBalanceLine fallback={balance} />
            </div>
            <button
              onClick={() => setPanel("profile")}
              aria-label="Edit profile"
              className="x111-icon-button border border-sky-300/20 text-sky-200"
            >
              <Pencil size={14} />
            </button>
          </header>


            <div className="mt-3 grid grid-cols-4 divide-x divide-white/10 rounded-lg border border-white/10 bg-[#121d2b]/70">
              <FinanceDrawerTrigger action="withdraw" className="flex min-h-[68px] flex-col items-center justify-center gap-1 rounded-l-lg text-xs text-white hover:bg-blue-400/10">
                <PaymentActionIcon kind="withdraw" /> Withdraw
              </FinanceDrawerTrigger>
              <FinanceDrawerTrigger action="deposit" className="flex min-h-[68px] flex-col items-center justify-center gap-1 text-xs text-white hover:bg-blue-400/10">
                <span className="relative">
                  <PaymentActionIcon kind="deposit" />
                  <DepositBonusBadge className="absolute -right-4 -top-1" />
                </span>
                Deposit
              </FinanceDrawerTrigger>
              <button type="button" onClick={() => setPanel("records")} className="flex min-h-[68px] flex-col items-center justify-center gap-1 text-xs text-white hover:bg-blue-400/10">
                <FileText size={26} className="my-[3px] text-blue-400" /> Records
              </button>
              <button type="button" onClick={() => setPanel("invite")} className="flex min-h-[68px] flex-col items-center justify-center gap-1 rounded-r-lg text-xs text-white hover:bg-blue-400/10">
                <Users size={26} className="my-[3px] text-blue-400" /> Invite
              </button>
            </div>
          </section>

          <div className="space-y-3 px-3.5 pt-3">
            <section aria-label="Account overview" className="relative isolate overflow-hidden rounded-xl border border-[#3877c6] bg-[linear-gradient(125deg,#123b75,#125bc0_65%,#1874d5)] p-4">
              <div aria-hidden className="absolute inset-0 -z-10 opacity-50 [background:repeating-radial-gradient(ellipse_at_105%_180%,transparent_0_12px,#a5d9ff38_13px_14px,transparent_15px_19px)]" />
              <div className="mb-3 flex flex-wrap items-baseline justify-between gap-1">
                <h2 className="text-sm font-semibold text-white">Account overview</h2>
                {memberSince && <span className="text-[11px] text-blue-100">Member since {memberSince}</span>}
              </div>
              <div className="mb-3 grid grid-cols-3 gap-2">
                {stats.map((stat) => (
                  <div key={stat.label} className="min-w-0">
                    <p className="text-xs text-blue-100">{stat.label}</p>
                    <p className="truncate text-base font-semibold tabular-nums text-white">{stat.value}</p>
                  </div>
                ))}
              </div>
              <HealthBar health={profile?.health ?? 50} />
            </section>

          <Group title="Wallet activity">
            <Row icon={<FileText size={21} className="text-amber-300" />} label="My records" hint="Bets, details and reports" onClick={() => setPanel("records")} />
            <Row icon={<PaymentActionIcon kind="deposit" className="size-6" />} label="Deposits" hint="History and status" onClick={() => setPanel("deposits")} />
            <Row icon={<PaymentActionIcon kind="withdraw" className="size-6" />} label="Withdrawals" hint="History and status" onClick={() => setPanel("withdrawals")} />
          </Group>

          <Group title="Community">
            <Row icon={<Users size={17} />} label="Invite friends" hint="Referral code and history" onClick={() => setPanel("invite")} />
            <Row icon={<Search size={17} />} label="Search player" hint="By username or ID" onClick={() => setSearchOpen(true)} />
          </Group>

          <Group title="Account">
            <Row icon={<PlayerNavIcon name="profile" className="size-5" />} label="Edit profile" hint="Photo and personal details" onClick={() => setPanel("profile")} />
            <Row icon={<KeyRound size={17} />} label="Password" hint="Change your password" onClick={() => router.push("/auth/update-password")} />
            <Row icon={<HelpCircle size={17} />} label="Help & support" hint="FAQ and contact" onClick={() => router.push("/protected/support#faq")} />
          </Group>

          <button
            type="button"
            aria-haspopup="dialog"
            onClick={() => {
              setSignOutError(null);
              setSignOutOpen(true);
            }}
            disabled={signingOut}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl border border-white/[0.06] text-[13px] font-semibold text-rose-300/90 transition hover:border-rose-300/25 hover:bg-rose-500/[0.05] disabled:opacity-60"
          >
            <LogOut size={15} /> {signingOut ? "Signing out…" : "Sign out"}
          </button>
          </div>
        </div>
      </div>
      <ConfirmationDialog
        open={signOutOpen}
        onClose={() => setSignOutOpen(false)}
        onConfirm={handleSignOut}
        title="Sign out?"
        description="Do you want to sign out of your current account?"
        confirmLabel={signingOut ? "Signing out…" : "Sign out"}
        busy={signingOut}
        error={signOutError}
      />
      {searchOpen && <PlayerSearchModal onClose={() => setSearchOpen(false)} />}
    </ProtectedFinanceProvider>
  );
}
