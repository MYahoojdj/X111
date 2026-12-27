import { ArrowUpRight, ChevronDown, ChevronLeft, ChevronRight, CircleHelp, Mail, MessageCircle, Phone, Send } from 'lucide-react'
import { usePlayerSupportContacts } from '../lib/player-queries'

type FAQ = { q: string; a: string }
type FAQGroup = { id: string; title: string; items: FAQ[] }

const groups: FAQGroup[] = [
  { id: 'faq-money', title: 'Deposits & withdrawals', items: [
    { q: 'How do I deposit?', a: 'Open Deposit, choose an available payment method, enter an amount between PKR 2,000 and PKR 20,000, and follow the payment instructions. Attach a clear payment screenshot before submitting. Your balance is credited after the payment is reviewed.' },
    { q: "My deposit hasn't arrived — what should I do?", a: 'Check your deposit history first. If the status has not changed after you paid, contact support with the amount and transaction reference. Please do not send a second payment for the same deposit.' },
    { q: 'How do I withdraw my winnings?', a: 'Open Withdraw, select an available payment method, and enter your account number or wallet address. Add the account holder name when requested. Withdrawals are available after your account meets the deposit requirement shown in the drawer.' },
    { q: 'How long do withdrawals take?', a: 'Withdrawal requests are sent for processing after submission. You can check the current status in Withdrawal history. If a request remains pending, contact support with its reference.' },
    { q: 'What are the betting limits?', a: 'Each game displays its available bet limits before you place a bet. Withdrawal requests are PKR 500 to PKR 20,000, and withdrawals unlock after PKR 5,000 in lifetime deposits.' },
  ] },
  { id: 'faq-play', title: 'Playing', items: [
    { q: 'How are game results generated?', a: 'Game rounds and their available records are handled by the game service. Contact support with the game name and round ID if you need help looking up a result.' },
    { q: 'What games can I play?', a: 'The Home screen lists games currently available in the lobby. Availability can change as games are added or maintained.' },
  ] },
]

export function HelpCenter({ token, go }: { token: string; go: (path: string) => void }) {
  const contactsQuery = usePlayerSupportContacts(token)
  const contacts = contactsQuery.data
  const channels = contacts ? [
    { name: 'WhatsApp', value: contacts.whatsapp, href: 'https://wa.me/' + contacts.whatsapp.replace(/\D/g, ''), Icon: MessageCircle, tone: 'whatsapp' },
    { name: 'Telegram', value: contacts.telegram, href: 'https://t.me/' + contacts.telegram.replace(/^@/, ''), Icon: Send, tone: 'telegram' },
    { name: 'Phone', value: contacts.phone, href: 'tel:' + contacts.phone, Icon: Phone, tone: 'phone' },
    { name: 'Email', value: contacts.email, href: 'mailto:' + contacts.email, Icon: Mail, tone: 'email' },
  ].filter(channel => channel.value.trim()) : []

  return <>
    <header className="x111-support-header">
      <button type="button" onClick={() => go('/protected')} aria-label="Back to lobby"><ChevronLeft size={23} /></button>
      <h1>Support</h1>
      <a href="#faq" aria-label="Help center"><CircleHelp size={22} /></a>
    </header>
    <main className="x111-lobby x111-support-page">
      <section aria-labelledby="support-contact-title">
        <h2 id="support-contact-title">Contact support</h2>
        {contactsQuery.isPending ? <p className="x111-support-empty">Loading contact channels…</p> : channels.length ? (
          <ul className="x111-support-channels">
            {channels.map(({ name, value, href, Icon, tone }) => <li key={name}>
              <a href={href} {...(href.startsWith('https:') ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>
                <i className={`x111-support-icon ${tone}`}><Icon size={19} /></i>
                <span><b>{name}</b><small>{value}</small></span>
                <ArrowUpRight size={17} />
              </a>
            </li>)}
          </ul>
        ) : <p className="x111-support-empty">Contact channels are currently unavailable.</p>}
      </section>

      <section id="faq" aria-labelledby="support-faq-title" className="x111-support-faq">
        <h2 id="support-faq-title">Help center</h2>
        <nav aria-label="Help topics">
          {groups.map(group => <a key={group.id} href={`#${group.id}`}>{group.title}<ChevronRight size={13} /></a>)}
        </nav>
        {groups.map(group => <section key={group.id} id={group.id} className="x111-support-group" aria-labelledby={`${group.id}-title`}>
          <h3 id={`${group.id}-title`}>{group.title}</h3>
          <div className="x111-support-questions">
            {group.items.map(({ q, a }) => <details key={q}>
              <summary>{q}<ChevronDown size={17} /></summary>
              <p>{a}</p>
            </details>)}
          </div>
        </section>)}
      </section>
    </main>
  </>
}
