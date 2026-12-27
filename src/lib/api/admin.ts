import { apiRequest } from './client'

export type TenantAdminRole = 'player' | 'admin' | 'superadmin'
export type TenantAdminGameStatus = 'live' | 'coming_soon' | 'maintenance' | 'hidden'

export type TenantAdminGame = {
  slug: string
  gameType: string
  title: string
  subtitle: string
  emoji: string
  gradient: string
  glow: string | null
  payoutLabel: string | null
  badge: string | null
  featured: boolean
  sortOrder: number
  status: TenantAdminGameStatus
  cardImageUrl: string | null
  loadingImageUrl: string | null
  bannerImageUrl: string | null
}

export type TenantDiscordEvent =
  | 'deposit_requested'
  | 'deposit_confirmed'
  | 'deposit_failed'
  | 'withdrawal_requested'
  | 'withdrawal_completed'
  | 'withdrawal_failed'
export type TenantDiscordKind = 'deposit' | 'withdrawal'
export type TenantDiscordSettings = {
  enabled: boolean
  deposit_webhook_url: string
  withdrawal_webhook_url: string
  events: Record<TenantDiscordEvent, boolean>
}

export type TenantAdminOverview = {
  totalUsers: number
  activeUsers: number
  suspendedUsers: number
  bannedUsers: number
  totalBalance: string
  totalDeposits: string
  totalWithdrawals: string
  grossGamingRevenue: string
  pendingDeposits: number
  pendingWithdrawals: number
  failedWithdrawals: number
  activePaymentAccounts: number
  totalReferrals: number
}

export type TenantAdminUser = {
  userId: string
  role: TenantAdminRole
  email: string | null
  username: string | null
  displayName: string | null
  avatarUrl: string | null
  phone: string | null
  status: 'active' | 'revoked'
  isBanned: boolean
  banReason: string | null
  health: number | null
  createdAt: string
  balance: string | null
  totalDeposited: string | null
  totalWithdrawn: string | null
  currency: string | null
}

export type TenantPaymentAccountGateway =
  | 'jazzcash'
  | 'easypaisa'
  | 'crypto_usdt'
  | 'crypto_eth'

export type TenantPaymentAccountCredentials = {
  account_number?: string
  account_title?: string
  wallet_address?: string
  network?: string
  qr?: string
  instructions?: string
  merchant_id?: string
  password?: string
  integrity_salt?: string
  store_id?: string
  hash_key?: string
  webhook_secret?: string
  sandbox?: boolean
}

export type TenantPaymentAccount = {
  id: string
  gateway: string
  label: string
  credentials: TenantPaymentAccountCredentials
  isActive: boolean
  isDeposit: boolean
  isWithdrawal: boolean
  dailyLimit: string
  dailyUsed: string
  priority: number
  createdAt: string
}

export type TenantPaymentAccountInput = {
  label: string
  credentials: TenantPaymentAccountCredentials
  dailyLimit: number
  priority: number
  isActive?: boolean
  isDeposit: boolean
  isWithdrawal: boolean
}

export type TenantAdminFinanceKind = 'deposits' | 'withdrawals'
export type TenantAdminFinanceStatus =
  | 'all'
  | 'pending'
  | 'confirmed'
  | 'declined'
  | 'processing'
  | 'held'
  | 'completed'
  | 'rejected'

export type TenantAdminFinanceRow = {
  id: string
  userId: string
  email: string | null
  username: string | null
  displayName: string | null
  avatarUrl: string | null
  phone: string | null
  amount: string
  currency: string
  status: string
  createdAt: string
  paymentLabel?: string | null
  gateway?: string | null
  gatewayReference?: string | null
  senderReference?: string | null
  paymentClass?: 'actual' | 'promotion'
  proofUrl?: string | null
  hasProof?: boolean
  canReview?: boolean
  method?: string
  destination?: string
  rejectionReason?: string | null
  held?: boolean
  processedAt?: string | null
}

export type TenantAdminFinancePage = {
  rows: TenantAdminFinanceRow[]
  page: number
  pageSize: number
  total: number
  totalPages: number
  counts: {
    all: number
    pending: number
    confirmed?: number
    declined?: number
    processing?: number
    held?: number
    completed?: number
    rejected?: number
  }
}

export type TenantAdminFinanceSummary = {
  deposits: NonNullable<TenantAdminFinancePage['counts']>
  withdrawals: NonNullable<TenantAdminFinancePage['counts']>
}

export type TenantSupportContacts = {
  email: string
  phone: string
  whatsapp: string
  telegram: string
}

export function getTenantAdminOverview(sessionToken: string): Promise<TenantAdminOverview> {
  return apiRequest('/admin/dashboard', { sessionToken })
}

export function getTenantAdminGames(
  sessionToken: string,
): Promise<{ games: TenantAdminGame[] }> {
  return apiRequest('/admin/games', { sessionToken })
}

export function updateTenantAdminGame(
  sessionToken: string,
  game: TenantAdminGame,
): Promise<{ target: string }> {
  return apiRequest(`/admin/games/${encodeURIComponent(game.slug)}`, {
    method: 'PATCH',
    sessionToken,
    body: JSON.stringify(game),
  })
}

export function getTenantAdminUsers(sessionToken: string): Promise<{ users: TenantAdminUser[] }> {
  return apiRequest('/admin/users', { sessionToken })
}

export function updateTenantAdminUserRole(
  sessionToken: string,
  userId: string,
  role: TenantAdminRole,
): Promise<{ userId: string; role: TenantAdminRole }> {
  return apiRequest(`/admin/users/${encodeURIComponent(userId)}/role`, {
    method: 'PATCH',
    sessionToken,
    body: JSON.stringify({ role }),
  })
}

export function setTenantAdminPlayerHealth(
  sessionToken: string,
  userId: string,
  health: number,
): Promise<{ userId: string; health: number }> {
  return apiRequest(`/admin/users/${encodeURIComponent(userId)}/health`, {
    method: 'PATCH',
    sessionToken,
    body: JSON.stringify({ health }),
  })
}

export function setTenantAdminPlayerBan(
  sessionToken: string,
  userId: string,
  reason: string,
): Promise<{ userId: string; isBanned: boolean; banReason: string | null }> {
  return apiRequest(`/admin/users/${encodeURIComponent(userId)}/ban`, {
    method: 'POST',
    sessionToken,
    body: JSON.stringify({ reason }),
  })
}

export function clearTenantAdminPlayerBan(
  sessionToken: string,
  userId: string,
): Promise<{ userId: string; isBanned: boolean; banReason: string | null }> {
  return apiRequest(`/admin/users/${encodeURIComponent(userId)}/ban`, {
    method: 'DELETE',
    sessionToken,
  })
}

export function adjustTenantAdminPlayerBalance(
  sessionToken: string,
  userId: string,
  amount: string,
  reason: string,
): Promise<{ userId: string; balance: string }> {
  return apiRequest(`/admin/users/${encodeURIComponent(userId)}/balance-adjustments`, {
    method: 'POST',
    sessionToken,
    body: JSON.stringify({ amount, reason }),
  })
}

export function getTenantPaymentAccounts(sessionToken: string): Promise<{
  accounts: TenantPaymentAccount[]
  canManage: boolean
}> {
  return apiRequest('/admin/payment-accounts', { sessionToken })
}

export function createTenantPaymentAccount(
  sessionToken: string,
  input: TenantPaymentAccountInput & { gateway: TenantPaymentAccountGateway },
): Promise<{ created: true }> {
  return apiRequest('/admin/payment-accounts', {
    method: 'POST',
    sessionToken,
    body: JSON.stringify(input),
  })
}

export function updateTenantPaymentAccount(
  sessionToken: string,
  accountId: string,
  input: TenantPaymentAccountInput,
): Promise<{ id: string }> {
  return apiRequest(`/admin/payment-accounts/${encodeURIComponent(accountId)}`, {
    method: 'PATCH',
    sessionToken,
    body: JSON.stringify(input),
  })
}

export function resetTenantPaymentAccountDailyUsage(
  sessionToken: string,
  accountId: string,
): Promise<{ id: string; reset: true }> {
  return apiRequest(`/admin/payment-accounts/${encodeURIComponent(accountId)}/reset-daily`, {
    method: 'POST',
    sessionToken,
  })
}

export function deleteTenantPaymentAccount(
  sessionToken: string,
  accountId: string,
): Promise<{ id: string; deleted: true }> {
  return apiRequest(`/admin/payment-accounts/${encodeURIComponent(accountId)}`, {
    method: 'DELETE',
    sessionToken,
  })
}

export function getTenantAdminFinancePage(
  sessionToken: string,
  kind: TenantAdminFinanceKind,
  input: { page: number; pageSize: number; status: TenantAdminFinanceStatus; query: string },
): Promise<TenantAdminFinancePage> {
  const params = new URLSearchParams({
    page: String(input.page),
    pageSize: String(input.pageSize),
    status: input.status,
  })
  if (input.query) params.set('q', input.query)
  return apiRequest(`/admin/finance/${kind}?${params.toString()}`, {
    sessionToken,
    cache: 'no-store',
  })
}

export function getTenantAdminFinanceSummary(sessionToken: string): Promise<TenantAdminFinanceSummary> {
  return apiRequest('/admin/finance/counts', { sessionToken, cache: 'no-store' })
}

export function getTenantAdminDepositProof(
  sessionToken: string,
  depositId: string,
): Promise<{ proofUrl: string }> {
  return apiRequest(`/admin/finance/deposits/${encodeURIComponent(depositId)}/proof`, {
    sessionToken,
    cache: 'no-store',
  })
}

export function reviewTenantAdminFinance(
  sessionToken: string,
  input: {
    kind: 'deposit' | 'withdrawal'
    id: string
    decision: 'approve' | 'reject'
    reason?: string
  },
): Promise<{ kind: 'deposit' | 'withdrawal'; id: string; decision: 'approve' | 'reject' }> {
  return apiRequest('/admin/finance/review', {
    method: 'POST',
    sessionToken,
    body: JSON.stringify(input),
  })
}

export function getTenantAdminSettings(
  sessionToken: string,
): Promise<{
  supportContacts: TenantSupportContacts
  invalidSupportChannels: Array<keyof TenantSupportContacts>
}> {
  return apiRequest('/admin/settings', { sessionToken })
}

export function updateTenantSupportContacts(
  sessionToken: string,
  contacts: TenantSupportContacts,
): Promise<{ supportContacts: TenantSupportContacts }> {
  return apiRequest('/admin/settings/support-contacts', {
    method: 'PUT',
    sessionToken,
    body: JSON.stringify(contacts),
  })
}

export function getTenantAdminDiscordSettings(
  sessionToken: string,
): Promise<TenantDiscordSettings> {
  return apiRequest('/admin/settings/discord', { sessionToken })
}

export function updateTenantAdminDiscordSettings(
  sessionToken: string,
  settings: TenantDiscordSettings,
): Promise<TenantDiscordSettings> {
  return apiRequest('/admin/settings/discord', {
    method: 'PUT',
    sessionToken,
    body: JSON.stringify(settings),
  })
}

export function testTenantAdminDiscordWebhook(
  sessionToken: string,
  kind: TenantDiscordKind,
  webhookUrl: string,
): Promise<{ sent: boolean }> {
  return apiRequest('/admin/settings/discord/test', {
    method: 'POST',
    sessionToken,
    body: JSON.stringify({ kind, webhookUrl }),
  })
}
