import { useEffect, useRef, useState } from 'react'
import {
  Check,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Trash2,
  Upload,
  X,
} from 'lucide-react'
import {
  createTenantPaymentAccount,
  deleteTenantPaymentAccount,
  getTenantPaymentAccounts,
  resetTenantPaymentAccountDailyUsage,
  updateTenantPaymentAccount,
  type TenantPaymentAccount,
  type TenantPaymentAccountCredentials,
  type TenantPaymentAccountGateway,
  type TenantPaymentAccountInput,
} from '../lib/api/admin'
import { TenantAdminSkeleton } from './TenantAdminSkeleton'

const GATEWAYS: Array<{
  value: TenantPaymentAccountGateway
  label: string
  kind: string
}> = [
  { value: 'jazzcash', label: 'JazzCash', kind: 'Fiat' },
  { value: 'easypaisa', label: 'Easypaisa', kind: 'Fiat' },
  { value: 'crypto_usdt', label: 'USDT', kind: 'Crypto' },
  { value: 'crypto_eth', label: 'ETH', kind: 'Crypto' },
]

const GATEWAY_COLORS: Record<string, string> = {
  jazzcash: 'jazzcash',
  easypaisa: 'easypaisa',
  crypto_usdt: 'usdt',
  crypto_eth: 'eth',
}

function gatewayLabel(gateway: string) {
  return GATEWAYS.find((item) => item.value === gateway)?.label ?? gateway
}

function formatPKR(value: string) {
  return Number(value).toLocaleString('en-PK', { maximumFractionDigits: 2 })
}

export function TenantPaymentAccounts({
  sessionToken,
  isSuperadmin,
}: {
  sessionToken: string
  isSuperadmin: boolean
}) {
  const [accounts, setAccounts] = useState<TenantPaymentAccount[]>([])
  const [canManage, setCanManage] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const [loading, setLoading] = useState(true)
  const [reloadKey, setReloadKey] = useState(0)
  const [error, setError] = useState('')
  const [savingId, setSavingId] = useState<string | null>(null)
  const [formAccount, setFormAccount] = useState<TenantPaymentAccount | null | undefined>(undefined)

  useEffect(() => {
    let active = true
    void getTenantPaymentAccounts(sessionToken).then((result) => {
      if (!active) return
      setAccounts(result.accounts)
      setCanManage(result.canManage)
      setError('')
      setLoaded(true)
    }).catch((requestError: unknown) => {
      if (!active) return
      setError(requestError instanceof Error ? requestError.message : 'Unable to load payment accounts.')
      setLoaded(true)
    }).finally(() => {
      if (active) setLoading(false)
    })
    return () => { active = false }
  }, [sessionToken, reloadKey])

  async function runAction(accountId: string, action: () => Promise<unknown>) {
    setError('')
    setLoading(true)
    setSavingId(accountId)
    try {
      await action()
      setReloadKey((current) => current + 1)
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Payment account update failed.')
    } finally {
      setSavingId(null)
    }
  }

  function saveAccount() {
    setFormAccount(undefined)
    setLoading(true)
    setReloadKey((current) => current + 1)
  }

  return (
    <div className="tenant-admin-page tenant-payment-accounts">
      <section className="tenant-payment-heading">
        <div>
          <p className="tenant-admin-eyebrow">Payment Routing</p>
          <h1>Payment Accounts</h1>
          <p>Manage the gateways and wallets used for deposits and withdrawals, with visibility into daily usage and account status.</p>
        </div>
        <div className="tenant-payment-heading-actions">
          <button
            className="tenant-admin-refresh"
            onClick={() => { setError(''); setLoading(true); setReloadKey((current) => current + 1) }}
            disabled={loading}
          >
            <RefreshCw size={15} /> Refresh
          </button>
          {isSuperadmin && canManage && (
            <button className="tenant-payment-add-button" onClick={() => setFormAccount(null)}>
              <Plus size={16} /> Add account
            </button>
          )}
        </div>
      </section>

      {error && (
        <div className="tenant-admin-error" role="alert">
          <span>{error}</span>
          <button onClick={() => { setError(''); setReloadKey((current) => current + 1) }}>Try again</button>
        </div>
      )}
      {loading && !loaded
        ? <TenantAdminSkeleton page="accounts" />
        : !error && accounts.length === 0
          ? <div className="tenant-payment-empty">No payment accounts yet.{canManage && <button onClick={() => setFormAccount(null)}>Add one</button>}</div>
          : !error && (
            <div className="tenant-payment-account-list">
              {accounts.map((account) => {
                const used = Number(account.dailyUsed)
                const limit = Number(account.dailyLimit)
                const usedPercent = limit > 0 ? Math.min((used / limit) * 100, 100) : 0
                const credentials = account.credentials
                const primaryDetail = credentials.account_number || credentials.wallet_address || '—'
                return (
                  <article
                    className={`tenant-payment-account-card${account.isActive ? '' : ' is-inactive'}`}
                    key={account.id}
                  >
                    <div className="tenant-payment-account-copy">
                      <div className="tenant-payment-badges">
                        <span className={`tenant-payment-gateway ${GATEWAY_COLORS[account.gateway] ?? 'other'}`}>
                          {gatewayLabel(account.gateway)}
                        </span>
                        <span className="tenant-payment-priority">Priority {account.priority}</span>
                        {account.isDeposit && <span className="tenant-payment-flow deposit">Deposits</span>}
                        {account.isWithdrawal && <span className="tenant-payment-flow withdrawal">Withdrawals</span>}
                      </div>
                      <h2>{account.label}</h2>
                      <p>{primaryDetail}{credentials.account_title ? ` - ${credentials.account_title}` : ''}{credentials.network ? ` - ${credentials.network}` : ''}</p>
                    </div>
                    <div className="tenant-payment-usage">
                      <div><span>Daily used</span><span>PKR {formatPKR(account.dailyUsed)} / {formatPKR(account.dailyLimit)}</span></div>
                      <div className="tenant-payment-progress"><span style={{ width: `${usedPercent}%` }} className={usedPercent > 80 ? 'near-limit' : ''} /></div>
                      <div className="tenant-payment-actions">
                        {canManage && (
                          <>
                            <button
                              className={`tenant-payment-toggle${account.isActive ? ' active' : ''}`}
                              disabled={savingId === account.id}
                              onClick={() => void runAction(account.id, () => updateTenantPaymentAccount(
                                sessionToken,
                                account.id,
                                accountInput(account, { isActive: !account.isActive }),
                              ))}
                            >
                              {savingId === account.id ? '…' : account.isActive ? 'Active' : 'Inactive'}
                            </button>
                            <button
                              disabled={savingId === account.id}
                              onClick={() => {
                                if (window.confirm('Reset daily usage counter to 0?')) {
                                  void runAction(account.id, () => resetTenantPaymentAccountDailyUsage(sessionToken, account.id))
                                }
                              }}
                            >
                              <RotateCcw size={12} /> Reset daily
                            </button>
                            <button disabled={!account.credentials || savingId === account.id} onClick={() => setFormAccount(account)}>
                              <Pencil size={12} /> Edit
                            </button>
                            <button
                              className="danger"
                              disabled={savingId === account.id}
                              onClick={() => {
                                if (window.confirm('Delete this payment account? This cannot be undone.')) {
                                  void runAction(account.id, () => deleteTenantPaymentAccount(sessionToken, account.id))
                                }
                              }}
                            >
                              <Trash2 size={12} /> Delete
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </article>
                )
              })}
            </div>
          )}

      {formAccount !== undefined && canManage && (
        <PaymentAccountForm
          key={formAccount?.id ?? 'new-account'}
          sessionToken={sessionToken}
          account={formAccount}
          onClose={() => setFormAccount(undefined)}
          onSaved={saveAccount}
        />
      )}
    </div>
  )
}

function accountInput(
  account: TenantPaymentAccount,
  changes: Partial<TenantPaymentAccountInput> = {},
): TenantPaymentAccountInput {
  return {
    label: account.label,
    credentials: account.credentials,
    dailyLimit: Number(account.dailyLimit),
    priority: account.priority,
    isActive: account.isActive,
    isDeposit: account.isDeposit,
    isWithdrawal: account.isWithdrawal,
    ...changes,
  }
}

type AccountDraft = TenantPaymentAccountInput & { gateway: TenantPaymentAccountGateway }

function PaymentAccountForm({
  sessionToken,
  account,
  onClose,
  onSaved,
}: {
  sessionToken: string
  account: TenantPaymentAccount | null
  onClose: () => void
  onSaved: () => void
}) {
  const initialCredentials = account?.credentials ?? {}
  const [draft, setDraft] = useState<AccountDraft>(() => ({
    gateway: (account?.gateway as TenantPaymentAccountGateway | undefined) ?? 'jazzcash',
    label: account?.label ?? '',
    credentials: {
      account_title: initialCredentials.account_title ?? '',
      account_number: initialCredentials.account_number ?? '',
      wallet_address: initialCredentials.wallet_address ?? '',
      network: initialCredentials.network ?? 'TRC20',
      qr: initialCredentials.qr ?? '',
      instructions: initialCredentials.instructions ?? '',
      merchant_id: initialCredentials.merchant_id ?? '',
      password: initialCredentials.password ?? '',
      integrity_salt: initialCredentials.integrity_salt ?? '',
      store_id: initialCredentials.store_id ?? '',
      hash_key: initialCredentials.hash_key ?? '',
      webhook_secret: initialCredentials.webhook_secret ?? '',
      sandbox: initialCredentials.sandbox ?? false,
    },
    dailyLimit: Number(account?.dailyLimit ?? 50000),
    priority: account?.priority ?? 0,
    isActive: account?.isActive ?? true,
    isDeposit: account?.isDeposit ?? true,
    isWithdrawal: account?.isWithdrawal ?? true,
  }))
  const [saving, setSaving] = useState(false)
  const [qrLoading, setQrLoading] = useState(false)
  const [error, setError] = useState('')
  const qrInput = useRef<HTMLInputElement>(null)
  const isCrypto = draft.gateway.startsWith('crypto')

  function setCredential<K extends keyof TenantPaymentAccountCredentials>(
    key: K,
    value: TenantPaymentAccountCredentials[K],
  ) {
    setDraft((current) => ({
      ...current,
      credentials: { ...current.credentials, [key]: value },
    }))
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true)
    setError('')
    const input: TenantPaymentAccountInput = {
      label: draft.label,
      credentials: draft.credentials,
      dailyLimit: draft.dailyLimit,
      priority: draft.priority,
      isActive: draft.isActive,
      isDeposit: draft.isDeposit,
      isWithdrawal: draft.isWithdrawal,
    }
    try {
      if (account) {
        await updateTenantPaymentAccount(sessionToken, account.id, input)
      } else {
        await createTenantPaymentAccount(sessionToken, { ...input, gateway: draft.gateway })
      }
      onSaved()
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to save payment account.')
      setSaving(false)
    }
  }

  async function chooseQr(file?: File) {
    if (!file) return
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 10_000_000) {
      setError('Choose a PNG, JPG, or WebP image under 10 MB.')
      return
    }
    setQrLoading(true)
    setError('')
    try {
      const qr = await compressPaymentQr(file)
      setCredential('qr', qr)
    } catch (qrError) {
      setError(qrError instanceof Error ? qrError.message : 'Unable to process this image.')
    } finally {
      setQrLoading(false)
      if (qrInput.current) qrInput.current.value = ''
    }
  }

  return (
    <div className="tenant-admin-modal-backdrop" role="presentation">
      <section
        className="tenant-admin-proof-modal tenant-payment-form-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="tenant-payment-form-title"
      >
        <header>
          <div>
            <p className="tenant-admin-eyebrow">Admin Setup</p>
            <h2 id="tenant-payment-form-title">{account ? 'Edit payment account' : 'Add payment account'}</h2>
          </div>
          <button type="button" onClick={onClose} disabled={saving} aria-label="Close payment account form"><X size={18} /></button>
        </header>
        <p className="tenant-payment-form-intro">
          {account
            ? 'Update routing, credentials, and account behavior.'
            : 'Create a new payment route for deposits, withdrawals, or both.'}
        </p>
        <form onSubmit={(event) => void submit(event)} className="tenant-payment-form">
          <section>
            <h3>Account basics</h3>
            <p>Choose a gateway, name it clearly, and decide how traffic should be routed.</p>
            <div className="tenant-payment-gateway-grid">
              {GATEWAYS.map((gateway) => (
                <button
                  type="button"
                  key={gateway.value}
                  disabled={Boolean(account)}
                  className={draft.gateway === gateway.value ? 'selected' : ''}
                  onClick={() => setDraft((current) => ({ ...current, gateway: gateway.value }))}
                >
                  <strong>{gateway.label}</strong><small>{gateway.kind}</small>
                </button>
              ))}
            </div>
            {account && <small className="tenant-payment-hint">Gateway is locked for existing accounts to avoid accidental routing changes.</small>}
            <label>
              <span>Internal label</span>
              <small>e.g. JazzCash Merchant #1</small>
              <input required maxLength={120} value={draft.label} onChange={(event) => setDraft((current) => ({ ...current, label: event.target.value }))} placeholder="Account label" />
            </label>
          </section>

          <section>
            <h3>Payment details (shown to players)</h3>
            <p>These details appear on the manual deposit checkout.</p>
            <div className="tenant-payment-form-grid">
              <label>
                <span>Account holder name</span>
                <input maxLength={120} value={draft.credentials.account_title ?? ''} onChange={(event) => setCredential('account_title', event.target.value)} placeholder="Name on the account" />
              </label>
              {!isCrypto && (
                <label>
                  <span>Account number</span>
                  <small>Number players send money to</small>
                  <input maxLength={160} value={draft.credentials.account_number ?? ''} onChange={(event) => setCredential('account_number', event.target.value)} placeholder="03001234567" />
                </label>
              )}
            </div>
            <label>
              <span>QR image</span><small>Optional — shown below the account details (PNG/JPG/WebP)</small>
              <div className="tenant-payment-qr-row">
                <div className="tenant-payment-qr-preview">
                  {draft.credentials.qr
                    ? <img src={draft.credentials.qr} alt="Payment QR preview" />
                    : <span>None</span>}
                </div>
                <input ref={qrInput} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={(event) => void chooseQr(event.target.files?.[0])} />
                <button type="button" onClick={() => qrInput.current?.click()} disabled={qrLoading}>
                  <Upload size={14} /> {qrLoading ? 'Processing…' : draft.credentials.qr ? 'Change QR' : 'Upload QR'}
                </button>
                {draft.credentials.qr && <button type="button" className="subtle" onClick={() => setCredential('qr', '')}><X size={13} /> Remove</button>}
              </div>
            </label>
            <label>
              <span>Instructions</span><small>Optional — extra guidance shown to the player</small>
              <textarea maxLength={1000} rows={3} value={draft.credentials.instructions ?? ''} onChange={(event) => setCredential('instructions', event.target.value)} placeholder="Send the exact amount, then upload your payment screenshot." />
            </label>
          </section>

          {draft.gateway === 'jazzcash' && (
            <section>
              <h3>JazzCash MWALLET API</h3>
              <p>Enter the credentials from the JazzCash merchant portal.</p>
              <div className="tenant-payment-form-grid">
                <label><span>Merchant ID</span><input maxLength={200} value={draft.credentials.merchant_id ?? ''} onChange={(event) => setCredential('merchant_id', event.target.value)} placeholder="MC12345" /></label>
                <label><span>API Password</span><input type="password" maxLength={500} value={draft.credentials.password ?? ''} onChange={(event) => setCredential('password', event.target.value)} placeholder="API password from portal" /></label>
              </div>
              <label><span>Integrity Salt (HMAC key)</span><small>Used to verify webhook signatures</small><input type="password" maxLength={500} value={draft.credentials.integrity_salt ?? ''} onChange={(event) => setCredential('integrity_salt', event.target.value)} placeholder="Salt string" /></label>
            </section>
          )}

          {draft.gateway === 'easypaisa' && (
            <section>
              <h3>Easypaisa MA Push API</h3>
              <p>Enter credentials from the Easypaisa developer portal.</p>
              <div className="tenant-payment-form-grid">
                <label><span>Store ID</span><input maxLength={200} value={draft.credentials.store_id ?? ''} onChange={(event) => setCredential('store_id', event.target.value)} placeholder="12345" /></label>
                <label><span>Hash Key</span><small>Used to compute and verify signatures</small><input type="password" maxLength={500} value={draft.credentials.hash_key ?? ''} onChange={(event) => setCredential('hash_key', event.target.value)} placeholder="Hash key from portal" /></label>
              </div>
            </section>
          )}

          {isCrypto && (
            <section>
              <h3>Crypto wallet</h3>
              <p>Set the wallet address used for the selected asset.</p>
              <label><span>Wallet address</span><input maxLength={300} value={draft.credentials.wallet_address ?? ''} onChange={(event) => setCredential('wallet_address', event.target.value)} placeholder="Wallet address" /></label>
              <div className="tenant-payment-form-grid">
                <label>
                  <span>Network</span>
                  <select value={draft.credentials.network ?? 'TRC20'} onChange={(event) => setCredential('network', event.target.value)}>
                    <option value="TRC20">TRC20 (Tron)</option><option value="ERC20">ERC20 (Ethereum)</option><option value="BEP20">BEP20 (BSC)</option>
                  </select>
                </label>
                <label><span>Webhook secret</span><small>Optional but recommended</small><input type="password" maxLength={500} value={draft.credentials.webhook_secret ?? ''} onChange={(event) => setCredential('webhook_secret', event.target.value)} placeholder="Random secret string" /></label>
              </div>
            </section>
          )}

          {!isCrypto && (
            <label className="tenant-payment-checkbox">
              <input type="checkbox" checked={draft.credentials.sandbox ?? false} onChange={(event) => setCredential('sandbox', event.target.checked)} />
              <span>Use sandbox API endpoint</span>
            </label>
          )}

          <section>
            <h3>Routing rules</h3>
            <p>Set daily capacity and choose where this account can be used.</p>
            <div className="tenant-payment-form-grid">
              <label><span>Daily limit (PKR)</span><input type="number" min="0" step="0.01" value={draft.dailyLimit} onChange={(event) => setDraft((current) => ({ ...current, dailyLimit: Number(event.target.value) }))} /></label>
              <label><span>Priority</span><small>Higher values are picked first</small><input type="number" step="1" value={draft.priority} onChange={(event) => setDraft((current) => ({ ...current, priority: Number(event.target.value) }))} /></label>
            </div>
            <div className="tenant-payment-form-grid">
              <label className="tenant-payment-checkbox"><input type="checkbox" checked={draft.isDeposit} onChange={(event) => setDraft((current) => ({ ...current, isDeposit: event.target.checked }))} /><span>Accepts deposits</span></label>
              <label className="tenant-payment-checkbox"><input type="checkbox" checked={draft.isWithdrawal} onChange={(event) => setDraft((current) => ({ ...current, isWithdrawal: event.target.checked }))} /><span>Sends withdrawals</span></label>
            </div>
            {account && <label className="tenant-payment-checkbox"><input type="checkbox" checked={draft.isActive ?? true} onChange={(event) => setDraft((current) => ({ ...current, isActive: event.target.checked }))} /><span>Account is active</span></label>}
          </section>

          {error && <p className="tenant-payment-form-error" role="alert">{error}</p>}
          <div className="tenant-payment-form-actions">
            <button type="button" className="cancel" disabled={saving} onClick={onClose}>Cancel</button>
            <button type="submit" disabled={saving || qrLoading}><Check size={15} />{saving ? 'Saving…' : account ? 'Update account' : 'Save account'}</button>
          </div>
        </form>
      </section>
    </div>
  )
}

async function compressPaymentQr(file: File): Promise<string> {
  const objectUrl = URL.createObjectURL(file)
  try {
    const image = new Image()
    image.src = objectUrl
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve()
      image.onerror = () => reject(new Error('Could not read the selected image.'))
    })
    const scale = Math.min(1, 512 / Math.max(image.naturalWidth, image.naturalHeight))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale))
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale))
    const context = canvas.getContext('2d')
    if (!context) throw new Error('Image processing is unavailable in this browser.')
    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    const result = canvas.toDataURL('image/png')
    if (result.length > 700_000) throw new Error('The processed QR is too large. Choose a smaller image.')
    return result
  } finally {
    URL.revokeObjectURL(objectUrl)
  }
}
