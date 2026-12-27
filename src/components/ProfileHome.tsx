import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { Check, ChevronLeft, ChevronRight, CircleHelp, Copy, FileText, Heart, KeyRound, LogOut, Pencil, RefreshCw, Search, Users } from 'lucide-react'
import type { Profile, WalletSummary } from '../lib/api/profile-wallet'
import { usePlayerReferrals, usePlayerWalletRecords } from '../lib/player-queries'
import { PlayerNavIcon } from './PlayerNavIcon'

function paymentIcon(kind: 'deposit' | 'withdraw') {
  return kind === 'deposit'
    ? <img className="profile-payment-icon" src="/brand/x111/profile-deposit.avif" alt="" />
    : <span aria-hidden className="profile-payment-withdraw" />
}

export function ProfileHome({ token, profile, wallet, walletRefreshing, go, logout, onBalance }: {
  token: string; profile: Profile | null; wallet: WalletSummary | null; walletRefreshing: boolean; go: (path: string) => void; logout: () => Promise<void>; onBalance?: () => Promise<void>
}) {
  const records = usePlayerWalletRecords(token)
  const referrals = usePlayerReferrals(token)
  const [copied, setCopied] = useState('')
  const [signingOut, setSigningOut] = useState(false)
  const [signOutOpen, setSignOutOpen] = useState(false)
  const dialogRef = useRef<HTMLDialogElement>(null)
  const cancelButtonRef = useRef<HTMLButtonElement>(null)
  const titleId = useId()
  const descriptionId = useId()

  useEffect(() => {
    const dialog = dialogRef.current
    if (!signOutOpen || !dialog) return
    const previousFocus = document.activeElement
    dialog.showModal()
    cancelButtonRef.current?.focus({ preventScroll: true })
    return () => {
      dialog.close()
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus({ preventScroll: true })
    }
  }, [signOutOpen])

  function closeSignOut() {
    if (!signingOut) setSignOutOpen(false)
  }

  function refreshBalance() {
    if (!onBalance || walletRefreshing) return
    void onBalance().catch(() => {})
  }

  async function signOut() {
    setSigningOut(true)
    try { await logout() } finally { setSigningOut(false) }
  }
  async function copy(value: string) {
    try { await navigator.clipboard.writeText(value); setCopied(value); window.setTimeout(() => setCopied(''), 1500) } catch { /* Clipboard may be unavailable. */ }
  }
  function copyButton(value: string, label: string) {
    return <button className="copy-mini" aria-label={copied === value ? `${label} copied` : `Copy ${label}`} onClick={event => { event.stopPropagation(); void copy(value) }}>{copied === value ? <Check size={11} /> : <Copy size={11} />}</button>
  }
  function row(icon: ReactNode, title: string, hint: string, path: string) {
    return <button className="profile-row" onClick={() => go(path)}><span className="row-icon">{icon}</span><span className="row-copy"><strong>{title}</strong><small>{hint}</small></span><ChevronRight size={16} /></button>
  }
  const health = Math.max(0, Math.min(100, profile?.health ?? 50))
  const healthColor = health > 20 ? '#5eead4' : '#fb7185'
  const since = profile?.createdAt ? new Date(profile.createdAt).toLocaleDateString('en-PK', { month: 'short', year: 'numeric' }) : ''
  const name = profile?.displayName || profile?.username || 'Player'
  const balance = wallet ? Number(wallet.balance).toLocaleString('en-PK', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '—'
  const stats = [
    ['Total bets', (records.data?.bets.length ?? 0).toLocaleString('en-PK')],
    ['Referrals', String(referrals.data?.summary.total ?? 0)],
    ['Earned', Number(referrals.data?.summary.earned ?? 0).toLocaleString('en')],
  ]

  return <main className="profile-home">
    <section className="profile-hero">
      <div className="profile-topbar">
        <button type="button" onClick={() => go('/')} aria-label="Back to lobby"><ChevronLeft size={23} /></button>
        <h1>My account</h1>
        <button type="button" onClick={() => go('/protected/support')} aria-label="Support"><PlayerNavIcon name="support" /></button>
      </div>
      <header className="profile-identity">
        <div className="profile-avatar">{profile?.avatarUrl ? <img src={profile.avatarUrl} alt="" /> : name[0].toUpperCase()}<i /></div>
        <div className="identity-copy"><h2>{name}</h2><div>
          {profile?.username && <span>@{profile.username}{copyButton(profile.username, 'username')}</span>}
          {profile?.id && <span className="mono">ID {profile.id.slice(0, 8)}{copyButton(profile.id, 'player ID')}</span>}
        </div><div className="profile-wallet-line"><span>Balance</span><strong>{balance}</strong><button type="button" aria-label={walletRefreshing ? 'Refreshing wallet balance' : 'Refresh wallet balance'} disabled={walletRefreshing} onClick={refreshBalance}><RefreshCw size={16} className={walletRefreshing ? 'balance-refreshing' : undefined} /></button></div></div>
        <button className="round-icon profile-edit-shortcut" onClick={() => go('/protected/profile?panel=profile')} aria-label="Edit profile"><Pencil size={14} /></button>
      </header>
      <nav className="profile-quick-actions" aria-label="Account actions">
        <button onClick={() => go('/protected/profile?panel=withdrawals&action=withdraw')}>{paymentIcon('withdraw')}<span>Withdraw</span></button>
        <button onClick={() => go('/protected/profile?panel=deposits&action=deposit')}><span className="profile-quick-icon">{paymentIcon('deposit')}<b>+7%</b></span><span>Deposit</span></button>
        <button onClick={() => go('/protected/profile?panel=records')}><FileText /><span>Records</span></button>
        <button onClick={() => go('/protected/profile?panel=invite')}><Users /><span>Invite</span></button>
      </nav>
    </section>

    <div className="profile-content">
      <section className="profile-overview" aria-label="Account overview">
        <div className="profile-overview-title"><h2>Account overview</h2>{since && <span>Member since {since}</span>}</div>
        <div className="profile-overview-stats">{stats.map(([label, value]) => <div key={label}><small>{label}</small><strong>{value}</strong></div>)}</div>
        <div className="profile-health" style={{ '--health-color': healthColor } as CSSProperties}><Heart size={14} /><span>Health</span><div role="progressbar" aria-label="Health" aria-valuenow={health} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${health}%` }} /></div><b>{health}%</b></div>
      </section>

      <section className="profile-group"><h2>Wallet activity</h2><div>{row(<FileText size={21} className="profile-record-icon" />, 'My records', 'Bets, details and reports', '/protected/profile?panel=records')}
        {row(paymentIcon('deposit'), 'Deposits', 'History and status', '/protected/profile?panel=deposits')}
        {row(paymentIcon('withdraw'), 'Withdrawals', 'History and status', '/protected/profile?panel=withdrawals')}</div></section>
      <section className="profile-group"><h2>Community</h2><div>{row(<Users size={19} />, 'Invite friends', 'Referral code and history', '/protected/profile?panel=invite')}
        {row(<Search size={19} />, 'Search player', 'By username or ID', '/protected/profile?panel=search')}</div></section>
      <section className="profile-group"><h2>Account</h2><div>{row(<PlayerNavIcon name="profile" className="profile-row-player-icon" />, 'Edit profile', 'Photo and personal details', '/protected/profile?panel=profile')}
        {row(<KeyRound size={19} />, 'Password', 'Change your password', '/auth/update-password')}
        {row(<CircleHelp size={19} />, 'Help & support', 'FAQ and contact', '/protected/support')}</div></section>
      <button type="button" className="signout-row" aria-haspopup="dialog" aria-expanded={signOutOpen} disabled={signingOut} onClick={() => setSignOutOpen(true)}><LogOut size={16} />Sign out</button>
    </div>
    {signOutOpen && <dialog
      ref={dialogRef}
      role="alertdialog"
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      aria-busy={signingOut}
      className="profile-signout-dialog"
      onCancel={event => { event.preventDefault(); closeSignOut() }}
      onClick={event => { if (event.target === event.currentTarget) closeSignOut() }}
    >
      <div>
        <h2 id={titleId}>Sign out?</h2>
        <p id={descriptionId}>Do you want to sign out of your current account?</p>
        <div className="profile-signout-actions">
          <button type="button" disabled={signingOut} onClick={() => void signOut()}>{signingOut ? 'Signing out…' : 'Sign out'}</button>
          <button ref={cancelButtonRef} type="button" disabled={signingOut} onClick={closeSignOut}>Cancel</button>
        </div>
      </div>
    </dialog>}
  </main>
}
