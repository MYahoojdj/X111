import { useState, type FormEvent } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { apiRequest } from '../lib/api/client'
import { updateMyProfile, type Profile, type WalletRecords, type WalletSummary } from '../lib/api/profile-wallet'
import { playerPost, type Promotion } from '../lib/api/player'
import { playerQueryKeys, usePlayerDepositMethods, usePlayerProfile, usePlayerReferrals, usePlayerSupportContacts, usePlayerWalletRecords, usePlayerWithdrawalMethods } from '../lib/player-queries'
import { AtSign, ArrowLeft, Calendar, Camera, ChevronDown, ChevronRight, Crown, Gift, Mail, Phone, User, UsersRound } from 'lucide-react'
import { DailySpinWidget } from './DailySpinWidget'
import { DailyRewardButton } from './DailyReward'

const errorText = (e: unknown) => e instanceof Error ? e.message : 'Something went wrong.'
function Heading({ eyebrow, title, description }: { eyebrow: string; title: string; description: string }) {
  return <div className="page-heading"><span className="eyebrow">{eyebrow}</span><h1>{title}</h1><p className="subtle">{description}</p></div>
}
function Notice({ text }: { text: string }) {
  return text ? <p className="notice" role="status">{text}</p> : null
}
export function Records({ records, currency, initialTab = 'transactions' }: { records: WalletRecords; currency: string; initialTab?: 'transactions' | 'deposits' | 'withdrawals' | 'bets' }) {
  const [tab, setTab] = useState<'transactions' | 'deposits' | 'withdrawals' | 'bets'>(initialTab)
  const rows = tab === 'transactions' ? records.transactions.map(r => ({ id: r.id, label: r.type, amount: r.amount, status: 'Completed', date: r.created_at }))
    : tab === 'bets' ? records.bets.map(r => ({ id: r.id, label: r.game_type, amount: r.amount, status: r.status, date: r.created_at }))
    : tab === 'deposits' ? records.deposits.map(r => ({ id: r.id, label: r.gateway || 'Deposit', amount: r.amount, status: r.status, date: r.created_at }))
    : records.withdrawals.map(r => ({ id: r.id, label: r.method, amount: r.amount, status: r.status, date: r.created_at }))
  return <section className="panel"><h2>Activity history</h2><div className="tabs">{(['transactions','deposits','withdrawals','bets'] as const).map(t => <button key={t} className={tab === t ? 'selected' : ''} onClick={() => setTab(t)}>{t}</button>)}</div>
    {rows.length ? <div className="table-wrap"><table><thead><tr><th>Activity</th><th>Amount</th><th>Status</th><th>Date</th></tr></thead><tbody>{rows.map(r => <tr key={r.id}><td>{r.label}</td><td>{currency} {r.amount}</td><td><span className="status-tag">{r.status}</span></td><td>{new Date(r.date).toLocaleString()}</td></tr>)}</tbody></table></div> : <p className="subtle">No activity yet.</p>}
  </section>
}
export function WalletPage({ token, wallet, refresh, initialTab = 'deposit', compact = false }: { token: string; wallet: WalletSummary | null; refresh: () => Promise<void>; initialTab?: 'deposit' | 'withdraw'; compact?: boolean }) {
  const queryClient = useQueryClient()
  const [tab, setTab] = useState<'deposit' | 'withdraw'>(initialTab)
  const [selectedValue, setSelected] = useState('')
  const [proof, setProof] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [receipt, setReceipt] = useState<{ kind: string; id: string } | null>(null)
  const depositsQuery = usePlayerDepositMethods(token)
  const withdrawalsQuery = usePlayerWithdrawalMethods(token)
  const recordsQuery = usePlayerWalletRecords(token, !compact)
  const deposits = depositsQuery.data
  const withdrawals = withdrawalsQuery.data
  const records = recordsQuery.data
  const selected = tab === 'deposit'
    ? (deposits?.accounts.some(account => account.id === selectedValue) ? selectedValue : deposits?.accounts[0]?.id ?? '')
    : (withdrawals?.methods.some(method => method.gateway === selectedValue) ? selectedValue : withdrawals?.methods[0]?.gateway ?? '')
  const queryError = depositsQuery.error ?? withdrawalsQuery.error ?? recordsQuery.error
  function switchTab(t: 'deposit' | 'withdraw') {
    setTab(t); setNotice(''); setProof(''); setReceipt(null)
    setSelected(t === 'deposit' ? deposits?.accounts[0]?.id ?? '' : withdrawals?.methods[0]?.gateway ?? '')
  }
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); if (busy) return
    const form = e.currentTarget
    const data = new FormData(form)
    setBusy(true); setNotice(''); setReceipt(null)
    try {
      if (tab === 'deposit') {
        const account = deposits?.accounts.find(a => a.id === selected)
        if (!account) throw new Error('Select an available deposit account.')
        const result = await playerPost<{ depositId: string; status: string }>('/deposits/initiate', token, {
          gateway: account.gateway, accountId: account.id, amount: String(data.get('amount')), proof, senderRef: String(data.get('senderRef') ?? ''),
        })
        setReceipt({ kind: 'deposits', id: result.depositId }); setNotice('Deposit submitted: ' + result.status)
      } else {
        const result = await playerPost<{ withdrawalId: string; status: string }>('/withdrawals/initiate', token, {
          method: selected, amount: String(data.get('amount')), destination: String(data.get('destination')),
        })
        setReceipt({ kind: 'withdrawals', id: result.withdrawalId }); setNotice('Withdrawal submitted: ' + result.status)
      }
      form.reset(); setProof('')
      await refresh()
      await queryClient.invalidateQueries({ queryKey: playerQueryKeys.walletRecords })
    } catch (err) { setNotice(errorText(err)) } finally { setBusy(false) }
  }
  async function checkStatus() {
    if (!receipt) return
    try {
      const status = await apiRequest<{ status: string }>( '/' + receipt.kind + '/status/' + receipt.id, { sessionToken: token })
      setNotice('Current status: ' + status.status)
    } catch (e) { setNotice(errorText(e)) }
  }
  return <>{!compact && <Heading eyebrow="PLAYER WALLET" title="Wallet" description="Manage funds and review your account activity." />}
    <div className="wallet-banner"><span>Available balance</span><strong>{wallet?.currency ?? 'PKR'} {wallet?.balance ?? '—'}</strong>
      {wallet && !wallet.canWithdraw && <small>Withdrawal unlock requirement remaining: {wallet.currency} {wallet.depositsNeededToUnlock}</small>}</div>
    <section className="panel"><div className="tabs">{(['deposit','withdraw'] as const).map(t => <button key={t} className={tab === t ? 'selected' : ''} onClick={() => switchTab(t)}>{t === 'deposit' ? 'Deposit' : 'Withdraw'}</button>)}</div>
      <form className="stack-form form-width" onSubmit={submit}>
        <label>{tab === 'deposit' ? 'Deposit account' : 'Withdrawal method'}<select value={selected} onChange={e => setSelected(e.target.value)} required>
          <option value="" disabled>Select a method</option>
          {tab === 'deposit' ? deposits?.accounts.map(a => <option key={a.id} value={a.id}>{a.label} · {a.gateway}</option>) : withdrawals?.methods.map(m => <option key={m.gateway} value={m.gateway}>{m.gateway}</option>)}
        </select></label>
        <label>Amount (PKR)<input name="amount" type="number" min={tab === 'deposit' ? 2000 : 500} max={20000} step="0.01" required /></label>
        {tab === 'deposit' ? <>
          <label>Payment screenshot<input type="file" accept="image/*" required onChange={e => {
            const file = e.target.files?.[0]; setProof('')
            if (!file) return
            if (file.size > 2200000) { e.target.value = ''; setNotice('Choose an image smaller than 2.2 MB.'); return }
            const reader = new FileReader(); reader.onload = () => setProof(String(reader.result)); reader.onerror = () => setNotice('Unable to read image.'); reader.readAsDataURL(file)
          }} /></label>
          <label>Sender reference (optional)<input name="senderRef" /></label>
        </> : <label>Destination<input name="destination" required /></label>}
        <button className="primary" disabled={busy || !selected || (tab === 'deposit' && !proof)}>{busy ? 'Submitting…' : 'Submit ' + tab}</button>
      </form><Notice text={notice || (queryError ? errorText(queryError) : '')} />{receipt && <button className="secondary" onClick={() => void checkStatus()}>Check status</button>}
    </section>
    {!compact && records && <Records records={records} currency={wallet?.currency ?? 'PKR'} />}
  </>
}
export function AccountPage({ token, profile: initialProfile, onProfile, onBack }: { token: string; profile: Profile | null; onProfile: (p: Profile) => void; onBack: () => void }) {
  const profileQuery = usePlayerProfile(token)
  const profile = initialProfile ?? profileQuery.data ?? null
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [avatar, setAvatar] = useState<string | undefined>()
  const photo = avatar ?? profile?.avatarUrl ?? ''
  async function pickPhoto(file?: File) {
    if (!file) return
    try {
      const image = await createImageBitmap(file)
      const scale = Math.min(1, 256 / Math.max(image.width, image.height))
      const canvas = document.createElement('canvas'); canvas.width = Math.max(1, Math.round(image.width * scale)); canvas.height = Math.max(1, Math.round(image.height * scale))
      const ctx = canvas.getContext('2d'); if (!ctx) throw new Error('Image processing is unavailable.')
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height); image.close()
      let result = canvas.toDataURL('image/jpeg', 0.8)
      if (result.length > 153600) result = canvas.toDataURL('image/jpeg', 0.5)
      if (result.length > 153600) throw new Error('Choose a smaller image.')
      setAvatar(result); setNotice('')
    } catch { setNotice('Could not process image. Try a different file.') }
  }
  const profileError = profileQuery.error ? errorText(profileQuery.error) : ''
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); setBusy(true); setNotice('')
    const f = new FormData(e.currentTarget)
    try {
      const p = await updateMyProfile(token, { username: String(f.get('username')), displayName: String(f.get('displayName')), phone: String(f.get('phone')), avatarUrl: photo })
      onProfile(p); setNotice('Profile updated.')
    } catch (err) { setNotice(errorText(err)) } finally { setBusy(false) }
  }
  return <><div className="edit-profile"><header><h1>Edit profile</h1><p>Photo, nickname and contact</p></header>
    {profile && <form onSubmit={submit}>
      <div className="edit-profile-scroll">
        <div className="edit-avatar"><label className="avatar-picker">{photo ? <img src={photo} alt="Profile photo" /> : (profile.displayName || profile.username || '?')[0].toUpperCase()}<Camera size={15} /><input type="file" accept="image/*" onChange={e => { void pickPhoto(e.target.files?.[0]); e.target.value = '' }} /></label>
          <strong>{profile.displayName || profile.username || 'Set nickname'}</strong>
          {profile.email && <p className="edit-avatar-email">{profile.email}</p>}
          <small>{photo ? 'TAP TO CHANGE PHOTO' : 'TAP TO UPLOAD PHOTO'}</small>{photo && <button type="button" onClick={() => setAvatar('')}>Remove photo</button>}</div>
        <section><h2>Account details</h2>
          <label><span className="edit-field-label">Username <small>3–20 chars</small></span><span className="edit-field-input"><AtSign size={14} /><input name="username" defaultValue={profile.username ?? ''} /></span></label>
          <label><span className="edit-field-label">Display name <small>Shown to other players</small></span><span className="edit-field-input"><User size={14} /><input name="displayName" defaultValue={profile.displayName ?? ''} /></span></label>
          <label><span className="edit-field-label">Phone <small>Required for withdrawals</small></span><span className="edit-field-input"><Phone size={14} /><input name="phone" type="tel" defaultValue={profile.phone ?? ''} placeholder="e.g. +92 300 1234567" /></span></label>
        </section><section><h2>Account info</h2>{profile.email && <p><Mail size={15} /> Email <span>{profile.email}</span></p>}<p><Calendar size={15} /> Sign up date <span>{new Date(profile.createdAt).toLocaleDateString('en-GB')}</span></p><p><Mail size={15} /> Status <span>{profile.kycStatus}</span></p></section>
        <Notice text={notice || profileError} />
      </div>
      <div className="edit-profile-actions">
        <button type="button" className="edit-profile-back" onClick={onBack}>Back</button>
        <button type="submit" className="violet-btn" disabled={busy}>{busy ? 'Saving…' : 'Save changes'}</button>
      </div>
    </form>}</div>
    {!profile && <Notice text={profileError || 'Loading profile…'} />}
  </>
}
export function SpinPage({ token, onBalance, onDeposit }: { token: string; onBalance: () => Promise<void>; onDeposit: () => void }) {
  return <section className="daily-spin-page">
    <Heading eyebrow="DAILY REWARDS" title="Daily spin" description="Check your eligibility and claim your daily reward." />
    <DailySpinWidget token={token} onBalance={onBalance} onDeposit={onDeposit} />
  </section>
}
export function PromotionsPage({ promotions, token, onWallet, onDeposit, onLogin, onBalance }: { promotions: Promotion[]; token?: string; onWallet: () => void; onDeposit: () => void; onLogin: () => void; onBalance?: () => Promise<void> }) {
  const featured = [
    { tag: 'Welcome Boost', title: '100% first deposit bonus', value: 'Up to 10,000', image: 'promo-banner-welcome.png' },
    { tag: 'Weekend Heat', title: 'Reload on Friday night', value: '25% extra balance', image: 'promo-banner-deposit.png' },
    { tag: 'VIP Lane', title: 'Private cashback tiers', value: 'Up to 12% weekly', image: 'promo-modal-vip.png' },
  ]
  const vip = [
    { name: 'Gold', perk: 'Priority promo access', target: 'Casual grinders', color: '#fcd34d' },
    { name: 'Platinum', perk: 'Bigger weekly cashback', target: 'Consistent players', color: '#e2e8f0' },
    { name: 'Diamond', perk: 'VIP gifts and tailored boosts', target: 'Top-volume accounts', color: '#7dd3fc' },
  ]
  return <>
    <header className="offers-titlebar"><a href="/protected" aria-label="Back to lobby"><ArrowLeft size={22} /></a><strong>Promotions</strong><a href="/protected/invite" aria-label="Invite friends"><UsersRound size={22} /></a></header>
    <nav className="offers-tabs" aria-label="Promotion sections"><a href="#offers">Offers</a><a href="#vip">VIP tiers</a><a href="#terms">Terms</a></nav>
    <main className="offers-content">
      <section id="offers" className="offers-list" aria-label="Offers">
        <DailyRewardButton token={token} onLogin={onLogin} onDeposit={onDeposit} onBalance={onBalance} />
        {featured.map((offer, i) => <details className="offer-banner" key={offer.tag}>
          <summary><img src={`/brand/promotions/${offer.image}`} alt="" /><span className="offer-copy"><small>{offer.tag}</small><strong>{offer.title}</strong><b>{offer.value}</b></span><i aria-hidden="true"><ChevronDown size={15} /></i></summary>
          <p>{['Fund your account for the first time and get an instant top-up to start stronger.', 'Eligible reload players receive an extra boost during high-traffic weekend sessions.', 'High-volume players unlock a more generous cashback ladder and faster support handling.'][i]}</p>
        </details>)}
        {promotions.map(p => <article className="offer-banner api-offer" key={p.id}>
          {p.image_url && <img src={p.image_url} alt="" />}<small>Promotion</small><strong>{p.title}</strong><b>{p.description}</b><p>{p.content}</p>
          {p.cta_action === 'deposit' && <button className="violet-btn" onClick={onWallet}>{p.cta_label || 'Open wallet'}</button>}
        </article>)}
      </section>
      <a className="offers-invite" href="/protected/invite"><img src="/brand/x111/promo-gift.webp" alt="" /><strong>Invite friends</strong><ChevronRight size={18} aria-hidden="true" /></a>
      <section id="vip" className="offers-vip"><h2><Crown size={18} /> VIP tiers</h2><ul>{vip.map(t => <li key={t.name}><Crown size={20} style={{ color: t.color }} /><span><strong>{t.name} <small>· {t.target}</small></strong><em>{t.perk}</em></span></li>)}</ul></section>
      <section id="terms" className="offers-terms"><h2><Gift size={17} /> Promotion terms</h2><ul><li>Bonuses may have wagering or game eligibility requirements before withdrawal.</li><li>Promotions can vary by account history, deposit method, and abuse checks.</li><li>VIP qualification is reviewed automatically using activity and risk rules.</li></ul></section>
    </main>
  </>
}
export function ReferralPage({ token }: { token: string }) {
  const referralsQuery = usePlayerReferrals(token)
  const data = referralsQuery.data
  const [notice, setNotice] = useState('')
  async function copy() {
    if (!data) return
    try { await navigator.clipboard.writeText(data.code); setNotice('Referral code copied.') } catch { setNotice('Copy the code shown above.') }
  }
  return <><Heading eyebrow="INVITE PROGRAM" title="Referrals" description="View your referral code and earnings." />
    {data && <><section className="panel"><h2>Your code</h2><div className="inline-row"><strong className="code">{data.code}</strong><button className="secondary" onClick={() => void copy()}>Copy code</button></div>
      <div className="stats"><div><small>Referred</small><strong>{data.summary.total}</strong></div><div><small>Active</small><strong>{data.summary.active}</strong></div><div><small>Earned</small><strong>PKR {data.summary.earned}</strong></div></div>
    </section><section className="panel"><h2>Referred players</h2>{data.referrals.length ? data.referrals.map(r => <div className="list-row" key={r.id}><span>{r.username || 'Player'}</span><span>{r.status} · PKR {r.total_earned}</span></div>) : <p className="subtle">No referrals yet.</p>}</section></>}
    <Notice text={notice || (referralsQuery.error ? errorText(referralsQuery.error) : '')} /></>
}
export function SupportPage({ token }: { token: string }) {
  const contactsQuery = usePlayerSupportContacts(token)
  const contacts = contactsQuery.data
  const links = contacts ? [
    { name: 'WhatsApp', value: contacts.whatsapp, href: 'https://wa.me/' + contacts.whatsapp.replace(/\D/g,'') },
    { name: 'Telegram', value: contacts.telegram, href: 'https://t.me/' + contacts.telegram },
    { name: 'Phone', value: contacts.phone, href: 'tel:' + contacts.phone },
    { name: 'Email', value: contacts.email, href: 'mailto:' + contacts.email },
  ].filter(l => l.value) : []
  return <><Heading eyebrow="HELP CENTER" title="Support" description="Contact the platform support team." />
    <section className="panel"><h2>Contact options</h2>{links.map(l => <a className="list-row" href={l.href} key={l.name} target="_blank" rel="noreferrer"><strong>{l.name}</strong><span>{l.value}</span></a>)}
    {contacts && !links.length && <p className="subtle">Contact details have not been configured.</p>}<Notice text={contactsQuery.error ? errorText(contactsQuery.error) : ''} /></section></>
}
