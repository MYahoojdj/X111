import { useCallback, useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react'
import { createPortal } from 'react-dom'
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Pencil,
  RefreshCw,
  Save,
  Search,
  Settings as SettingsIcon,
  X,
} from 'lucide-react'
import {
  adjustTenantAdminPlayerBalance,
  clearTenantAdminPlayerBan,
  getTenantAdminDepositProof,
  getTenantAdminDiscordSettings,
  getTenantAdminFinancePage,
  getTenantAdminFinanceSummary,
  getTenantAdminOverview,
  getTenantAdminSettings,
  getTenantAdminUsers,
  setTenantAdminPlayerBan,
  setTenantAdminPlayerHealth,
  reviewTenantAdminFinance,
  testTenantAdminDiscordWebhook,
  updateTenantAdminDiscordSettings,
  updateTenantAdminUserRole,
  updateTenantSupportContacts,
  type TenantAdminRole,
  type TenantAdminFinanceKind,
  type TenantAdminFinancePage,
  type TenantAdminFinanceRow,
  type TenantAdminFinanceSummary,
  type TenantAdminOverview,
  type TenantAdminFinanceStatus,
  type TenantSupportContacts,
  type TenantAdminUser,
  type TenantDiscordEvent,
  type TenantDiscordKind,
  type TenantDiscordSettings,
} from '../lib/api/admin'
import { ApiError } from '../lib/api/client'
import './TenantAdminApp.css'
import { TenantPaymentAccounts } from './TenantPaymentAccounts'
import { TenantAdminGames } from './TenantAdminGames'
import { TenantAdminSkeleton } from './TenantAdminSkeleton'

type Props = {
  path: string
  sessionToken: string
  userId: string
  role: Extract<TenantAdminRole, 'admin' | 'superadmin'>
  profileName?: string
  onNavigate: (path: string) => void
  onLogout: () => void
}

const links = [
  { path: '/admin', label: 'Dashboard' },
  { path: '/admin/users', label: 'Users' },
  { path: '/admin/games', label: 'Games' },
  { path: '/admin/finance', label: 'Finance' },
  { path: '/admin/accounts', label: 'Accounts' },
  { path: '/admin/settings', label: 'Settings' },
]

function formatMoney(value: string | null, currency = 'PKR') {
  return value === null
    ? '—'
    : `${currency} ${Number(value).toLocaleString('en-PK', { maximumFractionDigits: 2 })}`
}

function formatDate(value: string) {
  return new Date(value).toLocaleDateString('en-PK', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
}

function formatUserJoinedDate(value: string) {
  return new Date(value).toLocaleDateString('en-PK', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).replace(/ /g, '-')
}

function displayName(user: TenantAdminUser) {
  return user.displayName || user.username || user.email || user.userId.slice(0, 8)
}

function Avatar({ user }: { user: TenantAdminUser }) {
  const [failed, setFailed] = useState(false)
  const label = displayName(user)
  const initials = label.split(/[\s._@-]+/).filter(Boolean).slice(0, 2)
    .map((part) => part[0].toUpperCase()).join('') || 'P'

  return (
    <span className="tenant-admin-avatar">
      {user.avatarUrl && !failed
        ? <img src={user.avatarUrl} alt="" onError={() => setFailed(true)} />
        : initials}
    </span>
  )
}

function Identity({ user }: { user: TenantAdminUser }) {
  return (
    <div className="tenant-admin-identity">
      <Avatar user={user} />
      <span className="tenant-admin-identity-copy">
        <strong title={displayName(user)}>
          {displayName(user)}
          {user.username && user.username !== displayName(user) &&
            <span className="tenant-admin-identity-handle">@{user.username}</span>}
          {user.isBanned && <em className="tenant-admin-banned-chip">BANNED</em>}
        </strong>
        <small>{user.email ? `${user.email} · ${user.userId.slice(0, 8)}` : `ID ${user.userId.slice(0, 8)}`}</small>
        {user.isBanned && user.banReason && <small className="tenant-admin-ban-reason">{user.banReason}</small>}
      </span>
    </div>
  )
}

function Status({ user }: { user: TenantAdminUser }) {
  const label = user.status === 'active' ? 'Active' : 'Revoked'
  return (
    <span className={`tenant-admin-status ${user.status === 'active' ? 'is-active' : 'is-revoked'}`}>
      {label}
    </span>
  )
}

function TenantAdminUserMenu({
  userId,
  profileName,
  role,
  onLogout,
}: {
  userId: string
  profileName?: string
  role: Extract<TenantAdminRole, 'admin' | 'superadmin'>
  onLogout: () => void
}) {
  const [open, setOpen] = useState(false)
  const [signingOut, setSigningOut] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const username = profileName || userId
  const initials = username.slice(0, 2).toUpperCase()

  useEffect(() => {
    if (!open) return
    function handleOutsideClick(event: MouseEvent) {
      if (ref.current && !ref.current.contains(event.target as Node)) setOpen(false)
    }
    function handleEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', handleOutsideClick)
    document.addEventListener('keydown', handleEscape)
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick)
      document.removeEventListener('keydown', handleEscape)
    }
  }, [open])

  return (
    <div className="tenant-admin-user-menu" ref={ref}>
      <button
        className="tenant-admin-user-avatar"
        onClick={() => setOpen((value) => !value)}
        aria-label="User menu"
        aria-expanded={open}
      >
        {initials}
      </button>
      {open && (
        <section className="tenant-admin-user-dropdown" aria-label="User menu">
          <div className="tenant-admin-user-dropdown-header">
            <span className="tenant-admin-user-dropdown-avatar">{initials}</span>
            <span>
              <strong title={username}>{username}</strong>
              <small>{role}</small>
            </span>
          </div>
          <div className="tenant-admin-user-dropdown-actions">
            <button
              disabled={signingOut}
              onClick={() => {
                setSigningOut(true)
                onLogout()
              }}
            >
              <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2"
                  d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1"
                />
              </svg>
              {signingOut ? 'Signing out…' : 'Sign out'}
            </button>
          </div>
        </section>
      )}
    </div>
  )
}

function Dashboard({
  overview,
  onNavigate,
}: {
  overview: TenantAdminOverview
  onNavigate: (path: string) => void
}) {
  const pkr = (value: string | number) =>
    `PKR ${Number(value).toLocaleString('en-PK', { maximumFractionDigits: 0 })}`
  const netCashFlow = Number(overview.totalDeposits) - Number(overview.totalWithdrawals)
  const topStats = [
    { label: 'Total Users', value: overview.totalUsers, path: '/admin/users', tone: 'tone-blue' },
    { label: 'Pending Deposits', value: overview.pendingDeposits, path: '/admin/finance', tone: 'tone-sky' },
    { label: 'Failed Withdrawals', value: overview.failedWithdrawals, path: '/admin/finance', tone: 'tone-red' },
  ]
  const moneyTiles = [
    { label: 'Total Deposits', value: pkr(overview.totalDeposits), note: 'Confirmed, all-time', path: '/admin/finance', tone: 'tone-green' },
    { label: 'Total Withdrawals', value: pkr(overview.totalWithdrawals), note: 'Completed, all-time', path: '/admin/finance', tone: 'tone-indigo' },
    { label: 'Net Cash Flow', value: pkr(netCashFlow), note: 'Deposits - Withdrawals', tone: netCashFlow >= 0 ? 'tone-green' : 'tone-red' },
    { label: 'Pending Liability', value: pkr(overview.totalBalance), note: 'Player balances, live', tone: 'tone-sky' },
    { label: 'Gross Gaming Revenue', value: pkr(overview.grossGamingRevenue), note: 'Wagered - Won', tone: 'tone-primary' },
  ]
  const operationsTiles = [
    { label: 'Total Users', value: overview.totalUsers, path: '/admin/users', tone: 'tone-blue' },
    { label: 'Pending Deposits', value: overview.pendingDeposits, path: '/admin/finance', tone: 'tone-sky' },
    { label: 'Pending Withdrawals', value: overview.pendingWithdrawals, path: '/admin/finance', tone: 'tone-sky' },
    { label: 'Failed Withdrawals', value: overview.failedWithdrawals, path: '/admin/finance', tone: 'tone-red' },
    { label: 'Active Payment Accounts', value: overview.activePaymentAccounts, path: '/admin/accounts', tone: 'tone-green' },
    { label: 'Banned Users', value: overview.bannedUsers, path: '/admin/users', tone: 'tone-red' },
    { label: 'Referrals', value: overview.totalReferrals, path: '/admin/users', tone: 'tone-purple' },
  ]

  return (
    <div className="tenant-admin-dashboard">
      <section className="tenant-admin-dashboard-hero">
        <div>
          <p className="tenant-admin-dashboard-eyebrow">Admin overview</p>
          <h1>Platform control centre.</h1>
          <p>
            All deposits and withdrawals are processed automatically. Use this
            panel to monitor activity, process the cash desk, and manage accounts.
          </p>
        </div>
        <div className="tenant-admin-dashboard-top-stats">
          {topStats.map(({ label, value, tone }) => (
            <div key={label}>
              <strong className={tone}>{value.toLocaleString('en-PK')}</strong>
              <small>{label.replace('Pending ', '').replace('Total ', '')}</small>
            </div>
          ))}
        </div>
      </section>

      <section className="tenant-admin-dashboard-section">
        <p className="tenant-admin-dashboard-section-title">Money</p>
        <div className="tenant-admin-dashboard-money-grid">
          {moneyTiles.map((tile) => (
            <DashboardTile key={tile.label} {...tile} emphasis onNavigate={onNavigate} />
          ))}
        </div>
      </section>

      <section className="tenant-admin-dashboard-section">
        <p className="tenant-admin-dashboard-section-title">Operations</p>
        <div className="tenant-admin-dashboard-operations-grid">
          {operationsTiles.map((tile) => (
            <DashboardTile key={tile.label} {...tile} onNavigate={onNavigate} />
          ))}
        </div>
      </section>
    </div>
  )
}

function DashboardTile({
  label,
  value,
  note,
  path,
  tone,
  emphasis,
  onNavigate,
}: {
  label: string
  value: string | number
  note?: string
  path?: string
  tone: string
  emphasis?: boolean
  onNavigate: (path: string) => void
}) {
  const content = (
    <>
      <span>{label}</span>
      <strong className={`${tone}${emphasis ? ' is-emphasis' : ''}`}>{value}</strong>
      {note && <small>{note}</small>}
    </>
  )
  return path
    ? <button className="tenant-admin-dashboard-tile" onClick={() => onNavigate(path)}>{content}</button>
    : <article className="tenant-admin-dashboard-tile">{content}</article>
}

function RoleControl({
  user,
  canChangeRole,
  isCurrentUser,
  disabled,
  onChange,
}: {
  user: TenantAdminUser
  canChangeRole: boolean
  isCurrentUser: boolean
  disabled: boolean
  onChange: (userId: string, role: TenantAdminRole) => void
}) {
  if (!canChangeRole) {
    return <span className={`tenant-admin-role-label is-${user.role}`}>{user.role}</span>
  }

  return (
    <select
      className="tenant-admin-role-select"
      value={user.role}
      disabled={disabled || user.status !== 'active' || isCurrentUser}
      aria-label={`Role for ${displayName(user)}`}
      title={isCurrentUser ? 'You cannot change your own superadmin role.' : undefined}
      onChange={(event) => {
        const role = event.currentTarget.value
        if (
          role !== user.role &&
          (role === 'player' || role === 'admin' || role === 'superadmin')
        ) {
          onChange(user.userId, role)
        }
      }}
    >
      <option value="player">player</option>
      <option value="admin">admin</option>
      <option value="superadmin">superadmin</option>
    </select>
  )
}

function ChangeRoleDialog({
  user,
  nextRole,
  onConfirm,
  onClose,
  onReload,
}: {
  user: TenantAdminUser
  nextRole: TenantAdminRole
  onConfirm: () => Promise<void>
  onClose: () => void
  onReload: () => void
}) {
  const { loading, error, run, close } = useUserAction(onClose, onReload)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (loading) return
    await run(onConfirm, 'Failed to update user role.')
  }

  return (
    <UserActionModal title="Confirm role change" onClose={close}>
      <form className="tenant-admin-user-action-form" onSubmit={(event) => { void submit(event) }}>
        <ActionTarget user={user} />
        <p className="tenant-admin-user-action-description">
          This changes the permissions assigned to this user in the current tenant.
        </p>
        <div className="tenant-admin-user-action-summary">
          <ActionSummaryRow label="Current role">{user.role}</ActionSummaryRow>
          <ActionSummaryRow label="New role" strong>{nextRole}</ActionSummaryRow>
        </div>
        <UserActionError message={error} />
        <UserActionFooter
          onCancel={close}
          disabled={loading}
          label={loading ? 'Saving…' : 'Confirm role change'}
        />
      </form>
    </UserActionModal>
  )
}

function ActionTarget({ user }: { user: TenantAdminUser }) {
  return (
    <div className="tenant-admin-action-target">
      <Avatar user={user} />
      <span>
        <strong>{displayName(user)}</strong>
        <small>{user.username ? `@${user.username} · ` : ''}{user.email || `ID ${user.userId.slice(0, 8)}`}</small>
      </span>
    </div>
  )
}

function UserActionModal({
  title,
  onClose,
  children,
}: {
  title: string
  onClose: () => void
  children: React.ReactNode
}) {
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  return createPortal(
    <div
      className="tenant-admin-user-action-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <section className="tenant-admin-user-action-modal" role="dialog" aria-modal="true" aria-label={title}>
        <header>
          <h2>{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close dialog"><X size={17} /></button>
        </header>
        <div className="tenant-admin-user-action-body">{children}</div>
      </section>
    </div>,
    document.body,
  )
}

function useUserAction(onClose: () => void, onReload: () => void) {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const inFlight = useRef(false)

  async function run(action: () => Promise<unknown>, fallback: string) {
    if (inFlight.current) return
    inFlight.current = true
    setError('')
    setLoading(true)
    try {
      await action()
      onReload()
      onClose()
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : fallback)
    } finally {
      inFlight.current = false
      setLoading(false)
    }
  }

  return {
    loading,
    error,
    run,
    close: () => {
      if (!loading) onClose()
    },
  }
}

function UserActionError({ message }: { message: string }) {
  return message ? <p className="tenant-admin-user-action-error" role="alert">{message}</p> : null
}

function UserActionFooter({
  onCancel,
  disabled,
  label,
  danger = false,
  success = false,
}: {
  onCancel: () => void
  disabled: boolean
  label: string
  danger?: boolean
  success?: boolean
}) {
  return (
    <div className="tenant-admin-user-action-footer">
      <button type="button" onClick={onCancel}>Cancel</button>
      <button type="submit" className={danger ? 'is-danger' : success ? 'is-success' : ''} disabled={disabled}>
        {label}
      </button>
    </div>
  )
}

function UserActionField({
  id,
  label,
  required = false,
  hint,
  error,
  children,
}: {
  id: string
  label: string
  required?: boolean
  hint?: string
  error?: string
  children: React.ReactNode
}) {
  return (
    <div className="tenant-admin-user-action-field">
      <label htmlFor={id}>{label}{required && <span> *</span>}</label>
      {children}
      {error
        ? <small className="is-error">{error}</small>
        : hint ? <small>{hint}</small> : null}
    </div>
  )
}

function ActionSummaryRow({
  label,
  children,
  strong = false,
}: {
  label: string
  children: React.ReactNode
  strong?: boolean
}) {
  return (
    <div className={`tenant-admin-action-summary-row${strong ? ' is-strong' : ''}`}>
      <span>{label}</span><b>{children}</b>
    </div>
  )
}

function actionHealthTone(value: number) {
  if (value > 50) return 'is-green'
  if (value > 20) return 'is-sky'
  return 'is-red'
}

function HealthControl({
  user,
  sessionToken,
  onReload,
}: {
  user: TenantAdminUser
  sessionToken: string
  onReload: () => void
}) {
  const health = user.health ?? 50
  const [open, setOpen] = useState(false)
  return (
    <>
      <button
        type="button"
        className="tenant-admin-health-control"
        onClick={() => setOpen(true)}
        title="Set health"
        aria-label={`Set health for ${displayName(user)}; currently ${health}%`}
      >
        <span className={`tenant-admin-health-meter ${actionHealthTone(health)}`}>
          <i><b style={{ width: `${health}%` }} /></i><strong>{health}%</strong>
        </span>
        <Pencil size={12} />
      </button>
      {open && (
        <SetHealthDialog
          user={user}
          health={health}
          sessionToken={sessionToken}
          onClose={() => setOpen(false)}
          onReload={onReload}
        />
      )}
    </>
  )
}

function SetHealthDialog({
  user,
  health,
  sessionToken,
  onClose,
  onReload,
}: {
  user: TenantAdminUser
  health: number
  sessionToken: string
  onClose: () => void
  onReload: () => void
}) {
  const id = useId()
  const [value, setValue] = useState(String(health))
  const { loading, error, run, close } = useUserAction(onClose, onReload)
  const trimmed = value.trim()
  const valid = /^\d{1,3}$/.test(trimmed) && Number(trimmed) <= 100
  const next = valid ? Number(trimmed) : health
  const changed = valid && next !== health
  const valueError = trimmed && !valid ? 'Enter a whole number from 0 to 100' : ''

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!changed || loading) return
    await run(() => setTenantAdminPlayerHealth(sessionToken, user.userId, next), 'Failed to update health.')
  }

  return (
    <UserActionModal title="Set health" onClose={close}>
      <form className="tenant-admin-user-action-form" onSubmit={(event) => { void submit(event) }} noValidate>
        <ActionTarget user={user} />
        <UserActionField id={`${id}-health`} label="Health (%)" error={valueError}>
          <div className="tenant-admin-health-input-row">
            <input
              type="range"
              min="0"
              max="100"
              step="1"
              value={next}
              onChange={(event) => setValue(event.target.value)}
              disabled={loading}
              aria-label="Health slider"
              className={actionHealthTone(next)}
            />
            <input
              id={`${id}-health`}
              value={value}
              onChange={(event) => setValue(event.target.value)}
              onFocus={(event) => event.target.select()}
              inputMode="numeric"
              autoComplete="off"
              autoFocus
              disabled={loading}
              className="is-numeric"
            />
          </div>
        </UserActionField>
        <div className="tenant-admin-user-action-summary">
          <ActionSummaryRow label="Current"><span className={actionHealthTone(health)}>{health}%</span></ActionSummaryRow>
          <ActionSummaryRow label="New" strong><span className={actionHealthTone(next)}>{next}%</span></ActionSummaryRow>
        </div>
        <UserActionError message={error} />
        <UserActionFooter onCancel={close} disabled={!changed || loading} label={loading ? 'Saving…' : 'Save health'} />
      </form>
    </UserActionModal>
  )
}

function centsFromInput(value: string): bigint {
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(value)
  if (!match) return 0n
  return BigInt(match[1]) * 100n + BigInt((match[2] ?? '').padEnd(2, '0'))
}

function formatActionMoney(cents: bigint, currency: string) {
  const absolute = cents < 0n ? -cents : cents
  const whole = (absolute / 100n).toLocaleString('en-PK')
  const fraction = (absolute % 100n).toString().padStart(2, '0')
  return `${currency} ${whole}.${fraction}`
}

function AdjustBalanceButton({
  user,
  sessionToken,
  onReload,
}: {
  user: TenantAdminUser
  sessionToken: string
  onReload: () => void
}) {
  const [open, setOpen] = useState(false)
  if (user.balance === null) return null
  return (
    <>
      <button type="button" className="tenant-admin-user-action-button is-adjust" onClick={() => setOpen(true)}>
        Adjust
      </button>
      {open && (
        <AdjustBalanceDialog
          user={user}
          balance={user.balance}
          currency={user.currency || 'PKR'}
          sessionToken={sessionToken}
          onClose={() => setOpen(false)}
          onReload={onReload}
        />
      )}
    </>
  )
}

function AdjustBalanceDialog({
  user,
  balance,
  currency,
  sessionToken,
  onClose,
  onReload,
}: {
  user: TenantAdminUser
  balance: string
  currency: string
  sessionToken: string
  onClose: () => void
  onReload: () => void
}) {
  const id = useId()
  const [direction, setDirection] = useState<'credit' | 'debit'>('credit')
  const [amount, setAmount] = useState('')
  const [reason, setReason] = useState('')
  const { loading, error, run, close } = useUserAction(onClose, onReload)
  const currentCents = centsFromInput(balance)
  const trimmed = amount.trim()
  const amountValid = /^\d+(\.\d{1,2})?$/.test(trimmed) && centsFromInput(trimmed) > 0n
  const amountCents = amountValid ? centsFromInput(trimmed) : 0n
  const amountError = !trimmed
    ? ''
    : !amountValid
      ? 'Enter an amount above 0, e.g. 500 or 99.50'
      : amountCents > 100_000_000n
        ? 'The adjustment cannot exceed PKR 1,000,000.00'
        : direction === 'debit' && amountCents > currentCents
          ? 'A debit cannot take the balance below zero'
          : ''
  const isCredit = direction === 'credit'
  const newBalance = currentCents + (isCredit ? amountCents : -amountCents)
  const canSubmit = amountValid && !amountError && reason.trim() !== '' && !loading

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!canSubmit) return
    const signedAmount = `${isCredit ? '' : '-'}${trimmed}`
    await run(
      () => adjustTenantAdminPlayerBalance(sessionToken, user.userId, signedAmount, reason.trim()),
      'Adjustment failed.',
    )
  }

  return (
    <UserActionModal title="Adjust balance" onClose={close}>
      <form className="tenant-admin-user-action-form" onSubmit={(event) => { void submit(event) }} noValidate>
        <ActionTarget user={user} />
        <div className="tenant-admin-adjustment-direction" role="group" aria-label="Adjustment type">
          {(['credit', 'debit'] as const).map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={direction === value}
              disabled={loading}
              onClick={() => setDirection(value)}
              className={direction === value ? `is-${value}` : ''}
            >
              {value === 'credit' ? 'Credit (+)' : 'Debit (−)'}
            </button>
          ))}
        </div>
        <UserActionField id={`${id}-amount`} label={`Amount (${currency})`} required error={amountError}>
          <input
            id={`${id}-amount`}
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            inputMode="decimal"
            autoComplete="off"
            maxLength={10}
            placeholder="0.00"
            autoFocus
            disabled={loading}
            className="is-monospace"
          />
        </UserActionField>
        <UserActionField id={`${id}-reason`} label="Reason" required>
          <input
            id={`${id}-reason`}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            placeholder="e.g. Tournament prize"
            maxLength={200}
            autoComplete="off"
            disabled={loading}
          />
        </UserActionField>
        <div className="tenant-admin-user-action-summary">
          <ActionSummaryRow label="Current balance">{formatActionMoney(currentCents, currency)}</ActionSummaryRow>
          <ActionSummaryRow label={isCredit ? 'Credit' : 'Debit'}>
            <span className={isCredit ? 'is-green' : 'is-indigo'}>
              {isCredit ? '+' : '−'} {formatActionMoney(amountCents, currency)}
            </span>
          </ActionSummaryRow>
          <hr />
          <ActionSummaryRow label="New balance" strong>
            <span className={newBalance < 0n ? 'is-red' : ''}>{formatActionMoney(newBalance, currency)}</span>
          </ActionSummaryRow>
        </div>
        <UserActionError message={error} />
        <UserActionFooter
          onCancel={close}
          disabled={!canSubmit}
          label={loading
            ? 'Applying…'
            : amountValid
              ? `${isCredit ? 'Credit' : 'Debit'} ${currency} ${formatActionMoney(amountCents, '').trim()}`
              : 'Apply adjustment'}
        />
      </form>
    </UserActionModal>
  )
}

function BanToggleButton({
  user,
  sessionToken,
  onReload,
}: {
  user: TenantAdminUser
  sessionToken: string
  onReload: () => void
}) {
  const [dialog, setDialog] = useState<'ban' | 'unban' | null>(null)
  return (
    <>
      <button
        type="button"
        className={`tenant-admin-user-action-button ${user.isBanned ? 'is-unban' : 'is-ban'}`}
        onClick={() => setDialog(user.isBanned ? 'unban' : 'ban')}
      >
        {user.isBanned ? 'Unban' : 'Ban'}
      </button>
      {dialog === 'ban' && (
        <BanDialog
          user={user}
          sessionToken={sessionToken}
          onClose={() => setDialog(null)}
          onReload={onReload}
        />
      )}
      {dialog === 'unban' && (
        <UnbanDialog
          user={user}
          sessionToken={sessionToken}
          onClose={() => setDialog(null)}
          onReload={onReload}
        />
      )}
    </>
  )
}

function BanDialog({
  user,
  sessionToken,
  onClose,
  onReload,
}: {
  user: TenantAdminUser
  sessionToken: string
  onClose: () => void
  onReload: () => void
}) {
  const id = useId()
  const [reason, setReason] = useState('')
  const { loading, error, run, close } = useUserAction(onClose, onReload)
  const canSubmit = reason.trim() !== '' && !loading
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!canSubmit) return
    await run(() => setTenantAdminPlayerBan(sessionToken, user.userId, reason.trim()), 'Failed to ban user.')
  }
  return (
    <UserActionModal title="Ban user" onClose={close}>
      <form className="tenant-admin-user-action-form" onSubmit={(event) => { void submit(event) }} noValidate>
        <ActionTarget user={user} />
        <p className="tenant-admin-user-action-description">
          They&apos;ll be sent to the suspension screen on their next page load and stay locked out until unbanned.
        </p>
        <UserActionField
          id={`${id}-reason`}
          label="Reason"
          required
          hint="Shown to the player on their suspension screen."
        >
          <input
            id={`${id}-reason`}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            placeholder="e.g. Multiple accounts"
            maxLength={200}
            autoComplete="off"
            autoFocus
            disabled={loading}
          />
        </UserActionField>
        <UserActionError message={error} />
        <UserActionFooter onCancel={close} disabled={!canSubmit} label={loading ? 'Banning…' : 'Ban user'} danger />
      </form>
    </UserActionModal>
  )
}

function UnbanDialog({
  user,
  sessionToken,
  onClose,
  onReload,
}: {
  user: TenantAdminUser
  sessionToken: string
  onClose: () => void
  onReload: () => void
}) {
  const { loading, error, run, close } = useUserAction(onClose, onReload)
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    await run(() => clearTenantAdminPlayerBan(sessionToken, user.userId), 'Failed to unban user.')
  }
  return (
    <UserActionModal title="Unban user" onClose={close}>
      <form className="tenant-admin-user-action-form" onSubmit={(event) => { void submit(event) }}>
        <ActionTarget user={user} />
        {user.banReason && (
          <div className="tenant-admin-user-action-ban-reason">
            <small>Banned for</small><p>{user.banReason}</p>
          </div>
        )}
        <p className="tenant-admin-user-action-description">They&apos;ll get access back on their next page load.</p>
        <UserActionError message={error} />
        <UserActionFooter onCancel={close} disabled={loading} label={loading ? 'Unbanning…' : 'Unban user'} success />
      </form>
    </UserActionModal>
  )
}

function UserActions({
  user,
  sessionToken,
  onReload,
}: {
  user: TenantAdminUser
  sessionToken: string
  onReload: () => void
}) {
  if (user.role !== 'player') return null
  return (
    <div className="tenant-admin-user-actions">
      <AdjustBalanceButton user={user} sessionToken={sessionToken} onReload={onReload} />
      <BanToggleButton user={user} sessionToken={sessionToken} onReload={onReload} />
    </div>
  )
}

function formatUserBalance(value: string | null, currency: string | null) {
  return `${Number(value ?? 0).toLocaleString('en-PK', { maximumFractionDigits: 0 })} ${currency || 'PKR'}`
}

function formatUserFlow(value: string | null) {
  return value === null ? '—' : Number(value).toLocaleString('en-PK', { maximumFractionDigits: 0 })
}

function UserTable({
  users,
  accounts,
  canChangeRole,
  currentUserId,
  updatingRoleId,
  onRoleChange,
  sessionToken,
  onReload,
}: {
  users: TenantAdminUser[]
  accounts: boolean
  canChangeRole: boolean
  currentUserId: string
  updatingRoleId: string | null
  onRoleChange: (userId: string, role: TenantAdminRole) => void
  sessionToken: string
  onReload: () => void
}) {
  return (
    <div className="tenant-admin-table-wrap">
      <table className={`tenant-admin-table${accounts ? '' : ' tenant-admin-users-table'}`}>
        <thead>
          <tr>
            <th>{accounts ? 'Player account' : 'User'}</th>
            {accounts
              ? <><th>Access</th><th>Account ID</th><th>Joined</th></>
              : <><th>Role</th><th>Balance</th><th>In / Out</th><th>Health</th><th>Joined</th><th>Actions</th></>}
          </tr>
        </thead>
        <tbody>
          {users.map((user) => (
            <tr key={user.userId}>
              <td><Identity user={user} /></td>
              {accounts
                ? <>
                    <td><Status user={user} /></td>
                    <td className="tenant-admin-id">{user.userId.slice(0, 8)}…</td>
                    <td>{formatUserJoinedDate(user.createdAt)}</td>
                  </>
                : <>
                      <td>
                        <RoleControl
                          user={user}
                          canChangeRole={canChangeRole}
                          isCurrentUser={user.userId === currentUserId}
                          disabled={updatingRoleId === user.userId}
                          onChange={onRoleChange}
                        />
                      </td>
                    <td className="tenant-admin-money">{formatUserBalance(user.balance, user.currency)}</td>
                    <td className="tenant-admin-cashflow">
                      <span><small>In</small>{formatUserFlow(user.totalDeposited)}</span>
                      <span><small>Out</small>{formatUserFlow(user.totalWithdrawn)}</span>
                    </td>
                    <td>{user.role === 'player' && user.health !== null
                      ? <HealthControl user={user} sessionToken={sessionToken} onReload={onReload} />
                      : '—'}</td>
                    <td>{formatDate(user.createdAt)}</td>
                    <td><UserActions user={user} sessionToken={sessionToken} onReload={onReload} /></td>
                  </>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function UserCards({
  users,
  accounts,
  canChangeRole,
  currentUserId,
  updatingRoleId,
  onRoleChange,
  sessionToken,
  onReload,
}: {
  users: TenantAdminUser[]
  accounts: boolean
  canChangeRole: boolean
  currentUserId: string
  updatingRoleId: string | null
  onRoleChange: (userId: string, role: TenantAdminRole) => void
  sessionToken: string
  onReload: () => void
}) {
  return (
    <div className="tenant-admin-cards">
      {users.map((user) => (
        <article className="tenant-admin-user-card" key={user.userId}>
          <div className="tenant-admin-user-card-head">
            <Identity user={user} />
            {!accounts && (
              <RoleControl
                user={user}
                canChangeRole={canChangeRole}
                isCurrentUser={user.userId === currentUserId}
                disabled={updatingRoleId === user.userId}
                onChange={onRoleChange}
              />
            )}
          </div>
          <div className={`tenant-admin-card-stats${accounts ? '' : ' is-user-card'}`}>
            {accounts
              ? <><span><small>Access</small><Status user={user} /></span><span><small>Account ID</small><b className="tenant-admin-id">{user.userId.slice(0, 8)}…</b></span></>
              : <>
                  <span><small>Balance</small><b>{formatUserBalance(user.balance, user.currency)}</b></span>
                  <span><small>Deposited</small><b>{formatUserFlow(user.totalDeposited)}</b></span>
                  <span><small>Withdrawn</small><b>{formatUserFlow(user.totalWithdrawn)}</b></span>
                </>}
          </div>
          <div className="tenant-admin-card-footer">
            {!accounts && user.role === 'player' && user.health !== null && (
              <span className="tenant-admin-card-health"><small>Health</small><HealthControl user={user} sessionToken={sessionToken} onReload={onReload} /></span>
            )}
            <span>Joined {formatUserJoinedDate(user.createdAt)}</span>
          </div>
          {!accounts && <UserActions user={user} sessionToken={sessionToken} onReload={onReload} />}
        </article>
      ))}
    </div>
  )
}

function Pagination({
  page,
  pageCount,
  pageSize,
  total,
  overall,
  onPage,
  onPageSize,
}: {
  page: number
  pageCount: number
  pageSize: number
  total: number
  overall?: number
  onPage: (page: number) => void
  onPageSize: (size: number) => void
}) {
  const start = total === 0 ? 0 : (page - 1) * pageSize + 1
  const end = Math.min(total, page * pageSize)
  const pages = pageCount <= 7
    ? Array.from({ length: pageCount }, (_, index) => index + 1)
    : Array.from(new Set([1, page - 1, page, page + 1, pageCount]
        .filter((value) => value >= 1 && value <= pageCount))).sort((a, b) => a - b)

  return (
    <div className="tenant-admin-pagination">
      <span>
        <span className="tenant-admin-pagination-showing">Showing </span>
        {start}–{end} of {total.toLocaleString('en-PK')}
        {overall !== undefined && overall !== total && ` (filtered from ${overall.toLocaleString('en-PK')})`}
      </span>
      <div className="tenant-admin-pagination-controls">
        <select value={pageSize} onChange={(event) => onPageSize(Number(event.target.value))} aria-label="Rows per page">
          {[5, 10, 20, 50, 100].map((size) => <option key={size} value={size}>{size} / page</option>)}
        </select>
        <button disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label="Previous page">
          <ChevronLeft size={15} />
        </button>
        <div className="tenant-admin-page-numbers">
          {pages.map((value, index) => (
            <span className="tenant-admin-page-number-wrap" key={value}>
              {index > 0 && value - pages[index - 1] > 1 && <i aria-hidden="true">…</i>}
              <button
                className={value === page ? 'current' : ''}
                aria-current={value === page ? 'page' : undefined}
                onClick={() => onPage(value)}
              >
                {value}
              </button>
            </span>
          ))}
        </div>
        <span className="tenant-admin-page-counter">{page} / {pageCount}</span>
        <button disabled={page >= pageCount} onClick={() => onPage(page + 1)} aria-label="Next page">
          <ChevronRight size={15} />
        </button>
      </div>
    </div>
  )
}

function Directory({
  users,
  accounts,
  isSuperadmin,
  currentUserId,
  sessionToken,
  onRoleChange,
  onReload,
}: {
  users: TenantAdminUser[]
  accounts: boolean
  isSuperadmin: boolean
  currentUserId: string
  sessionToken: string
  onRoleChange: (userId: string, role: TenantAdminRole) => Promise<void>
  onReload: () => void
}) {
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<'all' | 'active' | 'revoked' | 'players' | 'staff' | 'banned'>('all')
  const [sort, setSort] = useState<'newest' | 'oldest' | 'balance' | 'deposited' | 'withdrawn'>('newest')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)
  const [updatingRoleId, setUpdatingRoleId] = useState<string | null>(null)
  const [pendingRoleChange, setPendingRoleChange] = useState<{
    user: TenantAdminUser
    role: TenantAdminRole
  } | null>(null)
  const visible = useMemo(() => {
    const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean)
    return users
      .filter((user) => filter === 'all' ||
        (filter === 'players' ? user.role === 'player' :
          filter === 'staff' ? user.role === 'admin' || user.role === 'superadmin' :
            filter === 'banned' ? user.isBanned : user.status === filter))
      .filter((user) => {
        const searchable = [
          user.displayName,
          user.username,
          user.username && `@${user.username}`,
          user.email,
          user.phone,
          user.phone?.replace(/\D/g, ''),
          user.userId,
          user.role,
        ].filter(Boolean).join(' ').toLowerCase()
        return terms.every((term) => searchable.includes(term))
      })
      .sort((a, b) => sort === 'newest'
        ? Date.parse(b.createdAt) - Date.parse(a.createdAt)
        : sort === 'oldest'
          ? Date.parse(a.createdAt) - Date.parse(b.createdAt)
          : sort === 'balance'
            ? Number(b.balance || 0) - Number(a.balance || 0)
            : sort === 'deposited'
              ? Number(b.totalDeposited || 0) - Number(a.totalDeposited || 0)
              : Number(b.totalWithdrawn || 0) - Number(a.totalWithdrawn || 0))
  }, [users, query, filter, sort])
  const pageCount = Math.max(1, Math.ceil(visible.length / pageSize))
  const currentPage = Math.min(page, pageCount)
  const pageUsers = visible.slice((currentPage - 1) * pageSize, currentPage * pageSize)

  function updateQuery(value: string) {
    setQuery(value)
    setPage(1)
  }

  function updateFilter(value: typeof filter) {
    setFilter(value)
    setPage(1)
  }

  async function changeUserRole(userId: string, role: TenantAdminRole) {
    setUpdatingRoleId(userId)
    try {
      await onRoleChange(userId, role)
    } finally {
      setUpdatingRoleId(null)
    }
  }

  function requestRoleChange(userId: string, role: TenantAdminRole) {
    const user = users.find((candidate) => candidate.userId === userId)
    if (user) setPendingRoleChange({ user, role })
  }

  const filters = accounts
    ? ['all', 'active', 'revoked'] as const
    : ['all', 'players', 'staff', 'banned'] as const
  const filterCount = (value: typeof filters[number]) => {
    if (value === 'all') return users.length
    if (value === 'players') return users.filter((user) => user.role === 'player').length
    if (value === 'staff') return users.filter((user) => user.role !== 'player').length
    if (value === 'banned') return users.filter((user) => user.isBanned).length
    return users.filter((user) => user.status === value).length
  }
  const filterLabel = (value: typeof filters[number]) => value[0].toUpperCase() + value.slice(1)

  const title = accounts ? 'Player Accounts' : 'All Users'
  return (
    <div className={`tenant-admin-page${accounts ? '' : ' tenant-admin-users-page'}`}>
      <div className="tenant-admin-page-heading">
        <div>
          <p className="tenant-admin-eyebrow">{accounts ? 'Account Management' : 'User Management'}</p>
          <h1>{title}</h1>
          <p>{accounts
            ? `${users.length.toLocaleString('en-PK')} player accounts in this tenant.`
            : `${users.length.toLocaleString('en-PK')} accounts`}</p>
        </div>
        {accounts && (
          <button className="tenant-admin-refresh" onClick={onReload} aria-label={`Refresh ${title}`}>
            <RefreshCw size={16} /><span>Refresh</span>
          </button>
        )}
      </div>
      <section className="tenant-admin-directory">
        <div className="tenant-admin-users-toolbar">
          <div className="tenant-admin-filter-pills" aria-label="Filter users">
            {filters.map((value) => (
              <button
                className={filter === value ? 'selected' : ''}
                key={value}
                onClick={() => updateFilter(value)}
              >
                {filterLabel(value)}
                <span>{filterCount(value)}</span>
              </button>
            ))}
          </div>
          <div className="tenant-admin-list-toolbar">
          <label className="tenant-admin-search">
            <Search size={16} />
            <input
              value={query}
              onChange={(event) => updateQuery(event.target.value)}
              placeholder="Name, @handle, email, phone or ID"
              aria-label={`Search ${title.toLowerCase()}`}
            />
          </label>
          <select value={sort} onChange={(event) => {
            const value = event.target.value
            if (value === 'newest' || value === 'oldest' || value === 'balance' ||
              value === 'deposited' || value === 'withdrawn') {
              setSort(value)
              setPage(1)
            }
          }} aria-label="Sort users">
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
            {!accounts && <>
              <option value="balance">Highest balance</option>
              <option value="deposited">Most deposited</option>
              <option value="withdrawn">Most withdrawn</option>
            </>}
          </select>
          </div>
        </div>
        {pageUsers.length
          ? <>
              <UserTable
                users={pageUsers}
                accounts={accounts}
                canChangeRole={isSuperadmin}
                currentUserId={currentUserId}
                updatingRoleId={updatingRoleId}
                onRoleChange={requestRoleChange}
                sessionToken={sessionToken}
                onReload={onReload}
              />
              <UserCards
                users={pageUsers}
                accounts={accounts}
                canChangeRole={isSuperadmin}
                currentUserId={currentUserId}
                updatingRoleId={updatingRoleId}
                onRoleChange={requestRoleChange}
                sessionToken={sessionToken}
                onReload={onReload}
              />
              <div className="tenant-admin-users-pagination">
                <Pagination
                  page={currentPage}
                  pageCount={pageCount}
                  pageSize={pageSize}
                  total={visible.length}
                  overall={users.length}
                  onPage={setPage}
                  onPageSize={(size) => { setPageSize(size); setPage(1) }}
                />
              </div>
            </>
          : <p className="tenant-admin-empty">{users.length ? 'No accounts match your filters.' : 'No player accounts have joined this tenant yet.'}</p>}
      </section>
      {pendingRoleChange && (
        <ChangeRoleDialog
          user={pendingRoleChange.user}
          nextRole={pendingRoleChange.role}
          onConfirm={() => changeUserRole(pendingRoleChange.user.userId, pendingRoleChange.role)}
          onClose={() => setPendingRoleChange(null)}
          onReload={onReload}
        />
      )}
    </div>
  )
}

const financeStatusOptions: Record<TenantAdminFinanceKind, Array<{ value: TenantAdminFinanceStatus; label: string }>> = {
  deposits: [
    { value: 'all', label: 'All' },
    { value: 'pending', label: 'Pending' },
    { value: 'confirmed', label: 'Confirmed' },
    { value: 'declined', label: 'Declined' },
  ],
  withdrawals: [
    { value: 'all', label: 'All' },
    { value: 'pending', label: 'To pay' },
    { value: 'processing', label: 'With gateway' },
    { value: 'held', label: 'Held' },
    { value: 'completed', label: 'Paid' },
    { value: 'rejected', label: 'Rejected' },
  ],
}

function FinanceIdentity({ row }: { row: TenantAdminFinanceRow }) {
  const [failed, setFailed] = useState(false)
  const label = row.displayName || row.username || row.email || row.userId.slice(0, 8)
  const initials = label.split(/[\s._@-]+/).filter(Boolean).slice(0, 2)
    .map((part) => part[0].toUpperCase()).join('') || 'P'
  return (
    <div className="tenant-admin-identity">
      <span className="tenant-admin-avatar">
        {row.avatarUrl && !failed
          ? <img src={row.avatarUrl} alt="" onError={() => setFailed(true)} />
          : initials}
      </span>
      <span className="tenant-admin-identity-copy">
        <strong title={label}>{label}</strong>
        <small>{row.username ? `@${row.username}` : row.email || 'Player'}</small>
        <small>{row.userId.slice(0, 8)}</small>
      </span>
    </div>
  )
}

function FinanceStatus({ status, held = false }: { status: string; held?: boolean }) {
  const label = held ? 'Held' : status === 'cancelled' ? 'Declined' : status
  const style = held ? 'held' : status === 'confirmed' || status === 'completed'
    ? 'success'
    : status === 'pending' || status === 'processing'
      ? 'pending'
      : 'failed'
  return <span className={`tenant-admin-finance-status ${style}`}>{label}</span>
}

const financeGatewayLabels: Record<string, string> = {
  jazzcash: 'JazzCash',
  easypaisa: 'Easypaisa',
  crypto_usdt: 'USDT',
  crypto_eth: 'ETH',
  solidpay: 'SolidPay',
}

const financeGatewayLogos: Record<string, string> = {
  jazzcash: '/brand/payments/jazzcash.png',
  easypaisa: '/brand/payments/easypaisa.png',
  crypto_usdt: '/brand/payments/usdt.svg',
  crypto_eth: '/brand/payments/eth.svg',
}

function FinancePayment({
  gateway,
  label,
  detail,
}: {
  gateway: string | null | undefined
  label: string | null | undefined
  detail?: string | null
}) {
  const [logoFailed, setLogoFailed] = useState(false)
  const gatewayKey = gateway?.toLowerCase() ?? ''
  const logo = financeGatewayLogos[gatewayKey]
  const gatewayLabel = gateway
    ? financeGatewayLabels[gatewayKey] ?? gateway
    : 'Manual'
  const title = label || gatewayLabel
  return (
    <div className="tenant-admin-finance-payment">
      {logo && !logoFailed
        ? <img src={logo} alt="" onError={() => setLogoFailed(true)} />
        : <span className="tenant-admin-finance-payment-fallback">{gatewayLabel.slice(0, 2).toUpperCase()}</span>}
      <span>
        <strong title={title}>{title}</strong>
          <small title={detail || gatewayLabel}>{detail || gatewayLabel}</small>
      </span>
    </div>
  )
}

function FinanceReviewActions({
  row,
  onReview,
}: {
  row: TenantAdminFinanceRow
  onReview: (decision: 'approve' | 'reject') => void
}) {
  if (row.status !== 'pending' || !row.canReview) return <span className="tenant-admin-muted">—</span>
  return (
    <div className="tenant-admin-review-actions">
      <button className="is-confirm" onClick={() => onReview('approve')}>Approve</button>
      <button className="is-reject" onClick={() => onReview('reject')}>Reject</button>
    </div>
  )
}

function FinanceProofThumbnail({
  row,
  onOpen,
}: {
  row: TenantAdminFinanceRow
  onOpen: (row: TenantAdminFinanceRow) => void
}) {
  if (!row.proofUrl) {
    return row.hasProof
      ? <button className="tenant-admin-proof-button" onClick={() => onOpen(row)}><Eye size={14} /> View</button>
      : <span className="tenant-admin-muted">—</span>
  }
  return (
    <button
      className="tenant-admin-proof-thumbnail"
      type="button"
      onClick={() => onOpen(row)}
      aria-label={`View payment proof from ${row.displayName || row.username || row.userId.slice(0, 8)}`}
    >
      <img src={row.proofUrl} alt="" loading="lazy" decoding="async" />
    </button>
  )
}

function formatDateTime(value: string) {
  return new Date(value).toLocaleString('en-PK', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function Finance({
  sessionToken,
  canReviewRequests,
}: {
  sessionToken: string
  canReviewRequests: boolean
}) {
  const [kind, setKind] = useState<TenantAdminFinanceKind>('deposits')
  const [status, setStatus] = useState<TenantAdminFinanceStatus>('all')
  const [search, setSearch] = useState('')
  const [appliedSearch, setAppliedSearch] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)
  const [data, setData] = useState<TenantAdminFinancePage | null>(null)
  const [summary, setSummary] = useState<TenantAdminFinanceSummary | null>(null)
  const [summaryError, setSummaryError] = useState('')
  const [loadedKey, setLoadedKey] = useState('')
  const [failure, setFailure] = useState<{ key: string; message: string } | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const [proofDialog, setProofDialog] = useState<{
    row: TenantAdminFinanceRow
    url?: string
    loading: boolean
    error?: string
  } | null>(null)
  const [reviewDialog, setReviewDialog] = useState<{
    row: TenantAdminFinanceRow
    decision: 'approve' | 'reject'
  } | null>(null)
  const [reviewSaving, setReviewSaving] = useState(false)
  const [reviewError, setReviewError] = useState('')
  const proofRows = useMemo(
    () => kind === 'deposits' ? data?.rows.filter((row) => row.hasProof) ?? [] : [],
    [data, kind],
  )
  const requestKey = `${sessionToken}:${kind}:${page}:${pageSize}:${status}:${appliedSearch}:${reloadKey}`
  const loading = loadedKey !== requestKey
  const error = failure?.key === requestKey ? failure.message : ''

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setAppliedSearch(search.trim())
      setPage(1)
    }, 300)
    return () => window.clearTimeout(timer)
  }, [search])

  useEffect(() => {
    let active = true
    void getTenantAdminFinanceSummary(sessionToken).then((result) => {
      if (active) {
        setSummary(result)
        setSummaryError('')
      }
    }).catch((requestError: unknown) => {
      if (active) {
        setSummaryError(requestError instanceof Error ? requestError.message : 'Unable to load finance totals.')
      }
    })
    return () => { active = false }
  }, [sessionToken, reloadKey])

  useEffect(() => {
    let active = true
    void getTenantAdminFinancePage(sessionToken, kind, {
      page,
      pageSize,
      status,
      query: appliedSearch,
    }).then((result) => {
      if (active) {
        setData(result)
        setSummary((current) => current ? { ...current, [kind]: result.counts } : current)
      }
    }).catch((requestError: unknown) => {
      if (active) {
        setFailure({
          key: requestKey,
          message: requestError instanceof Error ? requestError.message : 'Unable to load finance records.',
        })
      }
    }).finally(() => {
      if (active) setLoadedKey(requestKey)
    })
    return () => { active = false }
  }, [sessionToken, kind, page, pageSize, status, appliedSearch, reloadKey, requestKey])

  const openProof = useCallback(async (row: TenantAdminFinanceRow) => {
    if (row.proofUrl) {
      setProofDialog({ row, url: row.proofUrl, loading: false })
      return
    }
    setProofDialog({ row, loading: true })
    try {
      const result = await getTenantAdminDepositProof(sessionToken, row.id)
      setProofDialog({ row, url: result.proofUrl, loading: false })
    } catch (requestError) {
      setProofDialog({
        row,
        loading: false,
        error: requestError instanceof Error ? requestError.message : 'Unable to load deposit proof.',
      })
    }
  }, [sessionToken])

  const moveProof = useCallback((direction: -1 | 1) => {
    if (!proofDialog || proofRows.length < 2) return
    const currentIndex = proofRows.findIndex((row) => row.id === proofDialog.row.id)
    if (currentIndex < 0) return
    const nextIndex = (currentIndex + direction + proofRows.length) % proofRows.length
    void openProof(proofRows[nextIndex])
  }, [openProof, proofDialog, proofRows])

  function openReview(row: TenantAdminFinanceRow, decision: 'approve' | 'reject') {
    setReviewError('')
    setReviewDialog({ row, decision })
  }

  async function submitReview() {
    if (!reviewDialog) return
    const currentReview = reviewDialog
    setReviewSaving(true)
    setReviewError('')
    try {
      await reviewTenantAdminFinance(sessionToken, {
        kind: kind === 'deposits' ? 'deposit' : 'withdrawal',
        id: currentReview.row.id,
        decision: currentReview.decision,
      })
      setReviewDialog(null)
      setProofDialog(null)
      setReloadKey((value) => value + 1)
    } catch (requestError) {
      setReviewError(requestError instanceof Error ? requestError.message : 'Unable to review this finance request.')
    } finally {
      setReviewSaving(false)
    }
  }

  useEffect(() => {
    if (!proofDialog && !reviewDialog) return
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        if (reviewDialog && !reviewSaving) setReviewDialog(null)
        else if (proofDialog && !reviewDialog) setProofDialog(null)
      } else if (proofDialog && !reviewDialog && event.key === 'ArrowLeft') {
        event.preventDefault()
        moveProof(-1)
      } else if (proofDialog && !reviewDialog && event.key === 'ArrowRight') {
        event.preventDefault()
        moveProof(1)
      }
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.body.style.overflow = previousOverflow
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [moveProof, proofDialog, reviewDialog, reviewSaving])

  const counts = data?.counts
  const pageCount = data?.totalPages ?? 1
  const title = kind === 'deposits' ? 'Deposits' : 'Withdrawals'
  const financeSummaryCards = [
    { label: 'Pending Deposits', value: summary?.deposits.pending, tone: 'sky' },
    { label: 'Confirmed Deposits', value: summary?.deposits.confirmed, tone: 'green' },
    { label: 'Withdrawals to Pay', value: summary?.withdrawals.pending, tone: 'indigo' },
    { label: 'Paid Withdrawals', value: summary?.withdrawals.completed, tone: 'green' },
  ]
  return (
    <div className="tenant-admin-page">
      <div className="tenant-admin-page-heading">
        <div>
          <p className="tenant-admin-eyebrow">Finance</p>
          <h1>Deposits &amp; Withdrawals</h1>
          <p>Review money movement, process pending requests, and search the full ledger.</p>
        </div>
        <button className="tenant-admin-refresh" onClick={() => setReloadKey((value) => value + 1)} aria-label="Refresh finance">
          <RefreshCw size={16} /><span>Refresh</span>
        </button>
      </div>
      <div className="tenant-admin-finance-summary">
        {financeSummaryCards.map(({ label, value, tone }) => (
          <article key={label}>
            <span>{label}</span>
            <strong className={`tone-${tone}`}>{value?.toLocaleString('en-PK') ?? '—'}</strong>
          </article>
        ))}
      </div>
      <div className="tenant-admin-finance-tabs" role="tablist" aria-label="Finance records">
        {(['deposits', 'withdrawals'] as const).map((tab) => (
          <button
            key={tab}
            role="tab"
            aria-selected={kind === tab}
            className={kind === tab ? 'selected' : ''}
            onClick={() => { setKind(tab); setStatus('all'); setPage(1); setData(null) }}
          >
            {tab === 'deposits' ? 'Deposits' : 'Withdrawals'}
            <span>{summary?.[tab]?.all ?? (tab === kind ? counts?.all : undefined) ?? '—'}</span>
          </button>
        ))}
      </div>
      {summaryError && (
        <div className="tenant-admin-error" role="alert">
          <span>Finance totals could not be loaded: {summaryError}</span>
          <button onClick={() => setReloadKey((value) => value + 1)}>Retry totals</button>
        </div>
      )}

      <p className="tenant-admin-finance-note">
        {kind === 'deposits'
          ? 'Manual deposits need a screenshot check before you approve or reject. Gateway deposits settle themselves — sync one only if a confirmation looks stuck.'
          : 'The balance is already deducted on every request. Manual payouts — including held players and gateway payouts that failed — wait for you to send the money and mark them complete; rejecting refunds the player. Nothing is refunded automatically.'}
      </p>

      <section className="tenant-admin-directory">
        <div className="tenant-admin-list-toolbar">
          <div
            className={`tenant-admin-finance-filters${kind === 'deposits' ? ' is-deposits' : ''}`}
            role="group"
            aria-label={`Filter ${title.toLowerCase()}`}
          >
            {financeStatusOptions[kind].map((option) => (
              <button
                key={option.value}
                className={status === option.value ? 'selected' : ''}
                aria-pressed={status === option.value}
                onClick={() => { setStatus(option.value); setPage(1) }}
              >
                {option.label}
                <span>{counts?.[option.value] ?? (option.value === 'all' ? counts?.all : undefined) ?? 0}</span>
              </button>
            ))}
          </div>
          <label className="tenant-admin-search">
            <Search size={16} />
            <input
              type="search"
              value={search}
              onChange={(event) => { setSearch(event.target.value); setPage(1) }}
              placeholder={kind === 'deposits'
                ? 'Player, phone, TID, reference or amount'
                : 'Player, wallet, reference or amount'}
              aria-label={`Search ${title.toLowerCase()}`}
            />
          </label>
        </div>
        {error && (
          <div className="tenant-admin-error" role="alert">
            <span>{error}</span>
            <button onClick={() => setReloadKey((value) => value + 1)}>Try again</button>
          </div>
        )}
        {loading && !data
          ? <TenantAdminSkeleton page="finance" />
          : data && data.rows.length > 0
            ? <>
                <div className={`tenant-admin-table-wrap${loading ? ' is-loading' : ''}`}>
                  <table className="tenant-admin-table tenant-admin-finance-table">
                    <thead>
                      <tr>
                        <th>User</th><th className="is-right">Amount</th>
                        <th>{kind === 'deposits' ? 'Pay to' : 'Payout to'}</th><th>Status</th>
                        {kind === 'deposits' && <th>Proof</th>}
                        <th>{kind === 'deposits' ? 'Date' : 'Requested'}</th><th className="is-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.rows.map((row) => (
                        <tr key={row.id}>
                          <td><FinanceIdentity row={row} /></td>
                          <td className="tenant-admin-money is-right">
                            <strong>{Number(row.amount).toLocaleString('en-PK', { maximumFractionDigits: 2 })}</strong>
                            <small className="tenant-admin-cell-sub">{row.currency}</small>
                          </td>
                          <td>
                            <FinancePayment
                              gateway={kind === 'deposits' ? row.gateway : row.method}
                              label={kind === 'deposits'
                                ? row.paymentLabel || row.gateway
                                : financeGatewayLabels[row.method || ''] || row.method}
                              detail={kind === 'deposits' ? undefined : row.destination}
                            />
                          </td>
                          <td><FinanceStatus status={row.status} held={kind === 'withdrawals' && row.held} /></td>
                          {kind === 'deposits' && <td><FinanceProofThumbnail row={row} onOpen={(proofRow) => void openProof(proofRow)} /></td>}
                          <td className="tenant-admin-finance-date">
                            <span>{new Date(row.createdAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}</span>
                            <small>{new Date(row.createdAt).toLocaleTimeString('en-PK', { hour: '2-digit', minute: '2-digit' })}</small>
                          </td>
                          <td className="is-right">
                            {canReviewRequests
                              ? <FinanceReviewActions row={row} onReview={(decision) => openReview(row, decision)} />
                              : <span className="tenant-admin-muted">—</span>}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className={`tenant-admin-finance-cards${loading ? ' is-loading' : ''}`}>
                  {data.rows.map((row) => (
                    <article className="tenant-admin-finance-card" key={row.id}>
                      <div className="tenant-admin-finance-card-head">
                        <FinanceIdentity row={row} />
                        <span className="tenant-admin-finance-card-amount">
                          <strong>{Number(row.amount).toLocaleString('en-PK', { maximumFractionDigits: 2 })}</strong>
                          <small>{row.currency}</small>
                        </span>
                      </div>
                      <div className="tenant-admin-finance-card-payto">
                        <FinancePayment
                          gateway={kind === 'deposits' ? row.gateway : row.method}
                          label={kind === 'deposits'
                            ? row.paymentLabel || row.gateway
                            : financeGatewayLabels[row.method || ''] || row.method}
                          detail={kind === 'deposits' ? undefined : row.destination}
                        />
                        <FinanceStatus status={row.status} held={kind === 'withdrawals' && row.held} />
                      </div>
                      <div className="tenant-admin-finance-card-footer">
                        <span>{formatDateTime(row.createdAt)}</span>
                        <div>
                          {kind === 'deposits' && row.hasProof && (
                            <FinanceProofThumbnail row={row} onOpen={(proofRow) => void openProof(proofRow)} />
                          )}
                          {canReviewRequests && row.status === 'pending' && row.canReview && (
                            <FinanceReviewActions row={row} onReview={(decision) => openReview(row, decision)} />
                          )}
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
                <div className="tenant-admin-finance-pagination">
                  <Pagination
                    page={data.page}
                    pageCount={pageCount}
                    pageSize={data.pageSize}
                    total={data.total}
                    onPage={setPage}
                    onPageSize={(size) => { setPageSize(size); setPage(1) }}
                  />
                </div>
              </>
            : !loading && <p className="tenant-admin-empty">No {title.toLowerCase()} match these filters.</p>}
      </section>
      {proofDialog && (
        <div
          className="tenant-admin-modal-backdrop tenant-admin-proof-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !reviewDialog) setProofDialog(null)
          }}
        >
          <section
            className="tenant-admin-proof-modal tenant-admin-proof-viewer"
            role="dialog"
            aria-modal="true"
            aria-label="Payment proof"
            onClick={(event) => event.stopPropagation()}
          >
            <header>
              <div className="tenant-admin-proof-heading">
                <div className="tenant-admin-proof-title">
                  <h2>{proofDialog.row.displayName || proofDialog.row.username || proofDialog.row.userId.slice(0, 8)}</h2>
                  <FinanceStatus status={proofDialog.row.status} />
                </div>
                <p>
                  {proofDialog.row.username ? `@${proofDialog.row.username}` : 'No username'}
                  <span> · </span>
                  {formatMoney(proofDialog.row.amount, proofDialog.row.currency)}
                  {(proofDialog.row.senderReference || proofDialog.row.gatewayReference) &&
                    <span> · TID {proofDialog.row.senderReference || proofDialog.row.gatewayReference}</span>}
                </p>
              </div>
              <div className="tenant-admin-proof-actions">
                {canReviewRequests && proofDialog.row.status === 'pending' && proofDialog.row.canReview && (
                  <>
                    <button className="is-confirm" onClick={() => openReview(proofDialog.row, 'approve')}>Approve</button>
                    <button className="is-reject" onClick={() => openReview(proofDialog.row, 'reject')}>Reject</button>
                  </>
                )}
                <button className="tenant-admin-proof-close" onClick={() => setProofDialog(null)} aria-label="Close proof">
                  <X size={18} />
                </button>
              </div>
            </header>
            <div className="tenant-admin-proof-image-area">
              {proofDialog.loading
                ? <div className="tenant-admin-loading">Loading proof…</div>
                : proofDialog.error
                  ? <p className="tenant-admin-error" role="alert">{proofDialog.error}</p>
                  : proofDialog.url
                    ? <img src={proofDialog.url} alt={`Payment proof from ${proofDialog.row.displayName || proofDialog.row.username || 'player'}`} />
                    : <div className="tenant-admin-proof-empty">No screenshot was attached to this deposit.</div>}
            </div>
            <footer className="tenant-admin-proof-viewer-footer">
              <button type="button" onClick={() => moveProof(-1)} disabled={proofRows.length < 2}>
                <ChevronLeft size={16} /> Previous
              </button>
              <span>{Math.max(1, proofRows.findIndex((row) => row.id === proofDialog.row.id) + 1)} of {proofRows.length}</span>
              <button type="button" onClick={() => moveProof(1)} disabled={proofRows.length < 2}>
                Next <ChevronRight size={16} />
              </button>
            </footer>
          </section>
        </div>
      )}
      {reviewDialog && (
        <div
          className="tenant-admin-modal-backdrop tenant-admin-review-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !reviewSaving) setReviewDialog(null)
          }}
        >
          <section
            className="tenant-admin-review-confirm"
            role="alertdialog"
            aria-modal="true"
            aria-label={`${reviewDialog.decision === 'approve' ? 'Approve' : 'Reject'} ${kind === 'deposits' ? 'deposit' : 'withdrawal'}`}
            onClick={(event) => event.stopPropagation()}
          >
            <div className={`tenant-admin-review-icon ${reviewDialog.decision === 'approve' ? 'is-confirm' : 'is-reject'}`}>
              {reviewDialog.decision === 'approve' ? <Check size={21} /> : <X size={21} />}
            </div>
            <h2>
              {reviewDialog.decision === 'approve'
                ? kind === 'deposits' ? 'Approve this deposit?' : 'Complete this withdrawal?'
                : kind === 'deposits' ? 'Reject this deposit?' : 'Reject this withdrawal?'}
            </h2>
            <p className="tenant-admin-review-description">
              {kind === 'deposits'
                ? reviewDialog.decision === 'approve'
                  ? 'The payment will be confirmed as Actual and the player wallet will be credited immediately.'
                  : 'The payment will be rejected and the player wallet will not be credited.'
                : reviewDialog.decision === 'approve'
                  ? 'Mark this withdrawal as paid. The player balance remains debited.'
                  : 'The withdrawal will be rejected and the player wallet will be refunded.'}
            </p>
            {reviewError && <p className="tenant-admin-error" role="alert">{reviewError}</p>}
            <div className="tenant-admin-review-modal-actions">
              <button className="tenant-admin-review-cancel" onClick={() => setReviewDialog(null)} disabled={reviewSaving}>Keep pending</button>
              <button
                className={reviewDialog.decision === 'approve' ? 'is-confirm' : 'is-reject'}
                onClick={() => void submitReview()}
                disabled={reviewSaving}
              >
                {reviewSaving
                  ? <><RefreshCw size={15} className="is-spinning" /> Processing</>
                  : reviewDialog.decision === 'approve' ? 'Confirm approval' : 'Confirm rejection'}
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  )
}

const tenantDiscordEvents: Array<{ key: TenantDiscordEvent; kind: TenantDiscordKind; label: string }> = [
  { key: 'deposit_requested', kind: 'deposit', label: 'New deposit request' },
  { key: 'deposit_confirmed', kind: 'deposit', label: 'Deposit confirmed' },
  { key: 'deposit_failed', kind: 'deposit', label: 'Deposit failed / cancelled' },
  { key: 'withdrawal_requested', kind: 'withdrawal', label: 'New withdrawal request' },
  { key: 'withdrawal_completed', kind: 'withdrawal', label: 'Withdrawal completed' },
  { key: 'withdrawal_failed', kind: 'withdrawal', label: 'Withdrawal failed / rejected' },
]

function TenantDiscordNotificationsCard({
  initial,
  sessionToken,
}: {
  initial: TenantDiscordSettings
  sessionToken: string
}) {
  const [settings, setSettings] = useState(initial)
  const [saved, setSaved] = useState(initial)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [revealed, setRevealed] = useState<Record<TenantDiscordKind, boolean>>({
    deposit: false,
    withdrawal: false,
  })
  const [testing, setTesting] = useState<TenantDiscordKind | null>(null)
  const [testResult, setTestResult] = useState<Partial<Record<TenantDiscordKind, { ok: boolean; text: string }>>>({})
  const dirty = JSON.stringify(settings) !== JSON.stringify(saved)
  const webhookPattern = /^https:\/\/(?:(?:ptb|canary)\.)?discord(?:app)?\.com\/api\/webhooks\/\d{5,25}\/[\w-]{20,120}\/?$/
  const depositUrl = settings.deposit_webhook_url.trim()
  const withdrawalUrl = settings.withdrawal_webhook_url.trim()
  const depositError = depositUrl && !webhookPattern.test(depositUrl)
    ? 'Enter a valid Discord webhook URL.'
    : ''
  const withdrawalError = withdrawalUrl && !webhookPattern.test(withdrawalUrl)
    ? 'Enter a valid Discord webhook URL.'
    : ''
  const enabledError = settings.enabled && !depositUrl && !withdrawalUrl
    ? 'Add at least one webhook URL before turning notifications on.'
    : ''
  const hasErrors = Boolean(depositError || withdrawalError || enabledError)

  function update(patch: Partial<TenantDiscordSettings>) {
    setSettings((current) => ({ ...current, ...patch }))
    setNotice('')
    setError('')
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!dirty || hasErrors || saving) return
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const next = await updateTenantAdminDiscordSettings(sessionToken, settings)
      setSettings(next)
      setSaved(next)
      setNotice(next.enabled ? 'Saved. Tenant notifications are on.' : 'Saved. Tenant notifications are off.')
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to save Discord settings.')
    } finally {
      setSaving(false)
    }
  }

  async function sendTest(kind: TenantDiscordKind, url: string) {
    setTesting(kind)
    setTestResult((current) => ({ ...current, [kind]: undefined }))
    try {
      await testTenantAdminDiscordWebhook(sessionToken, kind, url)
      setTestResult((current) => ({ ...current, [kind]: { ok: true, text: 'Test message sent. Check the channel.' } }))
    } catch (requestError) {
      setTestResult((current) => ({
        ...current,
        [kind]: {
          ok: false,
          text: requestError instanceof Error ? requestError.message : 'Unable to send test message.',
        },
      }))
    } finally {
      setTesting(null)
    }
  }

  return (
    <section className="tenant-admin-settings-card tenant-admin-discord-card">
      <div className="tenant-admin-discord-heading">
        <div>
          <p className="tenant-admin-eyebrow">Notifications</p>
          <h2>Discord</h2>
          <p>
            Send this tenant&apos;s deposits and withdrawals to Discord. Create a webhook from
            channel Settings → Integrations → Webhooks, then paste its URL below.
          </p>
        </div>
        <button
          className={`tenant-admin-discord-toggle${settings.enabled ? ' is-on' : ''}`}
          type="button"
          role="switch"
          aria-checked={settings.enabled}
          disabled={saving}
          onClick={() => update({ enabled: !settings.enabled })}
        >
          <span aria-hidden="true" />{settings.enabled ? 'On' : 'Off'}
        </button>
      </div>
      <form className="tenant-admin-discord-form" onSubmit={(event) => void save(event)}>
        <div className="tenant-admin-discord-grid">
          {([
            { kind: 'deposit', key: 'deposit_webhook_url', label: 'Deposits webhook', error: depositError },
            { kind: 'withdrawal', key: 'withdrawal_webhook_url', label: 'Withdrawals webhook', error: withdrawalError },
          ] as const).map(({ kind, key, label, error: fieldError }) => {
            const url = settings[key].trim()
            const result = testResult[kind]
            return (
              <section className="tenant-admin-discord-channel" key={kind}>
                <label htmlFor={`tenant-discord-${kind}`}>{label}</label>
                <div className="tenant-admin-discord-input">
                  <input
                    id={`tenant-discord-${kind}`}
                    type={revealed[kind] ? 'text' : 'password'}
                    value={settings[key]}
                    onChange={(event) => update({ [key]: event.target.value })}
                    placeholder="https://discord.com/api/webhooks/..."
                    autoComplete="off"
                    spellCheck={false}
                    disabled={saving}
                  />
                  <button
                    type="button"
                    aria-label={revealed[kind] ? 'Hide webhook URL' : 'Show webhook URL'}
                    onClick={() => setRevealed((current) => ({ ...current, [kind]: !current[kind] }))}
                  >
                    {revealed[kind] ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
                {fieldError
                  ? <p className="tenant-admin-discord-field-error">{fieldError}</p>
                  : <p className="tenant-admin-discord-hint">
                      {url ? 'Webhook URL is configured.' : 'Leave blank to disable this notification channel.'}
                    </p>}
                <div className="tenant-admin-discord-events">
                  {tenantDiscordEvents.filter((item) => item.kind === kind).map((item) => (
                    <label key={item.key}>
                      <input
                        type="checkbox"
                        checked={settings.events[item.key]}
                        disabled={saving}
                        onChange={(event) => update({
                          events: { ...settings.events, [item.key]: event.target.checked },
                        })}
                      />
                      {item.label}
                    </label>
                  ))}
                </div>
                <div className="tenant-admin-discord-test-row">
                  <button
                    type="button"
                    disabled={!url || Boolean(fieldError) || testing !== null || saving}
                    onClick={() => void sendTest(kind, url)}
                  >
                    {testing === kind ? 'Sending…' : 'Send test'}
                  </button>
                  {result && (
                    <span className={result.ok ? 'is-success' : 'is-error'} role="status">{result.text}</span>
                  )}
                </div>
              </section>
            )
          })}
        </div>
        {enabledError && <p className="tenant-admin-discord-field-error" role="alert">{enabledError}</p>}
        {error && <p className="tenant-admin-discord-message is-error" role="alert">{error}</p>}
        {notice && !dirty && <p className="tenant-admin-discord-message is-success" role="status">{notice}</p>}
        <div className="tenant-admin-discord-footer">
          {dirty && (
            <button type="button" className="tenant-admin-discord-discard" disabled={saving} onClick={() => {
              setSettings(saved)
              setError('')
              setNotice('')
            }}>
              Discard
            </button>
          )}
          <button type="submit" className="tenant-admin-save-button" disabled={!dirty || hasErrors || saving}>
            {saving ? 'Saving…' : 'Save Discord settings'}
          </button>
        </div>
      </form>
    </section>
  )
}

function settingsLoadError(error: unknown, subject: string) {
  if (error instanceof ApiError) {
    const requestId = error.requestId ? `, request ${error.requestId}` : ''
    return `${subject} failed (HTTP ${error.status}, ${error.code}${requestId}): ${error.message}`
  }
  return `${subject} failed: ${error instanceof Error ? error.message : 'Unknown error.'}`
}

function getSupportContactErrors(contacts: TenantSupportContacts) {
  const errors: Partial<Record<keyof TenantSupportContacts, string>> = {}
  const email = contacts.email.trim()
  if (email && (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
    errors.email = 'Enter a valid email address.'
  }

  for (const key of ['phone', 'whatsapp'] as const) {
    const contact = contacts[key].trim()
    if (!contact) continue
    const digitCount = contact.replace(/\D/g, '').length
    if (
      contact.length > 40 ||
      !/^\+?[\d\s()-]+$/.test(contact) ||
      digitCount < 7 ||
      digitCount > 15
    ) {
      errors[key] = 'Use 7–15 digits and only +, spaces, parentheses, or hyphens.'
    }
  }

  const telegram = contacts.telegram.trim()
    .replace(/^(https?:\/\/)?(www\.)?(t|telegram)\.me\//i, '')
    .replace(/^@/, '')
    .replace(/\/+$/, '')
  if (contacts.telegram.trim() && !/^[A-Za-z0-9_]{5,32}$/.test(telegram)) {
    errors.telegram = 'Enter a Telegram handle with 5–32 letters, numbers, or underscores.'
  }
  return errors
}

function Settings({
  sessionToken,
  canEdit,
}: {
  sessionToken: string
  canEdit: boolean
}) {
  const [contacts, setContacts] = useState<TenantSupportContacts | null>(null)
  const [discordSettings, setDiscordSettings] = useState<TenantDiscordSettings | null>(null)
  const [discordLoadError, setDiscordLoadError] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  useEffect(() => {
    let active = true
    void Promise.allSettled([
      getTenantAdminSettings(sessionToken),
      canEdit ? getTenantAdminDiscordSettings(sessionToken) : Promise.resolve(null),
    ] as const).then(([settingsResult, discordResult]) => {
      if (!active) return
      if (settingsResult.status === 'fulfilled') {
        setContacts(settingsResult.value.supportContacts)
      } else {
        setError(settingsLoadError(settingsResult.reason, 'Tenant support settings'))
      }
      if (discordResult.status === 'fulfilled') {
        setDiscordSettings(discordResult.value)
      } else {
        setDiscordLoadError(settingsLoadError(discordResult.reason, 'Tenant Discord settings'))
      }
    }).finally(() => {
      if (active) setLoading(false)
    })
    return () => { active = false }
  }, [sessionToken, canEdit])

  const contactErrors = contacts ? getSupportContactErrors(contacts) : {}
  const hasContactErrors = Object.keys(contactErrors).length > 0

  async function saveContacts() {
    if (!contacts || hasContactErrors) return
    setSaving(true)
    setError('')
    setSuccess('')
    try {
      const result = await updateTenantSupportContacts(sessionToken, contacts)
      setContacts(result.supportContacts)
      setSuccess('Support contacts saved for this tenant.')
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to save tenant settings.')
    } finally {
      setSaving(false)
    }
  }

  function updateContact(key: keyof TenantSupportContacts, value: string) {
    setContacts((current) => current ? { ...current, [key]: value } : current)
    setError('')
    setSuccess('')
  }

  return (
    <div className="tenant-admin-page">
      <div className="tenant-admin-page-heading">
        <div>
          <p className="tenant-admin-eyebrow">Tenant configuration</p>
          <h1>Settings</h1>
          <p>Manage support channels shown to players in this tenant.</p>
        </div>
      </div>
      {error && <div className="tenant-admin-error" role="alert"><span>{error}</span></div>}
      {discordLoadError && <div className="tenant-admin-error" role="alert"><span>{discordLoadError}</span></div>}
      {success && <div className="tenant-admin-success" role="status">{success}</div>}
      {loading
        ? <TenantAdminSkeleton page="settings" />
        : <>
          {discordSettings && <TenantDiscordNotificationsCard initial={discordSettings} sessionToken={sessionToken} />}
          {contacts && (
          <section className="tenant-admin-settings-card">
            <div className="tenant-admin-settings-intro">
              <span className="tenant-admin-settings-icon"><SettingsIcon size={20} /></span>
              <div><h2>Player support contacts</h2><p>These details are tenant-scoped and are displayed in the player support area.</p></div>
            </div>
            <form onSubmit={(event) => { event.preventDefault(); if (canEdit) void saveContacts() }}>
              <div className="tenant-admin-settings-grid">
                  <label><span>Email address</span><input type="email" maxLength={254} readOnly={!canEdit} value={contacts.email} onChange={(event) => updateContact('email', event.target.value)} placeholder="support@example.com" aria-invalid={Boolean(contactErrors.email)} />{contactErrors.email && <small className="tenant-admin-discord-field-error">{contactErrors.email}</small>}</label>
                  <label><span>Phone number</span><input type="tel" inputMode="tel" maxLength={40} readOnly={!canEdit} value={contacts.phone} onChange={(event) => updateContact('phone', event.target.value)} placeholder="+1 555 0100" aria-invalid={Boolean(contactErrors.phone)} />{contactErrors.phone && <small className="tenant-admin-discord-field-error">{contactErrors.phone}</small>}</label>
                  <label><span>WhatsApp</span><input type="tel" inputMode="tel" maxLength={40} readOnly={!canEdit} value={contacts.whatsapp} onChange={(event) => updateContact('whatsapp', event.target.value)} placeholder="+1 555 0100" aria-invalid={Boolean(contactErrors.whatsapp)} />{contactErrors.whatsapp && <small className="tenant-admin-discord-field-error">{contactErrors.whatsapp}</small>}</label>
                  <label><span>Telegram handle or URL</span><input type="text" maxLength={100} readOnly={!canEdit} value={contacts.telegram} onChange={(event) => updateContact('telegram', event.target.value)} placeholder="@support_team" aria-invalid={Boolean(contactErrors.telegram)} />{contactErrors.telegram && <small className="tenant-admin-discord-field-error">{contactErrors.telegram}</small>}</label>
              </div>
              <div className="tenant-admin-settings-footer">
                  <p>{canEdit ? 'Leave a field empty to hide that support channel.' : 'View only. Contact a tenant superadmin to change support contacts.'}</p>
                  {canEdit && (
                    <button className="tenant-admin-save-button" type="submit" disabled={saving || hasContactErrors}>
                      <Save size={15} />{saving ? 'Saving…' : 'Save changes'}
                    </button>
                  )}
              </div>
            </form>
          </section>
          )}
        </>}
    </div>
  )
}

export function TenantAdminApp({
  path,
  sessionToken,
  userId,
  profileName,
  role,
  onNavigate,
  onLogout,
}: Props) {
  const page = path === '/admin/users'
    ? 'users'
    : path === '/admin/games'
      ? 'games'
    : path === '/admin/accounts'
      ? 'accounts'
      : path === '/admin/finance'
        ? 'finance'
        : path === '/admin/settings'
          ? 'settings'
          : 'dashboard'
  const [overview, setOverview] = useState<TenantAdminOverview | null>(null)
  const [users, setUsers] = useState<TenantAdminUser[]>([])
  const [loadedKey, setLoadedKey] = useState('')
  const [failure, setFailure] = useState<{ page: string; message: string } | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const requestKey = `${page}:${sessionToken}:${reloadKey}`
  const loading = page !== 'finance' && page !== 'settings' && page !== 'accounts' && page !== 'games' && loadedKey !== requestKey
  const error = failure?.page === page ? failure.message : ''

  useEffect(() => {
    let active = true
    if (page === 'finance' || page === 'settings' || page === 'accounts' || page === 'games') {
      return () => { active = false }
    }
    const request = page === 'dashboard'
      ? getTenantAdminOverview(sessionToken).then((result) => {
          if (active) setOverview(result)
        })
      : getTenantAdminUsers(sessionToken).then((result) => {
            if (active) setUsers(result.users)
          })
    void request.then(() => {
      if (active) setFailure((current) => current?.page === page ? null : current)
    }).catch((requestError: unknown) => {
      if (active) {
        setFailure({
          page,
          message: requestError instanceof Error ? requestError.message : 'Unable to load tenant admin data.',
        })
      }
    }).finally(() => {
      if (active) setLoadedKey(requestKey)
    })
    return () => { active = false }
  }, [page, sessionToken, reloadKey, requestKey])

  function navigateAdmin(target: string) {
    setFailure(null)
    onNavigate(target)
  }

  async function changeUserRole(targetUserId: string, nextRole: TenantAdminRole) {
    const result = await updateTenantAdminUserRole(sessionToken, targetUserId, nextRole)
    setUsers((current) => current.map((user) =>
      user.userId === result.userId ? { ...user, role: result.role } : user,
    ))
  }

  return (
    <div className="tenant-admin-shell">
      <header className="tenant-admin-header">
        <div className="tenant-admin-header-main">
          <div className="tenant-admin-header-left">
            <button className="tenant-admin-brand" onClick={() => navigateAdmin('/admin')} aria-label="X111 admin home">
              <span className="tenant-admin-brand-mark">BP</span>
              <span><small>Control Room</small><strong>X111 Admin</strong></span>
            </button>
            <nav className="tenant-admin-desktop-nav" aria-label="Admin pages">
              {links.map(({ path: target, label }) => (
                <button
                  key={target}
                  className={(target === '/admin' ? path === target : path.startsWith(target)) ? 'active' : ''}
                  onClick={() => navigateAdmin(target)}
                  aria-current={path === target ? 'page' : undefined}
                >
                  {label}
                </button>
              ))}
            </nav>
          </div>
          <TenantAdminUserMenu userId={userId} profileName={profileName} role={role} onLogout={onLogout} />
        </div>
        <nav className="tenant-admin-mobile-nav" aria-label="Admin pages">
          {links.map(({ path: target, label }) => (
            <button
              key={target}
              className={(target === '/admin' ? path === target : path.startsWith(target)) ? 'active' : ''}
              onClick={() => navigateAdmin(target)}
              aria-current={path === target ? 'page' : undefined}
            >
              {label}
            </button>
          ))}
        </nav>
      </header>
      <main className="tenant-admin-main">
        {error && (
          <div className="tenant-admin-error" role="alert">
            <span>{error}</span>
            <button onClick={() => { setFailure(null); setReloadKey((value) => value + 1) }}>Try again</button>
          </div>
        )}
        {page === 'games'
          ? <TenantAdminGames sessionToken={sessionToken} />
          : page === 'finance'
          ? <Finance
              sessionToken={sessionToken}
              canReviewRequests={role === 'admin' || role === 'superadmin'}
            />
          : page === 'settings'
            ? <Settings sessionToken={sessionToken} canEdit={role === 'superadmin'} />
            : page === 'accounts'
              ? <TenantPaymentAccounts sessionToken={sessionToken} isSuperadmin={role === 'superadmin'} />
            : loading
          ? <TenantAdminSkeleton page={page} />
          : !error && page === 'dashboard' && overview
            ? <Dashboard overview={overview} onNavigate={navigateAdmin} />
            : !error && page === 'users'
              ? <Directory
                  key={page}
                  users={users}
                  accounts={false}
                  isSuperadmin={role === 'superadmin'}
                  currentUserId={userId}
                  sessionToken={sessionToken}
                  onRoleChange={changeUserRole}
                  onReload={() => { setFailure(null); setReloadKey((value) => value + 1) }}
                />
              : null}
      </main>
    </div>
  )
}
