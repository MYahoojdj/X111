import Image from "next/image";
import Link from "next/link";
import { ChevronDown, ChevronRight, Crown, Gift, UsersRound } from "lucide-react";
import { ProtectedFinanceProvider } from "@/components/protected/finance-drawer-provider";
import { PlayerPageHeader } from "@/components/protected/player-page-header";
import { DailyReward } from "@/components/promotions/daily-reward";
import { BRAND_ASSETS } from "@/lib/brand";

const promos = [
  {
    tag: "Welcome Boost",
    title: "100% first deposit bonus",
    value: "Up to 10,000",
    detail: "Fund your account for the first time and get an instant top-up to start stronger.",
    image: "promo-banner-welcome.png",
  },
  {
    tag: "Weekend Heat",
    title: "Reload on Friday night",
    value: "25% extra balance",
    detail: "Eligible reload players receive an extra boost during high-traffic weekend sessions.",
    image: "promo-banner-deposit.png",
  },
  {
    tag: "VIP Lane",
    title: "Private cashback tiers",
    value: "Up to 12% weekly",
    detail: "High-volume players unlock a more generous cashback ladder and faster support handling.",
    image: "promo-modal-vip.png",
  },
];

const tiers = [
  { name: "Gold", perk: "Priority promo access", target: "Casual grinders", color: "text-amber-300" },
  { name: "Platinum", perk: "Bigger weekly cashback", target: "Consistent players", color: "text-slate-200" },
  { name: "Diamond", perk: "VIP gifts and tailored boosts", target: "Top-volume accounts", color: "text-sky-300" },
];

const terms = [
  "Bonuses may have wagering or game eligibility requirements before withdrawal.",
  "Promotions can vary by account history, deposit method, and abuse checks.",
  "VIP qualification is reviewed automatically using activity and risk rules.",
];

export default function OffersPage() {
  return (
    <ProtectedFinanceProvider>
      <PlayerPageHeader
        title="Promotions"
        action={<Link href="/protected/invite" aria-label="Invite friends" className="x111-icon-button size-10 text-bp-accent"><UsersRound aria-hidden size={22} /></Link>}
      />

      <main className="x111-lobby min-h-[calc(100dvh-3.5rem)] pb-[calc(var(--player-nav-height)+env(safe-area-inset-bottom)+1rem)] font-bp-ui text-bp-text">
        <nav aria-label="Promotion sections" className="grid grid-cols-3 divide-x divide-[#2b3a4e] border-b border-[#2b3a4e] bg-[#151f2e] text-sm">
          <a href="#offers" className="grid min-h-11 place-items-center px-1 hover:bg-white/5">Offers</a>
          <a href="#vip" className="grid min-h-11 place-items-center px-1 hover:bg-white/5">VIP tiers</a>
          <a href="#terms" className="grid min-h-11 place-items-center px-1 hover:bg-white/5">Terms</a>
        </nav>

        <div className="space-y-5 px-3 pt-3">
          <section id="offers" aria-labelledby="offers-heading" className="scroll-mt-[4.25rem]">
            <h2 id="offers-heading" className="sr-only">Offers</h2>
            <div className="space-y-2.5">
              <DailyReward />
              {promos.map(({ tag, title, value, detail, image }, index) => (
                <details key={title} className="group overflow-hidden rounded-lg border border-[#2b3a4e] bg-bp-mid">
                  <summary className="relative isolate flex min-h-[6.75rem] cursor-pointer list-none items-end gap-2 overflow-hidden bg-[#0d1726] px-3 py-2.5 focus-visible:outline focus-visible:-outline-offset-2 focus-visible:outline-bp-accent [&::-webkit-details-marker]:hidden">
                    <span aria-hidden className={`absolute inset-y-0 right-0 -z-10 ${index === 2 ? "w-1/2" : "w-full"}`}>
                      <Image src={`/brand/promotions/${image}`} alt="" fill sizes="(min-width: 486px) 462px, calc(100vw - 24px)" unoptimized className={`object-cover ${index === 2 ? "object-center" : "object-right"}`} />
                    </span>
                    <span aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-r from-[#0a1424] via-[#0a1424]/90 to-[#0a1424]/5" />
                    <span className="min-w-0 flex-1">
                      <span className="block text-xs font-medium text-slate-300">{tag}</span>
                      <span className="mt-0.5 block text-[17px] font-semibold leading-tight text-white">{title}</span>
                      <span className="mt-0.5 block text-sm font-semibold text-sky-200">{value}</span>
                    </span>
                    <ChevronDown aria-hidden size={17} className="shrink-0 rounded-sm bg-[#101925]/90 text-slate-200 group-open:rotate-180" />
                  </summary>
                  <p className="border-t border-[#2b3a4e] px-3 py-2.5 text-sm leading-6 text-slate-300">{detail}</p>
                </details>
              ))}
            </div>
          </section>

          <Link href="/protected/invite" className="flex min-h-14 items-center gap-2 rounded-lg border border-[#2b3a4e] bg-bp-mid px-3 text-sm font-semibold hover:bg-[#192638]">
            <Image src={`${BRAND_ASSETS}/promo-gift.webp`} alt="" width={38} height={38} unoptimized className="size-[38px] object-contain" />
            <span className="flex-1">Invite friends</span>
            <ChevronRight aria-hidden size={18} className="text-bp-accent" />
          </Link>

          <section id="vip" aria-labelledby="vip-heading" className="scroll-mt-[4.25rem]">
            <h2 id="vip-heading" className="mb-2 flex items-center gap-1.5 text-base font-semibold"><Crown aria-hidden size={18} className="text-amber-300" /> VIP tiers</h2>
            <ul className="divide-y divide-[#2b3a4e] overflow-hidden rounded-lg border border-[#2b3a4e] bg-bp-mid">
              {tiers.map(({ name, perk, target, color }) => (
                <li key={name} className="flex items-center gap-3 px-3 py-2.5">
                  <Crown aria-hidden size={20} className={`shrink-0 ${color}`} />
                  <div>
                    <p className="text-sm font-semibold">{name} <span className="text-xs font-normal text-slate-400">· {target}</span></p>
                    <p className="text-xs text-slate-300">{perk}</p>
                  </div>
                </li>
              ))}
            </ul>
          </section>

          <section id="terms" aria-labelledby="terms-heading" className="scroll-mt-[4.25rem]">
            <h2 id="terms-heading" className="mb-2 flex items-center gap-1.5 text-base font-semibold"><Gift aria-hidden size={17} className="text-bp-accent" /> Promotion terms</h2>
            <ul className="list-disc space-y-1.5 rounded-lg border border-[#2b3a4e] bg-bp-mid py-3 pl-8 pr-3 text-sm leading-6 text-slate-300">
              {terms.map((term) => <li key={term}>{term}</li>)}
            </ul>
          </section>
        </div>
      </main>
    </ProtectedFinanceProvider>
  );
}
