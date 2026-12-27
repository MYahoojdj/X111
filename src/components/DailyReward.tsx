import { useCallback, useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { ApiError } from '../lib/api/client'
import { claimDailyReward, getDailyRewardStatus, type DailyRewardStatus } from '../lib/api/player'

export function DailyRewardButton({ token, onLogin, onDeposit, onBalance }: {
  token?: string
  onLogin: () => void
  onDeposit: () => void
  onBalance?: () => Promise<void>
}) {
  const [open, setOpen] = useState(false)
  const [status, setStatus] = useState<DailyRewardStatus | null>(null)
  const [availability, setAvailability] = useState<'checking' | 'enabled' | 'disabled'>('checking')

  const checkAvailability = useCallback(async () => {
    if (!token) {
      setStatus(null)
      setAvailability('enabled')
      return
    }
    setAvailability('checking')
    try {
      const next = await getDailyRewardStatus(token)
      setStatus(next)
      setAvailability(next.enabled ? 'enabled' : 'disabled')
    } catch (cause) {
      if (cause instanceof ApiError && cause.code === 'DAILY_REWARD_DISABLED') {
        setAvailability('disabled')
        return
      }
      // Leave the retryable loading/error handling to the dialog if status is temporarily unavailable.
      setAvailability(current => current === 'checking' ? 'enabled' : current)
    }
  }, [token])

  useEffect(() => { void checkAvailability() }, [checkAvailability])

  if (availability !== 'enabled') return null
  return <>
    <button type="button" aria-haspopup="dialog" onClick={() => setOpen(true)} className="daily-reward">
      <img src="/reward/image_2.png" alt="" />
      <span><strong>Daily Reward</strong><small>Claim once per day</small></span>
      <b>View reward</b>
    </button>
    {open && <DailyRewardDialog token={token} initialStatus={status} close={() => setOpen(false)} onDisabled={() => { setAvailability('disabled'); setOpen(false) }} onStatus={setStatus} onLogin={onLogin} onDeposit={onDeposit} onBalance={onBalance} />}
  </>
}

function DailyRewardDialog({ token, initialStatus, close, onDisabled, onStatus, onLogin, onDeposit, onBalance }: {
  token?: string
  initialStatus: DailyRewardStatus | null
  close: () => void
  onDisabled: () => void
  onStatus: (status: DailyRewardStatus) => void
  onLogin: () => void
  onDeposit: () => void
  onBalance?: () => Promise<void>
}) {
  const [status, setStatus] = useState<DailyRewardStatus | null>(initialStatus?.enabled ? initialStatus : null)
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  const [reminder, setReminder] = useState(false)
  const [celebrating, setCelebrating] = useState(false)
  const [now, setNow] = useState(Date.now())

  const loadStatus = useCallback(async () => {
    if (!token) return
    setError('')
    try {
      const next = await getDailyRewardStatus(token)
      if (!next.enabled) { onDisabled(); return }
      setStatus(next)
      onStatus(next)
    }
    catch (cause) {
      if (cause instanceof ApiError && cause.code === 'DAILY_REWARD_DISABLED') { onDisabled(); return }
      setError(cause instanceof Error ? cause.message : 'Unable to load today’s reward.')
    }
  }, [onDisabled, onStatus, token])

  useEffect(() => { if (token && !initialStatus?.enabled) void loadStatus() }, [initialStatus?.enabled, loadStatus, token])

  useEffect(() => {
    const update = () => setNow(Date.now())
    const timer = window.setInterval(update, 1000)
    const key = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (reminder) setReminder(false)
        else close()
      }
    }
    window.addEventListener('keydown', key)
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { window.clearInterval(timer); window.removeEventListener('keydown', key); document.body.style.overflow = previous }
  }, [close, reminder])

  useEffect(() => {
    const resetAt = status?.nextResetAt ? Date.parse(status.nextResetAt) : NaN
    if (!Number.isFinite(resetAt)) return
    const resetTimer = window.setTimeout(() => { setStatus(null); void loadStatus() }, Math.max(1000, resetAt - Date.now()))
    return () => window.clearTimeout(resetTimer)
  }, [loadStatus, status?.nextResetAt])

  useEffect(() => {
    if (!celebrating) return
    const timer = window.setTimeout(() => setCelebrating(false), 1500)
    return () => window.clearTimeout(timer)
  }, [celebrating])

  async function claim() {
    if (!token) { close(); onLogin(); return }
    if (!status || pending) return
    if (status.claimedAmount !== null) { close(); return }
    setPending(true); setError('')
    try {
      const next = await claimDailyReward(token, status.day)
      if (!next.enabled) { onDisabled(); return }
      setStatus(next)
      onStatus(next)
      setCelebrating(next.claimedAmount !== null)
      if (onBalance) void onBalance().catch(() => undefined)
    } catch (cause) {
      const code = cause instanceof ApiError ? cause.code.toLowerCase() : ''
      if (code === 'daily_reward_deposit_required' || code === 'deposit_required') setReminder(true)
      else if (code === 'daily_reward_day_changed' || code === 'day_changed') { setStatus(null); void loadStatus() }
      else if (code === 'daily_reward_disabled') onDisabled()
      else setError(cause instanceof Error ? cause.message : 'Unable to claim today’s reward. Please try again.')
    } finally { setPending(false) }
  }

  const claimed = status?.claimedAmount ?? null
  const seconds = status ? Math.max(0, Math.ceil((Date.parse(status.nextResetAt) - now) / 1000)) : 0
  const timer = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60].map(value => String(value).padStart(2, '0')).join(':')
  return createPortal(<div className="daily-reward-overlay" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget && !reminder) close() }}>
    <section className="daily-reward-dialog" role="dialog" aria-modal="true" aria-label="Daily Reward">
      <div className={'daily-reward-stage' + (reminder ? ' is-inert' : '') + (celebrating ? ' is-celebrating' : '')}>
        <div className="daily-reward-rays" aria-hidden="true" />
        <div className="daily-reward-confetti" aria-hidden="true">{Array.from({ length: 10 }, (_, i) => <i key={i} />)}</div>
        <img className="daily-reward-pillow" src="/reward/image_1.png" alt="" />
        <img className="daily-reward-tassel left" src="/reward/image_5.png" alt="" />
        <img className="daily-reward-tassel right" src="/reward/image_3.png" alt="" />
        <img className="daily-reward-tassel center" src="/reward/image_4.png" alt="" />
        <img className="daily-reward-egg" src="/reward/image_2.png" alt="" />
        <div className="daily-reward-egg-copy">
          <h2>{claimed === null ? 'Daily Reward' : 'Reward claimed'}</h2>
          {status && <strong>PKR {Number(claimed ?? status.amount).toLocaleString('en-PK')}</strong>}
          {claimed !== null && <p>Added to your wallet</p>}
          {status && <p>Resets in <b>{timer}</b></p>}
          {!status && !error && (token ? <p>Loading reward…</p> : <p>Log in to view today’s reward.</p>)}
        </div>
        <button type="button" className="daily-reward-claim" disabled={pending || Boolean(token && !status && !error)} onClick={() => { if (!token) { close(); onLogin() } else if (!status && error) void loadStatus(); else void claim() }}>
          {pending ? 'Claiming…' : claimed !== null ? 'Done' : !token ? 'Log in' : !status && error ? 'Try again' : 'Claim'}
        </button>
      </div>
      {error && <p className="daily-reward-error" role="alert">{error}</p>}
      <button type="button" className="daily-reward-close" aria-label="Close daily reward" onClick={close}><X size={20} /></button>
      {reminder && <div className="daily-reward-reminder-backdrop"><div className="daily-reward-reminder-wrap"><section className="daily-reward-reminder"><h2>Reminder</h2><p>Make your first deposit to claim the Daily Reward.</p><button type="button" className="daily-reward-reminder-deposit" onClick={() => { close(); onDeposit() }}>Deposit <b>+7%</b></button></section><button type="button" className="daily-reward-reminder-close" aria-label="Dismiss reminder" onClick={() => setReminder(false)}><X size={21} strokeWidth={2.3} /></button></div></div>}
    </section>
  </div>, document.body)
}
