import { desc, eq, inArray, sql } from "drizzle-orm";
import { headers } from "next/headers";
import { Gift, Users } from "lucide-react";
import { ShareButton } from "./share-button";
import { createClient } from "@/lib/supabase/server";
import { db } from "@/lib/db";
import { profiles, referrals } from "@/lib/supabase/schema";
import { CopyChip } from "@/components/protected/copy-chip";
import { ProtectedFinanceProvider } from "@/components/protected/finance-drawer-provider";

export default async function InvitePage() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub as string | undefined;
  const headerStore = await headers();

  if (!userId) return null;

  const [profile, summary, latestReferrals] = await Promise.all([
    db
      .select({
        username: profiles.username,
        displayName: profiles.display_name,
        referralCode: profiles.referral_code,
      })
      .from(profiles)
      .where(eq(profiles.id, userId))
      .limit(1)
      .then((rows) => rows[0] ?? null),
    db
      .select({
        totalReferrals: sql<number>`count(*)`,
        totalEarned: sql<string>`coalesce(sum(${referrals.total_earned}), 0)`,
      })
      .from(referrals)
      .where(eq(referrals.referrer_id, userId))
      .then((rows) => rows[0]),
    db
      .select({
        referredId: referrals.referred_id,
        totalEarned: referrals.total_earned,
        status: referrals.status,
        createdAt: referrals.created_at,
      })
      .from(referrals)
      .where(eq(referrals.referrer_id, userId))
      .orderBy(desc(referrals.created_at))
      .limit(5),
  ]);

  const referredIds = latestReferrals.map((item) => item.referredId);
  const referredProfiles = referredIds.length
    ? await db
        .select({ id: profiles.id, username: profiles.username, displayName: profiles.display_name })
        .from(profiles)
        .where(inArray(profiles.id, referredIds))
    : [];

  const referredMap = new Map(referredProfiles.map((item) => [item.id, item]));
  const referralCode = profile?.referralCode ?? "--------";
  const protocol = headerStore.get("x-forwarded-proto") ?? "https";
  const host = headerStore.get("x-forwarded-host") ?? headerStore.get("host") ?? "localhost:3000";
  const inviteLink = `${protocol}://${host}/auth/sign-up?ref=${referralCode}`;

  const stats = [
    { label: "Commission", value: "5%" },
    { label: "Players", value: String(summary?.totalReferrals ?? 0) },
    { label: "Earned", value: `${Number(summary?.totalEarned ?? 0).toLocaleString("en-PK")}` },
  ];

  return (
    <ProtectedFinanceProvider>
    <div className="relative min-h-screen bg-bp-bg font-bp-ui text-bp-text">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-96 bg-[radial-gradient(ellipse_at_top,rgba(43,140,255,0.25),transparent_70%)]" />
      <div className="relative mx-auto w-full max-w-[600px] px-4 pb-32" style={{ paddingTop: "max(1.75rem, env(safe-area-inset-top))" }}>

        {/* ── Hero ── */}
        <header>
          <span className="inline-flex items-center gap-2 rounded-full border border-bp-accent/30 bg-bp-accent/10 px-3 py-1 text-[10px] font-bold uppercase tracking-[2.5px] text-bp-accent">
            <Gift className="h-3 w-3" /> Invite Program
          </span>
          <h1 className="mt-4 text-[36px] font-black leading-[1.02] tracking-tight">
            Bring players in.
            <br />
            <span className="bg-gradient-to-r from-bp-accent to-sky-300 bg-clip-text text-transparent">Keep earning.</span>
          </h1>
          <p className="mt-3 max-w-xs text-[13px] leading-relaxed text-white/50">
            Share your personal code and earn a 5% lifetime commission from every referral&apos;s activity.
          </p>
        </header>

        {/* ── Ticket ── */}
        <section className="relative mt-7 drop-shadow-[0_24px_50px_rgba(43,140,255,0.28)]">
          <div className="relative overflow-hidden rounded-[32px] border border-white/10 bg-gradient-to-br from-[#16397a] via-[#0d2250] to-bp-mid">
            <div className="pointer-events-none absolute -right-12 -top-12 h-44 w-44 rounded-full bg-bp-accent/40 blur-3xl" />
            <div className="relative px-6 pb-7 pt-6">
              <div className="flex items-center justify-between">
                <p className="text-[10px] font-bold uppercase tracking-[3px] text-white/50">Your referral code</p>
                <span className="rounded-full bg-white/10 px-3 py-1 text-[10px] font-semibold text-white/70">
                  {profile?.displayName ?? profile?.username ?? "Player"}
                </span>
              </div>
              <p className="mt-4 break-all text-center font-bp-mono text-[34px] font-black tracking-[0.22em] text-white [text-shadow:0_0_28px_rgba(43,140,255,0.8)]">
                {referralCode}
              </p>
            </div>

            {/* perforation */}
            <div className="relative h-0">
              <span className="absolute -left-4 -top-4 h-8 w-8 rounded-full bg-bp-bg" />
              <span className="absolute -right-4 -top-4 h-8 w-8 rounded-full bg-bp-bg" />
              <div className="mx-6 border-t-2 border-dashed border-white/20" />
            </div>

            <div className="relative space-y-3 px-6 pb-6 pt-6">
              <div className="truncate rounded-full border border-white/10 bg-black/25 px-4 py-2.5 text-center text-[11px] text-white/50">
                {inviteLink}
              </div>
              <div className="grid grid-cols-3 gap-2">
                <CopyChip
                  value={referralCode}
                  label="Copy code"
                  className="!rounded-full !bg-bp-accent !px-3 !py-3 !text-[13px] !font-bold !text-white shadow-[0_8px_24px_rgba(43,140,255,0.5)]"
                />
                <CopyChip
                  value={inviteLink}
                  label="Copy link"
                  className="!rounded-full !border !border-white/15 !bg-white/[0.06] !px-3 !py-3 !text-[13px] !font-bold !text-white"
                />
                <ShareButton
                  url={inviteLink}
                  text={`Join me on X111 with my code ${referralCode}`}
                  className="!px-3 !text-[13px]"
                />
              </div>
            </div>
          </div>
        </section>

        {/* ── Stats ── */}
        <section className="mt-5 flex snap-x gap-3 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {stats.map(({ label, value }) => (
            <div
              key={label}
              className="min-w-[132px] flex-1 snap-start rounded-[26px] border border-white/[0.07] bg-bp-mid px-4 py-4"
            >
              <p className="text-[9px] font-bold uppercase tracking-[2px] text-white/40">{label}</p>
              <p className="mt-2 whitespace-nowrap font-bp-mono text-lg font-black text-bp-text">{value}</p>
            </div>
          ))}
        </section>

        {/* ── How it works ── */}
        <section className="mt-10">
          <h2 className="mb-5 px-1 text-xl font-black tracking-tight">How it works</h2>
          <div className="relative">
            <div className="absolute bottom-6 left-[19px] top-6 w-px border-l-2 border-dashed border-bp-accent/30" />
            <ol className="space-y-5">
              {[
                { step: "01", title: "Share your code", text: "Send your code or invite link to players you trust." },
                { step: "02", title: "They register", text: "New users sign up using your referral code." },
                { step: "03", title: "You earn automatically", text: "Referral earnings accumulate as eligible activity is settled." },
              ].map((item) => (
                <li key={item.step} className="relative flex gap-4">
                  <span className="relative z-10 flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-bp-accent font-bp-mono text-[12px] font-black text-white shadow-[0_0_20px_rgba(43,140,255,0.55)]">
                    {item.step}
                  </span>
                  <div className="flex-1 rounded-[22px] border border-white/[0.06] bg-white/[0.03] px-4 py-3">
                    <p className="text-sm font-bold text-bp-text">{item.title}</p>
                    <p className="mt-0.5 text-xs leading-relaxed text-white/45">{item.text}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* ── Recent referrals ── */}
        <section className="mt-10">
          <h2 className="mb-4 px-1 text-xl font-black tracking-tight">Recent referrals</h2>

          {latestReferrals.length === 0 ? (
            <div className="rounded-[32px] border border-dashed border-white/[0.1] bg-white/[0.02] px-6 py-10 text-center">
              <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-bp-accent/10">
                <Users className="h-6 w-6 text-bp-accent" />
              </div>
              <p className="text-sm font-semibold text-white/50">No referrals yet</p>
              <p className="mt-1 text-xs text-white/30">
                Start sharing your code to unlock commission earnings
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {latestReferrals.map((item) => {
                const ref = referredMap.get(item.referredId);
                const name = ref?.displayName ?? ref?.username ?? "New player";
                return (
                  <div
                    key={item.referredId}
                    className="flex items-center gap-3 rounded-full border border-white/[0.06] bg-bp-mid py-2 pl-2 pr-5"
                  >
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-bp-accent/15 text-sm font-black text-bp-accent">
                      {name.charAt(0).toUpperCase()}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-bp-text">{name}</p>
                      <p className="text-[10px] text-white/35">
                        Joined {new Date(item.createdAt).toLocaleDateString()}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-bp-mono text-sm font-bold text-bp-accent">
                        {Number(item.totalEarned).toLocaleString("en-PK")}
                      </p>
                      <p className="text-[9px] uppercase tracking-[1.5px] text-white/35">{item.status}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

      </div>
    </div>
    </ProtectedFinanceProvider>
  );
}
