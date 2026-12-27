import { useEffect, useRef, useState } from 'react'
import {
  ChevronLeft, ChevronRight, CircleHelp, ClipboardList, Disc3,
  Download, Headphones, RefreshCw, UserRound, Volume2, VolumeX, Wallet,
} from 'lucide-react'
import { PaymentActionIcon } from './PaymentActionIcon'

const shortcuts = [
  { label: 'Promo', href: '/protected/offers', image: '/brand/x111/promo-gift.webp' },
  { label: 'Spins', icon: Disc3, tone: 'menu-tone-spins' },
  { label: 'Invite', href: '/protected/invite', image: '/brand/promotions/promo-icon-referral.png' },
  { label: 'Bet records', href: '/protected/profile?panel=records', icon: ClipboardList, tone: 'menu-tone-records' },
  { label: 'Deposit history', href: '/protected/profile?panel=deposits', icon: Wallet, tone: 'menu-tone-deposits' },
  { label: 'Profile', href: '/protected/profile', icon: UserRound, tone: 'menu-tone-profile' },
  { label: 'FAQ', href: '/protected/support#faq', icon: CircleHelp, tone: 'menu-tone-faq' },
]

export function LobbyMenu({ close, requireLogin, loggedIn, balance, userName, avatarUrl, refreshing, onRefresh, onWallet, onDeposit, onWithdraw, onInstall }: {
  close: () => void
  requireLogin: (path: string) => void
  loggedIn: boolean
  balance?: string
  userName?: string
  avatarUrl?: string | null
  refreshing: boolean
  onRefresh: () => void
  onWallet: () => void
  onDeposit: () => void
  onWithdraw: () => void
  onInstall: () => void
}) {
  const [open, setOpen] = useState(false)
  const [muted, setMuted] = useState(() => localStorage.getItem('nex11-muted') === 'true')
  const closeTimer = useRef<number | undefined>(undefined)
  const panelRef = useRef<HTMLElement>(null)
  const closeButtonRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const frame = requestAnimationFrame(() => { setOpen(true); closeButtonRef.current?.focus({ preventScroll: true }) })
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); dismiss(); return }
      if (event.key !== 'Tab') return
      const panel = panelRef.current
      if (!panel) return
      const focusable = Array.from(panel.querySelectorAll<HTMLElement>('button:not([disabled])'))
      if (!focusable.length) return
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (event.shiftKey && (document.activeElement === first || !panel.contains(document.activeElement))) {
        event.preventDefault(); last.focus()
      } else if (!event.shiftKey && (document.activeElement === last || !panel.contains(document.activeElement))) {
        event.preventDefault(); first.focus()
      }
    }
    const onSoundSettings = () => setMuted(localStorage.getItem('nex11-muted') === 'true')
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('nex11-sound-settings', onSoundSettings)
    return () => {
      cancelAnimationFrame(frame)
      if (closeTimer.current !== undefined) window.clearTimeout(closeTimer.current)
      document.body.style.overflow = previous
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('nex11-sound-settings', onSoundSettings)
    }
  }, [])

  function dismiss(action: () => void = close) {
    if (closeTimer.current !== undefined) return
    setOpen(false)
    closeTimer.current = window.setTimeout(action, 220)
  }
  function protectedAction(path: string) { dismiss(() => requireLogin(path)) }
  function toggleSound() {
    const next = !muted
    setMuted(next)
    localStorage.setItem('nex11-muted', String(next))
    window.dispatchEvent(new Event('nex11-sound-settings'))
  }

  return <div className={'account-menu-frame' + (open ? ' is-open' : '')}>
    <button type="button" className="account-menu-scrim" aria-label="Close menu" onClick={() => dismiss()} />
    <aside ref={panelRef} className="account-menu-panel" role="dialog" aria-modal="true" aria-label="Main menu" tabIndex={-1}>
      <div className="account-menu-scroll">
        <header className="account-menu-header">
          <button ref={closeButtonRef} type="button" className="account-menu-back" onClick={() => dismiss()} aria-label="Close menu"><ChevronLeft size={17} /></button>
          <img src="/brand/x111/logo.webp" alt="X111" />
        </header>

        {loggedIn && <>
          <button type="button" className="account-menu-profile" onClick={() => protectedAction('/protected/profile')}>
            <span className="account-menu-avatar">{avatarUrl ? <img src={avatarUrl} alt="" /> : <UserRound size={23} />}</span>
            <span className="account-menu-profile-copy"><strong>{userName || 'Your profile'}</strong><small>View profile</small></span>
            <ChevronRight size={16} />
          </button>
          <section className="account-menu-wallet" aria-label="Wallet">
            <div className="account-menu-balance">
              <button type="button" onClick={() => dismiss(onWallet)} aria-label={`Balance ${balance ?? '—'}`}>{balance ?? '—'}</button>
              <button type="button" onClick={() => { if (!refreshing) onRefresh() }} aria-label={refreshing ? 'Refreshing wallet balance' : 'Refresh wallet balance'} aria-disabled={refreshing}><RefreshCw size={13} className={refreshing ? 'balance-refreshing' : undefined} /></button>
            </div>
            <div className="account-menu-wallet-actions">
              <button type="button" onClick={() => dismiss(onWithdraw)}><PaymentActionIcon kind="withdraw" className="account-menu-withdraw-icon" />Withdraw</button>
              <button type="button" onClick={() => dismiss(onDeposit)}><PaymentActionIcon kind="deposit" className="account-menu-deposit-icon" />Deposit</button>
            </div>
          </section>
        </>}

        <nav className="account-menu-shortcuts" aria-label="Account shortcuts">
          {shortcuts.map(({ label, href, image, icon: Icon, tone }) => <button key={label} type="button" onClick={() => {
            if (label === 'Spins' && loggedIn) dismiss(() => window.dispatchEvent(new Event('nex11:open-daily-spin')))
            else if (label === 'Spins') protectedAction('/protected')
            else if (href) protectedAction(href)
          }}>
            {image ? <img src={image} alt="" /> : Icon && <span className={`account-menu-shortcut-icon ${tone ?? ''}`}><Icon size={23} /></span>}
            <span>{label}</span>
          </button>)}
        </nav>

        <div className="account-menu-rows">
          <button type="button" onClick={() => protectedAction('/protected/support')}><Headphones size={18} /><span>Customer service</span><ChevronRight size={15} /></button>
          <button type="button" onClick={() => dismiss(onInstall)}><Download size={18} /><span>Download app</span><ChevronRight size={15} /></button>
          <button type="button" aria-label={muted ? 'Turn sound on' : 'Turn sound off'} aria-pressed={muted} onClick={toggleSound}>{muted ? <VolumeX size={18} /> : <Volume2 size={18} />}<span>Sound {muted ? 'off' : 'on'}</span></button>
        </div>
      </div>
    </aside>
  </div>
}
