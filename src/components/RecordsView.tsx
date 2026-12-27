import { useState } from 'react'
import { ChevronRight, FileText, RefreshCw, ShieldCheck, TrendingDown, TrendingUp } from 'lucide-react'
import { usePlayerWalletRecords } from '../lib/player-queries'

type PanelKind = 'bets' | 'deposits' | 'withdrawals'
type Tab = 'statement' | 'bets' | 'report' | 'balance'
type Wallet = NonNullable<NonNullable<ReturnType<typeof usePlayerWalletRecords>['data']>['wallet']>

const paymentNames: Record<string, string> = { jazzcash: 'JazzCash', easypaisa: 'Easypaisa', crypto_usdt: 'USDT', crypto_eth: 'ETH' }
const paymentLogos: Record<string, string> = { jazzcash: '/brand/payments/jazzcash.png', easypaisa: '/brand/payments/easypaisa.png', crypto_usdt: '/brand/payments/usdt.svg', crypto_eth: '/brand/payments/eth.svg' }
const methodName = (method: string | null | undefined) => method ? paymentNames[method] ?? method : 'Deposit'
const amount = (value: string | number | null | undefined) => Number(value ?? 0).toLocaleString('en')
const paymentAmount = (value: string | number | null | undefined) => Number(value ?? 0).toLocaleString('en-PK', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const date = (value: string) => {
  const d = new Date(value)
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: '2-digit' }) + ' ' + d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
}
const mask = (value: string | null | undefined) => {
  const clean = (value ?? '').trim()
  return clean ? `••••••••${clean.slice(-3)}` : ''
}
const safeLedgerDescription = (description: string | null, type: string) => type === 'withdrawal' && description
  ? description.replace(/^(Withdrawal via\s+.+?\s+to\s+)(.+)$/i, (_match, prefix: string, destination: string) => `${prefix}${mask(destination)}`)
  : description

export function RecordsView({ token, kind }: { token: string; kind: PanelKind }) {
  const query = usePlayerWalletRecords(token)
  const data = query.data
  const loading = query.isPending
  const refreshing = query.isFetching
  const error = query.error instanceof Error ? query.error.message : ''
  const [tab, setTab] = useState<Tab>('statement')
  const currency = data?.wallet?.currency ?? 'PKR'
  const payments = kind !== 'bets'
  const isDeposit = kind === 'deposits'
  const count = isDeposit ? data?.deposits.length ?? 0 : data?.withdrawals.length ?? 0
  const runRefresh = () => { if (!refreshing) void query.refetch() }

  if (payments) return <main className="records-page profile-records payment-records">
    <div className="payment-history-toolbar">
      <span>{loading ? 'Loading…' : `${count} ${isDeposit ? 'deposit' : 'withdrawal'}${count === 1 ? '' : 's'}`}</span>
      <button type="button" onClick={runRefresh} disabled={refreshing} aria-label="Refresh payment history"><RefreshCw size={12} className={refreshing ? 'is-spinning' : ''} /> Refresh</button>
    </div>
    <div className="payment-history-list">
      {error ? <Message>{error}</Message> : loading ? <LoadingRows /> : isDeposit
        ? data?.deposits.length ? data.deposits.map(row => {
          const status = row.status === 'confirmed' ? ['Confirmed', 'success'] : row.status === 'pending' ? ['Pending approval', 'pending'] : row.status === 'failed' || row.status === 'cancelled' ? ['Declined', 'error'] : [row.status, 'pending']
          const gateway = row.gateway ?? ''
          return <PaymentRow key={row.id} logo={paymentLogos[gateway]} title={methodName(gateway || null)} detail={row.account_label ?? undefined} date={row.created_at} amount={`+${paymentAmount(row.amount)}`} tone="success" status={status[0]} statusTone={status[1]} credit={row.status === 'confirmed' && Number(row.bonus) > 0 ? `${paymentAmount(Number(row.amount) + Number(row.bonus))} credited` : undefined} />
        }) : <Empty kind="deposit" />
        : data?.withdrawals.length ? data.withdrawals.map(row => {
          const status = row.status === 'completed' ? ['Paid', 'success'] : row.status === 'pending' || row.status === 'processing' ? ['Pending', 'pending'] : row.status === 'rejected' || row.status === 'failed' ? ['Rejected', 'error'] : [row.status || 'Unknown', 'pending']
          return <PaymentRow key={row.id} logo={paymentLogos[row.method]} title={methodName(row.method)} detail={mask(row.destination)} date={row.created_at} amount={`-${paymentAmount(row.amount)}`} tone="normal" status={status[0]} statusTone={status[1]} />
        }) : <Empty kind="withdrawal" />}
    </div>
  </main>

  const tabs: [Tab, string][] = [['statement', 'Statement'], ['bets', 'Bet record'], ['report', 'Report'], ['balance', 'Retrieve Balance']]
  const transactions = data?.transactions ?? []
  const bets = data?.bets ?? []
  return <main className="records-page profile-records">
    <nav className="records-tabs" aria-label="Record views">{tabs.map(([id, label]) => <button key={id} type="button" className={tab === id ? 'active' : ''} aria-pressed={tab === id} onClick={() => setTab(id)}>{label}</button>)}</nav>
    <div className="records-balance-card">
      <span>Balance</span><strong>{loading ? '—' : amount(data?.wallet?.balance)}</strong>
      <button type="button" className="records-refresh" onClick={runRefresh} disabled={refreshing} aria-label="Refresh records"><RefreshCw size={16} className={refreshing ? 'is-spinning' : ''} /></button>
      {tab !== 'balance' && <button type="button" className="records-retrieve" onClick={() => setTab('balance')}>Retrieve <ChevronRight size={15} /></button>}
    </div>
    {tab === 'balance' && <p className="records-helper">Check payments that may still be pending and refresh your wallet balance.</p>}
    <div className="records-content">
      {error ? <Message>{error}</Message> : loading ? <LoadingRows /> : tab === 'statement'
        ? <div className="record-list">{transactions.length ? transactions.map(row => {
          const credit = ['deposit', 'deposit_bonus', 'referral_commission', 'refund', 'daily_reward'].includes(row.type)
          return <article key={row.id}>
            <div><strong>{row.type.replace(/_/g, ' ')}</strong><small>{safeLedgerDescription(row.description, row.type) ?? date(row.created_at)}</small><small>Balance after: {amount(row.balance_after)}</small></div>
            <aside><strong className={credit ? 'payment-amount' : ''}>{credit ? '+' : '−'}{amount(Math.abs(Number(row.amount)))}</strong><small>{date(row.created_at)}</small></aside>
          </article>
        }) : <Empty kind="records" />}</div>
        : tab === 'bets'
          ? <div className="record-list">{bets.length ? bets.map(row => {
            const profit = Number(row.profit); const pending = row.record_status === 'pending' || row.status === 'placed'
            return <article key={row.id}><i>{profit > 0 ? <TrendingUp size={17} /> : <TrendingDown size={17} />}</i><div><strong>{row.game_type.replace(/-/g, ' ')}</strong><small>Bet: {amount(row.amount)}{row.multiplier ? ` · ${Number(row.multiplier).toFixed(2)}×` : ''}</small>{row.record_label && <small>{row.record_label}</small>}</div><aside><strong className={pending ? 'record-status-pending' : profit > 0 ? 'payment-amount' : 'record-status-error'}>{pending ? 'Pending' : `${profit > 0 ? '+' : ''}${amount(profit)}`}</strong><small>{date(row.created_at)}</small></aside></article>
          }) : <Empty kind="records" />}</div>
          : tab === 'report' ? <Report wallet={data?.wallet ?? null} currency={currency} />
          : <Retrieve wallet={data?.wallet ?? null} deposits={data?.deposits ?? []} withdrawals={data?.withdrawals ?? []} currency={currency} />}
    </div>
    <div className="records-summary-footer">{[['Total Deposits', data?.wallet?.total_deposited], ['Total Withdrawal', data?.wallet?.total_withdrawn], ['Total Won', data?.wallet?.total_won]].map(([label, value]) => <div key={String(label)}><small>{label}</small><strong>{loading ? '—' : amount(value as string | undefined)}</strong></div>)}</div>
  </main>
}

function PaymentRow({ logo, title, detail, date: created, amount: value, tone, status, statusTone, credit }: { logo?: string; title: string; detail?: string; date: string; amount: string; tone: string; status: string; statusTone: string; credit?: string }) {
  return <article className="payment-record-row"><div className="payment-record-main"><i>{logo ? <img src={logo} alt="" /> : <FileText size={18} />}</i><div><strong>{title}</strong>{detail && <small>{detail}</small>}</div><aside><strong className={`amount-${tone}`}>{value}</strong><small className={`record-status-${statusTone}`}>{status}</small></aside></div><div className="payment-record-meta"><span>{date(created)}</span>{credit && <span>{credit}</span>}</div></article>
}
function Report({ wallet, currency }: { wallet: Wallet | null; currency: string }) {
  const deposited = Number(wallet?.total_deposited ?? 0), withdrawn = Number(wallet?.total_withdrawn ?? 0), wagered = Number(wallet?.total_wagered ?? 0), won = Number(wallet?.total_won ?? 0)
  return <div className="record-summary">{[['Total Deposited', deposited], ['Total Withdrawn', withdrawn], ['Total Wagered', wagered], ['Total Won', won], ['Net P&L', won - wagered]].map(([label, value]) => <article key={String(label)}><small>{label}</small><strong>{currency} {amount(value as number)}</strong></article>)}</div>
}
function Retrieve({ wallet, deposits, withdrawals, currency }: { wallet: Wallet | null; deposits: NonNullable<ReturnType<typeof usePlayerWalletRecords>['data']>['deposits']; withdrawals: NonNullable<ReturnType<typeof usePlayerWalletRecords>['data']>['withdrawals']; currency: string }) {
  const pending = withdrawals.filter(row => row.status === 'pending' || row.status === 'processing')
  return <div className="retrieve-content"><div className="retrieve-balance"><small>Available balance</small><strong>{currency} {amount(wallet?.balance)}</strong></div>
    {wallet?.is_locked && <p className="retrieve-lock">Your wallet is locked pending a withdrawal review. Contact support if this takes too long.</p>}
    {pending.length > 0 && <section><h3>Pending Withdrawals</h3>{pending.map(row => <PaymentRow key={row.id} logo={paymentLogos[row.method]} title={methodName(row.method)} detail={mask(row.destination)} date={row.created_at} amount={`−${amount(row.amount)}`} tone="normal" status="Pending" statusTone="pending" />)}</section>}
    <section><h3>Recent Deposits</h3>{deposits.length ? deposits.slice(0, 10).map(row => <PaymentRow key={row.id} logo={paymentLogos[row.gateway ?? '']} title={methodName(row.gateway)} date={row.created_at} amount={`+${amount(row.amount)}`} tone="success" status={row.status === 'confirmed' ? 'Confirmed' : row.status === 'pending' ? 'Pending approval' : 'Declined'} statusTone={row.status === 'confirmed' ? 'success' : row.status === 'pending' ? 'pending' : 'error'} />) : <Empty kind="deposit" />}</section>
  </div>
}
function LoadingRows() { return <div className="records-loading">{[0, 1, 2, 3, 4].map(i => <i key={i} style={{ opacity: 1 - i * .13 }} />)}</div> }
function Message({ children }: { children: string }) { return <p className="records-message records-error" role="alert">{children}</p> }
function Empty({ kind }: { kind: 'deposit' | 'withdrawal' | 'records' }) {
  if (kind === 'records') return <div className="records-empty"><FileText size={34} strokeWidth={1} /><p>No records yet</p></div>
  return <div className="invite-empty"><ShieldCheck size={26} /><strong>{kind === 'deposit' ? 'Your deposit history will appear here.' : 'Your withdrawal history will appear here.'}</strong></div>
}
