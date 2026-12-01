import { ArrowUpRight, ChevronRight, CircleHelp, Mail, MessageCircle, Phone, Send } from "lucide-react";
import { PlayerPageHeader } from "@/components/protected/player-page-header";
import { ProtectedFinanceProvider } from "@/components/protected/finance-drawer-provider";
import { getSupportContacts } from "@/lib/actions/platform-settings";
import { supportChannelLink, type SupportChannel } from "@/lib/support-contacts";
import { MAX_CRYPTO_DEPOSIT, MIN_CRYPTO_DEPOSIT } from "@/lib/crypto-deposits";
import {
  MIN_DEPOSIT,
  MAX_DEPOSIT,
  MIN_WITHDRAWAL,
  MAX_WITHDRAWAL,
  MIN_BET,
  MAX_BET,
  WITHDRAW_MIN_TOTAL_DEPOSIT,
  fmtPkr,
} from "@/lib/finance-limits";
import { FAQItem } from "./faq-item";

/** Display order and look of each channel. Admins fill the values in under Settings. */
const CHANNELS: { key: SupportChannel; icon: typeof Mail; title: string; tone: string }[] = [
  { key: "whatsapp", icon: MessageCircle, title: "WhatsApp", tone: "bg-emerald-500/15 text-emerald-300" },
  { key: "telegram", icon: Send, title: "Telegram", tone: "bg-sky-500/15 text-sky-300" },
  { key: "phone", icon: Phone, title: "Phone", tone: "bg-blue-500/15 text-blue-300" },
  { key: "email", icon: Mail, title: "Email", tone: "bg-violet-500/15 text-violet-300" },
];

const FAQ_ITEMS = [
  {
    q: "How do I deposit?",
    a: `For JazzCash or Easypaisa, enter ${fmtPkr(MIN_DEPOSIT)} to ${fmtPkr(MAX_DEPOSIT)}, send the payment and attach a screenshot. Crypto deposits start at ${MIN_CRYPTO_DEPOSIT} USDT and are capped at ${fmtPkr(MAX_CRYPTO_DEPOSIT)} before bonus. Send the exact quoted amount on the selected network and submit the transaction hash. The deposit is added to your balance after approval.`,
  },
  {
    q: "My deposit hasn't arrived — what should I do?",
    a: "Deposits normally credit within a few minutes of the payment clearing. If it's been longer, contact support with the amount and your transaction ID (TID) and we'll trace it. Please don't send a second payment for the same deposit.",
  },
  {
    q: "How do I withdraw my winnings?",
    a: `Tap Withdraw, choose JazzCash or Easypaisa, then enter your account number and the account holder's name exactly as it's registered on that wallet. A mismatched name is the most common reason a payout is rejected. Each request can be between ${fmtPkr(MIN_WITHDRAWAL)} and ${fmtPkr(MAX_WITHDRAWAL)}.`,
  },
  {
    q: "How long do withdrawals take?",
    a: "Payouts are sent automatically and usually land in your wallet within a few minutes. If a request needs a manual check it can take up to 24 hours. If a payout fails, the amount goes straight back to your balance.",
  },
  {
    q: "What are the betting limits?",
    a: `Every game takes bets from ${fmtPkr(MIN_BET)} up to ${fmtPkr(MAX_BET)} per round.`,
  },
  {
    q: "How are game results generated?",
    a: "Each round is generated from a server seed, a client seed and a round number. The seed's hash is recorded alongside the result at the moment the round is settled, so any round can be reproduced from our records afterwards. Send support a round ID if you'd like a result looked up.",
  },
  {
    q: "What games can I play?",
    a: "The Home screen lists everything that's live right now — Aviator, Mines, Dice 3D, Dragon Tower, Plinko, Keno, Limbo, Hi-Lo, Coin Flip, Andar Bahar, Dragon vs Tiger, Jhandi Munda, Colour Prediction and Nex Slots. New games are added regularly.",
  },
];

export default async function SupportPage() {
  const contacts = await getSupportContacts();
  const channels = CHANNELS.filter(({ key }) => contacts[key]).map((channel) => ({
    ...channel,
    ...supportChannelLink(channel.key, contacts[channel.key]),
  }));
  const faqGroups = [
    { id: "faq-money", label: "Deposits & withdrawals", items: FAQ_ITEMS.slice(0, 5) },
    { id: "faq-play", label: "Playing", items: FAQ_ITEMS.slice(5) },
  ];

  return (
    <ProtectedFinanceProvider>
      <PlayerPageHeader
        title="Support"
        action={<a href="#faq" aria-label="Help center" className="x111-icon-button size-10 text-bp-accent"><CircleHelp aria-hidden size={22} /></a>}
      />

      <main className="x111-lobby min-h-[calc(100dvh-3.5rem)] space-y-5 px-3 pt-3 pb-[calc(var(--player-nav-height)+env(safe-area-inset-bottom)+1rem)] font-bp-ui text-bp-text">
        <section aria-labelledby="contact-heading">
          <h2 id="contact-heading" className="mb-2 text-base font-semibold">Contact support</h2>
          {channels.length ? (
            <ul className="divide-y divide-[#2b3a4e] overflow-hidden rounded-lg border border-[#2b3a4e] bg-bp-mid">
              {channels.map(({ key, icon: Icon, title, tone, display, href }) => (
                <li key={key}>
                  <a
                    href={href}
                    {...(href.startsWith("https://") ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                    className="flex min-h-[3.75rem] items-center gap-3 px-3 py-2 text-left hover:bg-white/5 focus-visible:outline focus-visible:-outline-offset-2 focus-visible:outline-bp-accent"
                  >
                    <span aria-hidden className={`grid size-9 shrink-0 place-items-center rounded-lg ${tone}`}><Icon size={20} /></span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold">{title}</span>
                      <span className="block break-words text-xs text-slate-400">{display}</span>
                    </span>
                    <ArrowUpRight aria-hidden size={17} className="shrink-0 text-bp-accent" />
                  </a>
                </li>
              ))}
            </ul>
          ) : (
            <p className="rounded-lg border border-[#2b3a4e] bg-bp-mid px-3 py-3 text-sm text-slate-400">Contact channels are currently unavailable.</p>
          )}
        </section>

        <section id="faq" aria-labelledby="faq-heading" className="scroll-mt-[4.25rem]">
          <h2 id="faq-heading" className="mb-2 text-base font-semibold">Help center</h2>
          <nav aria-label="Help topics" className="mb-3 flex flex-wrap gap-2">
            {faqGroups.map(({ id, label }) => (
              <a key={id} href={`#${id}`} className="x111-secondary inline-flex min-h-9 items-center gap-1 px-2.5 text-xs font-medium">
                {label}
                <ChevronRight aria-hidden size={13} />
              </a>
            ))}
          </nav>
          <div className="space-y-4">
            {faqGroups.map(({ id, label, items }) => (
              <div key={id} id={id} className="scroll-mt-[4.25rem]">
                <h3 className="mb-1.5 text-sm font-medium text-slate-400">{label}</h3>
                <div className="divide-y divide-[#2b3a4e] overflow-hidden rounded-lg border border-[#2b3a4e]">
                  {items.map(({ q, a }) => <FAQItem key={q} q={q} a={a} />)}
                </div>
              </div>
            ))}
          </div>
        </section>
      </main>
    </ProtectedFinanceProvider>
  );
}
