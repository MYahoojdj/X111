import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useIsFetching, useQueryClient } from '@tanstack/react-query'
import {
  ArrowDownToLine, ArrowLeft, ArrowUpFromLine, ArrowUpRight, BadgeCheck, Check, CheckCircle2,
  Clock3, Copy, Headphones, History, ImagePlus, Info, LoaderCircle, Lock, RefreshCw, ShieldCheck, Wallet, X, XCircle,
} from 'lucide-react'
import { playerPost } from '../lib/api/player'
import { playerQueryKeys, usePlayerDepositMethods, usePlayerDepositStatus, usePlayerWithdrawalMethods } from '../lib/player-queries'
import type { WalletSummary } from '../lib/api/profile-wallet'
import { playClick } from '../lib/sound'

const DEPOSIT_PRESETS = [2000, 3000, 5000, 7500, 10000, 15000, 18000]
const MIN_DEPOSIT = 2000
const MAX_DEPOSIT = 20000
const MAX_DEPOSIT_PRINCIPAL = Math.floor((MAX_DEPOSIT / 1.07) * 100) / 100
const MIN_WITHDRAWAL = 500
const MAX_WITHDRAWAL = 20000
const WITHDRAW_MIN_TOTAL_DEPOSIT = 5000
const delay = (milliseconds: number) => new Promise<void>((resolve) => window.setTimeout(resolve, milliseconds))

const METHOD_LABELS: Record<string, string> = {
  jazzcash: 'JazzCash',
  easypaisa: 'Easypaisa',
  crypto_usdt: 'USDT',
  crypto_eth: 'ETH',
}
const METHOD_LOGOS: Record<string, string> = {
  jazzcash: '/brand/payments/jazzcash.png',
  easypaisa: '/brand/payments/easypaisa.png',
  crypto_usdt: '/brand/payments/usdt.svg',
  crypto_eth: '/brand/payments/eth.svg',
}

function methodLabel(gateway: string) {
  return METHOD_LABELS[gateway] ?? (gateway ? gateway[0].toUpperCase() + gateway.slice(1) : 'Payment method')
}

function methodPlaceholder(gateway?: string) {
  if (!gateway) return 'Account / address'
  if (gateway === 'crypto_eth') return '0x...'
  if (gateway === 'crypto_usdt') return 'Wallet address'
  if (gateway === 'jazzcash' || gateway === 'easypaisa') return '03001234567'
  return 'Account / address'
}

function formatPkr(amount: number) {
  return amount.toLocaleString('en-PK')
}

function formatPaymentCredit(amount: number) {
  return amount.toLocaleString('en-PK', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

function depositBonus(amount: number) {
  return Math.round(amount * 0.07 * 100) / 100
}

function depositTotal(amount: number) {
  return Number((amount + depositBonus(amount)).toFixed(2))
}

function PaymentLogo({ gateway, label, src, size = 40 }: {
  gateway: string
  label: string
  src?: string | null
  size?: number
}) {
  const [failed, setFailed] = useState(false)
  const image = src || METHOD_LOGOS[gateway]
  return image && !failed
    ? <img className="cashier-method-logo" src={image} alt="" width={size} height={size} onError={() => setFailed(true)} />
    : <span className="cashier-method-logo-fallback" style={{ width: size, height: size }}>{label.slice(0, 2).toUpperCase()}</span>
}

function DrawerError({ children }: { children: string }) {
  return <div className="cashier-error" role="alert">{children}</div>
}

function DepositDrawer({ token, wallet, refresh, onDepositSubmitted, onCheckoutChange, onClose }: {
  token: string
  wallet: WalletSummary | null
  refresh: () => Promise<void>
  onDepositSubmitted: (depositId: string) => void
  onCheckoutChange: (showingCheckout: boolean, back?: () => void) => void
  onClose: () => void
}) {
  type Step = 'method' | 'checkout' | 'waiting' | 'done' | 'failed'
  const methodsQuery = usePlayerDepositMethods(token)
  const methods = methodsQuery.data ?? null
  const loadError = methodsQuery.error instanceof Error ? methodsQuery.error.message : ''
  const [selectedIdValue, setSelectedId] = useState<string | null>(null)
  const [tab, setTab] = useState<'online' | 'crypto'>('online')
  const [step, setStep] = useState<Step>('method')
  const [amount, setAmount] = useState<number | ''>('')
  const [custom, setCustom] = useState('')
  const [proof, setProof] = useState('')
  const [proofLoading, setProofLoading] = useState(false)
  const [senderRef] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [refreshingBalance, setRefreshingBalance] = useState(false)
  const [copied, setCopied] = useState(false)
  const [receipt, setReceipt] = useState<{ id: string; status: string; principal: number; bonus: number } | null>(null)
  const proofInput = useRef<HTMLInputElement>(null)
  const finalAmount = amount || Number(custom)
  const categories = useMemo(() => Array.from(new Set(
    (methods?.accounts ?? []).map((item) => item.gateway.startsWith('crypto') ? 'crypto' : 'online'),
  )), [methods])
  const activeTab = categories.includes(tab) ? tab : categories[0] ?? 'online'
  const visibleMethods = (methods?.accounts ?? []).filter((item) =>
    (item.gateway.startsWith('crypto') ? 'crypto' : 'online') === activeTab,
  )
  const selectedId = visibleMethods.some((item) => item.id === selectedIdValue)
    ? selectedIdValue
    : visibleMethods[0]?.id ?? null
  const account = methods?.accounts.find((item) => item.id === selectedId) ?? null
  const gateway = account?.gateway ?? ''
  const gatewayLabel = methodLabel(gateway)
  const isCrypto = gateway.startsWith('crypto')
  const receiptId = receipt?.id
  const depositStatusQuery = usePlayerDepositStatus(token, receiptId, step === 'waiting')

  useEffect(() => {
    const status = depositStatusQuery.data?.status
    if (step !== 'waiting' || !status || status === 'pending') return
    setReceipt((current) => current ? { ...current, status } : current)
    if (status === 'confirmed') {
      setStep('done')
    } else if (status === 'failed' || status === 'cancelled') {
      setStep('failed')
    }
  }, [step, depositStatusQuery.data?.status])

  async function pickProof(file?: File) {
    if (!file) return
    setProofLoading(true)
    setError('')
    let bitmap: ImageBitmap | undefined
    try {
      bitmap = await createImageBitmap(file)
      const scale = Math.min(1, 1280 / Math.max(bitmap.width, bitmap.height))
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1, Math.round(bitmap.width * scale))
      canvas.height = Math.max(1, Math.round(bitmap.height * scale))
      const context = canvas.getContext('2d')
      if (!context) throw new Error('Image processing is unavailable.')
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
      const compressed = canvas.toDataURL('image/jpeg', 0.6)
      if (compressed.length > 3_000_000) throw new Error('Choose a smaller screenshot.')
      setProof(compressed)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not process the screenshot.')
    } finally {
      bitmap?.close()
      setProofLoading(false)
    }
  }

  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1500)
    } catch {
      setError('Could not copy payment details. Select and copy the text instead.')
    }
  }

  function continueToPayment() {
    setError('')
    const value = Number(finalAmount)
    if (!Number.isFinite(value) || value < MIN_DEPOSIT || value > MAX_DEPOSIT_PRINCIPAL || depositTotal(value) > MAX_DEPOSIT) {
      setError(`Enter an amount between PKR ${formatPkr(MIN_DEPOSIT)} and PKR ${formatPkr(MAX_DEPOSIT_PRINCIPAL)}. The 7% bonus is included in the PKR ${formatPkr(MAX_DEPOSIT)} request limit.`)
      return
    }
    setStep('checkout')
    onCheckoutChange(true, changeAmount)
  }

  function changeAmount() {
    setError('')
    setProof('')
    setStep('method')
    onCheckoutChange(false)
  }

  async function submitDeposit() {
    if (!account || !proof || busy) return
    setBusy(true)
    setError('')
    try {
      const result = await playerPost<{ depositId: string; status: string }>('/deposits/initiate', token, {
        gateway: account.gateway,
        accountId: account.id,
        amount: depositTotal(Number(finalAmount)),
        proof,
        senderRef,
      })
      setReceipt({ id: result.depositId, status: result.status, principal: Number(finalAmount), bonus: depositBonus(Number(finalAmount)) })
      onDepositSubmitted(result.depositId)
      setStep('waiting')
      onCheckoutChange(false)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to submit your deposit.')
    } finally {
      setBusy(false)
    }
  }

  async function refreshBalance() {
    if (refreshingBalance) return
    setRefreshingBalance(true)
    try { await refresh() } catch (cause) { setError(cause instanceof Error ? cause.message : 'Unable to refresh your balance.') } finally { setRefreshingBalance(false) }
  }

  const hasPaymentDetails = Boolean(account?.account_number || account?.wallet_address)

  return <div className={'cashier-body cashier-deposit-form' + (step === 'checkout' ? ' is-checkout' : '')}>
    <div className="cashier-deposit-balance"><span>Balance</span><strong>{wallet ? `${wallet.currency} ${Number(wallet.balance).toLocaleString('en-PK', { maximumFractionDigits: 2 })}` : '—'}</strong><button type="button" aria-label="Refresh wallet balance" disabled={refreshingBalance} onClick={() => void refreshBalance()}><RefreshCw size={15} className={refreshingBalance ? 'cashier-refreshing' : ''} /></button></div>
    {step === 'method' && <>
        {categories.length > 1 && <div className="cashier-tabs cashier-deposit-tabs">
          {(['online', 'crypto'] as const).filter((value) => categories.includes(value)).map((value) =>
            <button key={value} className={activeTab === value ? 'active' : ''} onClick={() => { setTab(value); setSelectedId(null); setAmount(''); setCustom('') }}>
              {value === 'online' ? 'Online deposit' : 'Crypto'} <b>+7%</b>
            </button>,
          )}
        </div>}
        <section className="cashier-deposit-method-section"><h3>Payment method</h3>
          {loadError ? <DrawerError>{loadError}</DrawerError> : !methods
            ? <div className="cashier-payment-skeleton" aria-label="Loading payment methods"><i /><i /></div>
            : !visibleMethods.length
              ? <div className="cashier-empty"><strong>No deposit methods are available right now.</strong><p dir="rtl" lang="ur">اس وقت رقم جمع کرنے کا کوئی طریقہ دستیاب نہیں ہے۔</p><small>Please try again later or contact support.</small></div>
              : <div className="cashier-method-grid">{visibleMethods.map((item) => <button key={item.id} className={selectedId === item.id ? 'selected' : ''} onClick={() => { playClick(); setSelectedId(item.id) }}>
                <PaymentLogo gateway={item.gateway} label={methodLabel(item.gateway)} />
                <b>{methodLabel(item.gateway)}</b>
                <span className="cashier-radio">{selectedId === item.id && <i />}</span>
              </button>)}</div>}
        </section>
        <section className="cashier-deposit-amount">
          <label htmlFor="cashier-deposit-amount">Deposit amount</label>
          <input id="cashier-deposit-amount" type="number" inputMode="decimal" min={MIN_DEPOSIT} max={MAX_DEPOSIT_PRINCIPAL} step="0.01" value={custom || (amount ? String(amount) : '')} placeholder={`Min ${formatPkr(MIN_DEPOSIT)}. Max ${formatPkr(MAX_DEPOSIT_PRINCIPAL)}`} onChange={event => { setCustom(event.target.value); setAmount(''); setError('') }} />
          <div className="cashier-deposit-presets">{DEPOSIT_PRESETS.map(preset => <button key={preset} type="button" className={Number(custom || amount) === preset ? 'selected' : ''} onClick={() => { playClick(); setAmount(preset); setCustom(''); setError('') }}><strong>{formatPkr(preset)}</strong><small>+{formatPkr(depositBonus(preset))}</small></button>)}</div>
          <p className="cashier-deposit-credit">Added to balance · includes 7% extra{finalAmount ? <strong>+{formatPaymentCredit(depositTotal(Number(finalAmount)))}</strong> : null}</p>
        </section>
        <aside className="cashier-deposit-reminder"><Info size={15} /><p><strong>Reminder.</strong> Send the exact amount shown at checkout to the listed receiving account. Attach a screenshot of the completed payment for review. The deposit is added to your balance after approval.</p></aside>
        {error && <DrawerError>{error}</DrawerError>}
        <button className="cashier-primary cashier-deposit-submit" disabled={!account || !finalAmount} onClick={() => { playClick(); continueToPayment() }}>Deposit Now</button>
    </>}

    {step === 'checkout' && <>
      <section className="cashier-checkout-summary" aria-label="Payment summary">
        <div className="cashier-checkout-total">
          <span className="cashier-checkout-clock"><Clock3 size={20} /></span>
          <div><small>Awaiting payment</small><strong>{formatPaymentCredit(Number(finalAmount))}</strong></div>
          <button type="button" aria-label="Copy payment amount" onClick={() => void copy(String(finalAmount))}>{copied ? <Check size={17} /> : <Copy size={17} />}</button>
        </div>
        {account && <div className="cashier-checkout-method"><span>Payment method</span><strong><PaymentLogo gateway={gateway} label={gatewayLabel} size={18} />{gatewayLabel}</strong></div>}
        {account && <div className="cashier-checkout-recipient">
          <small>Send payment to</small>
          {account.account_title && <div><span>Account title</span><strong>{account.account_title}</strong></div>}
          {(isCrypto ? account.wallet_address : account.account_number) && <>
            <div className="cashier-checkout-account-label">{isCrypto ? 'Wallet address' : 'Account number'}</div>
            <button type="button" onClick={() => void copy((isCrypto ? account.wallet_address : account.account_number) ?? '')}>
            <span><strong>{isCrypto ? account.wallet_address : account.account_number}</strong></span>
            <b>{copied ? <Check size={15} /> : <>Copy <Copy size={14} /></>}</b>
          </button></>}
          {account.qr && <img className="cashier-checkout-qr" src={account.qr} alt={`${gatewayLabel} payment QR code`} />}
        </div>}
        {!hasPaymentDetails && <DrawerError>Payment details are not configured for this method. Please contact support before sending money.</DrawerError>}
        <div className="cashier-checkout-bonus"><span>Deposit bonus</span><strong><img src="/brand/payments/deposit-bonus-gift.avif" alt="" />+{formatPaymentCredit(depositBonus(Number(finalAmount)))}</strong></div>
        <div className="cashier-checkout-credit"><span>Added to balance after approval</span><strong>{formatPaymentCredit(depositTotal(Number(finalAmount)))}</strong></div>
      </section>
      {account?.instructions && <p className="cashier-checkout-instructions">{account.instructions}</p>}
      <input ref={proofInput} type="file" accept="image/*" hidden onChange={(event) => {
        const file = event.currentTarget.files?.[0]
        void pickProof(file)
        event.currentTarget.value = ''
      }} />
      <section className="cashier-checkout-proof"><h3>Payment screenshot</h3><p>Check the recipient and send the exact amount before attaching your payment screenshot.</p></section>
      {proof ? <div className="cashier-proof-preview">
        <img src={proof} alt="Payment proof preview" />
        <span><Check size={13} /> Proof attached</span>
        <button onClick={() => { playClick(); proofInput.current?.click() }}>Change</button>
      </div> : <button className="cashier-proof-upload" disabled={proofLoading} onClick={() => { playClick(); proofInput.current?.click() }}>
        <ImagePlus size={18} /><span><b>{proofLoading ? 'Processing screenshot…' : 'Attach screenshot'}</b></span>
      </button>}
      {/* <label className="cashier-field-heading cashier-sender-ref"><span>Sender reference (optional)</span><span dir="rtl" lang="ur">ٹرانزیکشن آئی ڈی</span></label>
      <input className="cashier-text-input" value={senderRef} onChange={(event) => setSenderRef(event.target.value)} /> */}
      {error && <DrawerError>{error}</DrawerError>}
      <div className="cashier-checkout-footer">
        <div><button type="button" disabled={busy || proofLoading} onClick={() => { playClick(); changeAmount() }}>Change amount</button>
          <button type="button" className="cashier-checkout-submit" disabled={!proof || !hasPaymentDetails || busy} onClick={() => { playClick(); void submitDeposit() }}>{busy ? <><LoaderCircle className="cashier-spinner" size={16} /> Submitting…</> : 'Submit for review'}</button></div>
        <a href="/protected/support">Payment support</a>
      </div>
    </>}

    {step === 'waiting' && receipt && <div className="cashier-result cashier-final-state">
      <section className="cashier-final-card waiting">
        <div className="cashier-final-icon"><Clock3 size={28} /></div>
        <h3>Deposit submitted</h3><p className="cashier-final-urdu" dir="rtl" lang="ur">آپ کی درخواست موصول ہو گئی ہے</p>
        <strong className="cashier-final-amount">{formatPaymentCredit(receipt.principal)}</strong>
        <button className="cashier-final-reference" type="button" onClick={() => void copy(receipt.id)}><span><small>Deposit reference</small><b>{receipt.id}</b></span>{copied ? <Check size={16} /> : <Copy size={16} />}</button>
        <p>Your deposit will be added to your balance after approval.</p>
        <div className="cashier-final-status"><i />Waiting for approval</div>
      </section>
      {error && <DrawerError>{error}</DrawerError>}
      <button className="cashier-final-close" onClick={() => { playClick(); onClose() }}>Close · approval will continue</button>
    </div>}
    {step === 'done' && receipt && <div className="cashier-result cashier-final-state">
      <section className="cashier-final-card confirmed">
        <div className="cashier-final-icon"><CheckCircle2 size={34} /></div>
        <span className="cashier-verified"><BadgeCheck size={14} /> Payment verified</span>
        <h3>Deposit confirmed!</h3><p className="cashier-final-urdu" dir="rtl" lang="ur">آپ کی رقم کامیابی سے جمع ہو گئی ہے</p>
        <strong className="cashier-final-amount">{formatPaymentCredit(receipt.principal + receipt.bonus)}</strong>
        {receipt.bonus > 0 && <p className="cashier-final-bonus">Includes a bonus of {formatPkr(receipt.bonus)}</p>}
        <div className="cashier-final-balance"><span>Added to your balance</span><span dir="rtl" lang="ur">والٹ میں شامل کر دی گئی</span></div>
      </section>
      <button className="cashier-final-action" onClick={() => { playClick(); onClose() }}>Done <Check size={18} /></button>
    </div>}
    {step === 'failed' && <div className="cashier-result cashier-final-state">
      <section className="cashier-final-card failed">
        <div className="cashier-final-icon"><XCircle size={34} /></div>
        <h3>Deposit not approved</h3><p className="cashier-final-urdu" dir="rtl" lang="ur">آپ کی ادائیگی منظور نہیں ہو سکی</p>
        <p>Check your payment details or contact support if you already sent the payment.</p>
      </section>
      <button className="cashier-final-action" onClick={() => { playClick(); setError(''); setStep('method'); setReceipt(null); setProof(''); onCheckoutChange(false) }}>Try again <RefreshCw size={17} /></button>
    </div>}
  </div>
}

function WithdrawDrawer({ token, wallet, refresh, openDeposit }: {
  token: string
  wallet: WalletSummary | null
  refresh: () => Promise<void>
  openDeposit: () => void
  close: () => void
}) {
  const queryClient = useQueryClient()
  const walletRefreshing = useIsFetching({ queryKey: playerQueryKeys.wallet }) > 0
  const methodsQuery = usePlayerWithdrawalMethods(token)
  useEffect(() => { void methodsQuery.refetch() }, [methodsQuery.refetch])
  const data = methodsQuery.data ?? null
  const loadError = methodsQuery.error instanceof Error ? methodsQuery.error.message : ''
  const [method, setMethod] = useState('jazzcash')
  const [amount, setAmount] = useState('')
  const [destination, setDestination] = useState('')
  const [accountName, setAccountName] = useState('')
  const [error, setError] = useState('')
  const [step, setStep] = useState<'form' | 'submitting'>('form')
  const [submitStage, setSubmitStage] = useState(0)
  const balance = Number(wallet?.balance ?? 0)
  const totalDeposited = Number(wallet?.totalDeposited ?? 0)
  const eligible = totalDeposited >= WITHDRAW_MIN_TOTAL_DEPOSIT
  const remainingToUnlock = Math.max(0, WITHDRAW_MIN_TOTAL_DEPOSIT - totalDeposited)
  const methods = data?.methods ?? []
  const selected = methods.find((item) => item.gateway === method) ?? methods[0]
  const label = selected ? methodLabel(selected.gateway) : 'your account'
  const maskedDestination = destination.length > 0
    ? `••••••••${destination.trim().slice(-3)}`
    : destination
  const submitStages = [
    { label: 'Checking your details', urdu: 'آپ کی تفصیلات چیک کی جا رہی ہیں' },
    { label: `Reserving ${formatPkr(Number(amount) || 0)} from your balance`, urdu: 'رقم آپ کے بیلنس میں محفوظ کی جا رہی ہے' },
    { label: 'Submitting for review', urdu: 'آپ کی درخواست جمع کی جا رہی ہے' },
  ]

  async function submit() {
    if (step !== 'form') return
    const value = Number(amount)
    if (!eligible) {
      setError(`Withdrawals unlock after PKR 5,000 in total deposits.`)
      return
    }
    if (!value || value < MIN_WITHDRAWAL) {
      setError(`Minimum withdrawal is ${formatPkr(MIN_WITHDRAWAL)}.`)
      return
    }
    if (value > MAX_WITHDRAWAL) {
      setError(`Maximum withdrawal is ${formatPkr(MAX_WITHDRAWAL)}.`)
      return
    }
    if (value > balance) {
      setError('Amount exceeds your available balance.')
      return
    }
    if (!destination.trim()) {
      setError(`Enter your ${label} account or address.`)
      return
    }
    if (!selected) {
      setError('Choose a withdrawal method.')
      return
    }
    setError('')
    setStep('submitting')
    setSubmitStage(0)
    const startedAt = Date.now()
    const stageTimers = [
      window.setTimeout(() => setSubmitStage(1), 700),
      window.setTimeout(() => setSubmitStage(2), 1500),
    ]
    try {
      await playerPost('/withdrawals/initiate', token, {
        method: selected.gateway,
        amount: value,
        destination: destination.trim(),
        accountName: accountName.trim(),
      })
    } catch (cause) {
      await delay(Math.max(0, 1800 - (Date.now() - startedAt)))
      setStep('form')
      setError(cause instanceof Error ? cause.message : 'Unable to submit your withdrawal.')
      stageTimers.forEach(window.clearTimeout)
      return
    }
    await delay(Math.max(0, 1800 - (Date.now() - startedAt)))
    setSubmitStage(3)
    await delay(450)
    stageTimers.forEach(window.clearTimeout)
    void Promise.all([
      queryClient.invalidateQueries({ queryKey: playerQueryKeys.walletRecords }),
      refresh(),
    ]).catch(() => {
      // Keep an accepted withdrawal successful if the follow-up refresh fails.
    })
    close()
  }

  if (step === 'submitting') return <div className="cashier-body cashier-result cashier-withdraw-progress">
    <div className="cashier-withdraw-spinner">
      <svg viewBox="0 0 88 88" aria-hidden="true">
        <circle cx="44" cy="44" r="40" className="cashier-spinner-track" />
        <circle cx="44" cy="44" r="40" className="cashier-spinner-arc" />
      </svg>
      {selected && <PaymentLogo gateway={selected.gateway} label={methodLabel(selected.gateway)} src={selected.logo} size={44} />}
    </div>
    <h3>{submitStage >= submitStages.length ? 'Request received' : 'Processing your withdrawal'}</h3>
    <p className="cashier-progress-urdu" dir="rtl" lang="ur">{submitStage >= submitStages.length ? 'آپ کی درخواست موصول ہو گئی ہے' : 'آپ کی رقم نکلوانے کی درخواست پر کام جاری ہے'}</p>
    <strong className="cashier-progress-amount">PKR {formatPkr(Number(amount) || 0)}</strong>
    <p className="cashier-progress-destination">to {label} · <span>{maskedDestination}</span></p>
    <ol className="cashier-submit-stages">
      {submitStages.map((stage, index) => <li key={stage.label} className={index < submitStage ? 'done' : index === submitStage ? 'active' : ''}>
        <i>{index < submitStage ? <Check size={12} /> : index + 1}</i>
        <span><b>{stage.label}</b><small dir="rtl" lang="ur">{stage.urdu}</small></span>
      </li>)}
    </ol>
    <p className="cashier-secured"><ShieldCheck size={14} /> Secured — this only takes a moment · محفوظ کارروائی</p>
  </div>

  if (!wallet) return <div className="cashier-body cashier-wallet-loading" aria-label="Loading withdrawal balance">
    <div><i /><i /><i /></div>
  </div>

  if (!eligible) return <div className="cashier-body cashier-withdraw-locked">
    <div className="cashier-withdraw-balance-line"><span>Balance</span><strong>PKR {formatPkr(balance)}</strong><button type="button" aria-label={walletRefreshing ? 'Refreshing wallet balance' : 'Refresh wallet balance'} aria-disabled={walletRefreshing} onClick={() => { if (!walletRefreshing) void refresh() }}><RefreshCw size={15} className={walletRefreshing ? 'balance-refreshing' : undefined} /></button></div>
    <section className="cashier-withdraw-lock-card">
      {totalDeposited === 0 ? <div className="cashier-withdraw-lock-message">
        <span><ArrowDownToLine size={18} /></span><div><h3>Make a deposit to continue</h3><p>Please make your first deposit to get started with withdrawals.</p></div>
      </div> : <>
        <div className="cashier-withdraw-lock-message">
          <span className="amber"><Lock size={18} /></span><div><h3>Withdrawal locked</h3><p>Deposit {formatPkr(remainingToUnlock)} more to unlock withdrawals.</p><small dir="rtl" lang="ur">رقم نکلوانے کے لیے پہلے مطلوبہ رقم جمع کریں</small></div>
        </div>
        <div className="cashier-withdraw-unlock"><p><span>Deposited so far</span><b>{formatPkr(totalDeposited)} / {formatPkr(WITHDRAW_MIN_TOTAL_DEPOSIT)}</b></p><i role="progressbar" aria-label="Withdrawal eligibility" aria-valuemin={0} aria-valuemax={WITHDRAW_MIN_TOTAL_DEPOSIT} aria-valuenow={totalDeposited}><span style={{ width: `${Math.min(100, 100 * totalDeposited / WITHDRAW_MIN_TOTAL_DEPOSIT)}%` }} /></i></div>
      </>}
      <button type="button" className="cashier-withdraw-lock-cta" onClick={() => { playClick(); openDeposit() }}>Deposit now</button>
    </section>
  </div>

  return <div className="cashier-body cashier-withdraw">
    <div className="cashier-withdraw-balance-line"><span>Balance</span><strong>PKR {formatPkr(balance)}</strong><button type="button" aria-label={walletRefreshing ? 'Refreshing wallet balance' : 'Refresh wallet balance'} aria-disabled={walletRefreshing} onClick={() => { if (!walletRefreshing) void refresh() }}><RefreshCw size={15} className={walletRefreshing ? 'balance-refreshing' : undefined} /></button></div>
    <div className="cashier-withdraw-section cashier-withdraw-method-section">
      <label className="cashier-field-heading"><span>Withdrawal method</span><span dir="rtl" lang="ur">رقم وصول کرنے کا طریقہ</span></label>
      {loadError ? <DrawerError>{loadError}</DrawerError> : !data
        ? <div className="cashier-withdraw-skeleton" aria-label="Loading withdrawal methods"><i /><i /></div>
        : !methods.length
          ? <div className="cashier-empty">No withdrawal methods are available right now.</div>
          : <div className="cashier-method-grid cashier-withdraw-methods">
            {methods.map((item) => <button key={item.gateway} className={item.gateway === selected?.gateway ? 'selected' : ''} onClick={() => { playClick(); setMethod(item.gateway); setDestination('') }}>
              <span className="cashier-radio">{item.gateway === selected?.gateway && <i />}</span>
              <PaymentLogo gateway={item.gateway} label={methodLabel(item.gateway)} src={item.logo} size={26} />
              <b>{methodLabel(item.gateway)}</b>
            </button>)}
          </div>}
    </div>
    <div className="cashier-withdraw-section cashier-withdraw-amount-section">
      <label className="cashier-field-heading"><span>Withdrawal amount</span><span dir="rtl" lang="ur">کتنی رقم نکلوانی ہے؟</span></label>
      <input className="cashier-text-input cashier-withdraw-amount-input" type="number" inputMode="decimal" min={MIN_WITHDRAWAL} max={MAX_WITHDRAWAL} value={amount}
        placeholder={`${formatPkr(MIN_WITHDRAWAL)} – ${formatPkr(MAX_WITHDRAWAL)}`}
        onChange={(event) => setAmount(event.target.value)}
      />
      <div className="cashier-withdraw-presets">{[25, 50, 75, 100].map((percentage) =>
        <button key={percentage} onClick={() => { playClick(); setAmount(String(Math.floor(balance * percentage / 100))) }}>
          {percentage === 100 ? 'Max' : `${percentage}%`}
        </button>,
      )}</div>
      {Number(amount) > 0 && Number(amount) <= balance && <div className="cashier-balance-after">
        <span>Balance after: PKR {formatPkr(balance - Number(amount))}</span><span dir="rtl" lang="ur">باقی رقم</span>
      </div>}
    </div>
    <div className="cashier-withdraw-section cashier-withdraw-destination">
      <label className="cashier-field-heading"><span>{label} account / address</span><span dir="rtl" lang="ur">اکاؤنٹ نمبر یا ایڈریس</span></label>
      <input className="cashier-text-input cashier-destination-input" value={destination} onChange={(event) => setDestination(event.target.value)}
        placeholder={methodPlaceholder(selected?.gateway)} />
    </div>
    <div className="cashier-withdraw-section cashier-withdraw-holder">
      <label className="cashier-field-heading"><span>Account holder name <em>(optional)</em></span><span dir="rtl" lang="ur">اکاؤنٹ ہولڈر کا نام</span></label>
      <input className="cashier-text-input" maxLength={160} value={accountName} onChange={(event) => setAccountName(event.target.value)}
        placeholder="Name registered on the account" />
      <div className="cashier-account-note"><ShieldCheck size={14} /><span>Must match your {label} account · <span dir="rtl" lang="ur">نام اکاؤنٹ کے مطابق ہونا چاہیے</span></span></div>
    </div>
    {error && <DrawerError>{error}</DrawerError>}
    <button className="cashier-primary cashier-withdraw-submit" disabled={!eligible || !methods.length} onClick={() => { playClick(); void submit() }}>
          <span><b>Request withdrawal</b><small dir="rtl" lang="ur">رقم نکلوانے کی درخواست دیں</small></span><ArrowUpRight size={18} />
    </button>
  </div>
}

function FirstDepositReminder({ onDeposit }: { onDeposit: () => void }) {
  const [dismissed, setDismissed] = useState(false)
  const dialogRef = useRef<HTMLDialogElement>(null)
  const depositButtonRef = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    const dialog = dialogRef.current
    if (!dismissed && dialog && !dialog.open) {
      dialog.showModal()
      depositButtonRef.current?.focus({ preventScroll: true })
    }
    else if (dismissed && dialog?.open) dialog.close()
    return () => { if (dialog?.open) dialog.close() }
  }, [dismissed])
  return <dialog ref={dialogRef} className="cashier-first-deposit-reminder" role="alertdialog" aria-modal="true" aria-labelledby="withdraw-reminder-title" aria-describedby="withdraw-reminder-copy"
    onCancel={event => { event.preventDefault(); setDismissed(true) }} onClick={event => { if (event.target === event.currentTarget) setDismissed(true) }}>
    <div className="cashier-reminder-wrap"><div className="cashier-reminder-card"><h2 id="withdraw-reminder-title">Reminder</h2><p id="withdraw-reminder-copy">Make your first deposit to get started with withdrawals.</p>
      <button ref={depositButtonRef} type="button" className="cashier-reminder-deposit" onClick={() => { setDismissed(true); onDeposit() }}>Deposit <b>+7%</b></button>
    </div><button type="button" className="cashier-reminder-close" aria-label="Dismiss withdrawal reminder" onClick={() => setDismissed(true)}><X size={21} /></button></div>
  </dialog>
}

export function FinanceSheet({ token, wallet, refresh, action, close, openDeposit, openWithdraw, onNavigate, onDepositSubmitted }: {
  token: string
  wallet: WalletSummary | null
  refresh: () => Promise<void>
  action: 'menu' | 'deposit' | 'withdraw'
  close: () => void
  openDeposit: () => void
  openWithdraw: () => void
  onNavigate: (path: string) => void
  onDepositSubmitted: (depositId: string) => void
}) {
  const [closing, setClosing] = useState(false)
  const [depositCheckout, setDepositCheckout] = useState(false)
  const closeTimer = useRef<number | undefined>(undefined)
  const depositBackRef = useRef<() => void>(() => {})
  const closeRef = useRef(close)
  useEffect(() => { closeRef.current = close }, [close])
  useEffect(() => { setDepositCheckout(false) }, [action])
  function dismiss() {
    if (closeTimer.current !== undefined) return
    setClosing(true)
    closeTimer.current = window.setTimeout(() => closeRef.current(), 300)
  }
  function navigate(path: string) {
    close()
    onNavigate(path)
  }
  useEffect(() => {
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && closeTimer.current === undefined) {
        setClosing(true)
        closeTimer.current = window.setTimeout(() => closeRef.current(), 300)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      clearTimeout(closeTimer.current)
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [])

  return createPortal(<div className={'finance-overlay' + (action === 'menu' ? '' : ' cashier-overlay') + (closing ? ' closing' : '')} onMouseDown={(event) => { if (event.target === event.currentTarget) dismiss() }}>
    <section className={'finance-sheet' + (action === 'menu' ? '' : action === 'deposit' ? ' cashier-full cashier-deposit-full' : ' cashier-full cashier-withdraw-full')} role="dialog" aria-modal="true" aria-label={action === 'menu' ? 'Wallet' : action === 'deposit' ? 'Deposit' : 'Withdraw'}>
      <header>
        {action === 'menu' ? <><img className="cashier-brand-logo" src="/brand/x111/logo.webp" alt="X111" /><div><small>Secure cashier</small><h2>Wallet</h2></div></> : <><button type="button" className="cashier-back-header" onClick={() => action === 'deposit' && depositCheckout ? depositBackRef.current() : dismiss()} aria-label={action === 'deposit' && depositCheckout ? 'Back to deposit amount' : 'Close cashier'}><ArrowLeft size={20} /></button><h2>{action === 'deposit' && depositCheckout ? 'Deposit details' : action === 'deposit' ? 'Deposit' : 'Withdraw'}</h2></>}
        {action !== 'menu' && <nav className="cashier-header-actions" aria-label="Cashier links">
          {!(action === 'deposit' && depositCheckout) && <button type="button" onClick={() => navigate('/protected/support')} aria-label="Payment support"><Headphones size={17} /></button>}
          <button type="button" onClick={() => navigate(`/protected/profile?panel=${action === 'deposit' ? 'deposits' : 'withdrawals'}`)} aria-label={action === 'deposit' ? 'Deposit history' : 'Withdrawal history'}><History size={17} /></button>
        </nav>}
        {action === 'menu' && <button className="header-icon" onClick={dismiss} aria-label="Close cashier"><X size={18} /></button>}
      </header>
      <div className="finance-content">
        {action === 'menu' ? <div className="cashier-body cashier-wallet-menu">
          <section className="cashier-wallet-hero">
            <small><Wallet size={14} /> Available balance</small>
            <strong>{wallet ? `${wallet.currency} ${Number(wallet.balance).toLocaleString('en-PK', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : 'Loading…'}</strong>
            {wallet?.isLocked && <p><Lock size={13} /> A withdrawal is already pending review.</p>}
          </section>
          <div className="cashier-wallet-actions">
            <button type="button" className="cashier-wallet-deposit" onClick={() => { playClick(); openDeposit() }}>
              <i><ArrowDownToLine size={20} /></i><span><b>Deposit</b><small>Online payment</small></span>
            </button>
            <button type="button" onClick={() => { playClick(); openWithdraw() }}>
              <i><ArrowUpFromLine size={20} /></i><span><b>Withdraw</b><small>JazzCash, Easypaisa, crypto</small></span>
            </button>
          </div>
          <div className="cashier-wallet-links">
            <button type="button" onClick={() => navigate('/protected/profile?panel=deposits')}><History size={16} /> Deposit history</button>
            <button type="button" onClick={() => navigate('/protected/profile?panel=withdrawals')}><History size={16} /> Withdrawal history</button>
            <button type="button" onClick={() => navigate('/protected/support')}><Headphones size={16} /> Payment support</button>
          </div>
        </div> : action === 'deposit'
          ? <DepositDrawer key="deposit" token={token} wallet={wallet} refresh={refresh} onDepositSubmitted={onDepositSubmitted} onClose={dismiss} onCheckoutChange={(showing, back) => { setDepositCheckout(showing); if (back) depositBackRef.current = back }} />
          : <WithdrawDrawer key="withdraw" token={token} wallet={wallet} refresh={refresh} openDeposit={openDeposit} close={dismiss} />}
      </div>
    </section>
    {action === 'withdraw' && wallet && Number(wallet.totalDeposited ?? 0) === 0 && <FirstDepositReminder onDeposit={() => { openDeposit() }} />}
  </div>, document.body)
}
