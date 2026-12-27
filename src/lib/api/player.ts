import { apiRequest } from './client'

export type CatalogueGame = {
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
  status: string
  cardImageUrl: string | null
  loadingImageUrl: string | null
  bannerImageUrl: string | null
}

export type Promotion = {
  id: string
  title: string
  description: string | null
  image_url: string | null
  bg_color: string | null
  content: string | null
  cta_label: string | null
  cta_action: string | null
}
export type SpinStatus = {
  available: boolean
  hasDeposited: boolean
  enabled: boolean
  nextResetAt: string
  segments: Array<{ label: string; amount: number; color: string }>
  lastPrize: string | null
}
export type DailyRewardStatus = {
  enabled: boolean
  day: string
  amount: number
  nextResetAt: string
  claimedAmount: number | null
}
export type DepositMethods = {
  mode: string
  accounts: Array<{
    id: string
    gateway: string
    label: string
    account_title: string | null
    account_number: string | null
    wallet_address: string | null
    network: string | null
    qr: string | null
    instructions: string | null
  }>
  gateways: Array<{ gateway: string; requiresAccount: boolean }>
}
export type WithdrawalMethods = { mode: string; methods: Array<{ gateway: string; logo?: string | null }> }
export type ReferralData = {
  code: string
  summary: { total: number; active: number; earned: string }
  referrals: Array<{ id: string; username: string | null; status: string; total_earned: string; created_at: string }>
  earnings: Array<Record<string, unknown>>
}

export const getCatalogue = (sessionToken: string) => apiRequest<CatalogueGame[]>('/games/catalogue', { sessionToken })
export const getPromotions = (sessionToken: string) => apiRequest<Promotion[]>('/promotions/lobby', { sessionToken })
export const getSpinStatus = (sessionToken: string) => apiRequest<SpinStatus>('/daily-spin/status', { sessionToken })
export const getDailyRewardStatus = (sessionToken?: string) => apiRequest<DailyRewardStatus>('/daily-reward/status', { sessionToken })
export const getDepositMethods = (sessionToken: string) => apiRequest<DepositMethods>('/deposits/methods', { sessionToken })
export const getWithdrawalMethods = (sessionToken: string) => apiRequest<WithdrawalMethods>('/withdrawals/methods', { sessionToken })
export const getReferrals = (sessionToken: string) => apiRequest<ReferralData>('/me/referrals', { sessionToken })

export function playerPost<T>(path: string, sessionToken: string, body?: object, key?: string): Promise<T> {
  return apiRequest(path, {
    method: 'POST',
    sessionToken,
    ...(body ? { body: JSON.stringify(body) } : {}),
    ...(key ? { headers: { 'Idempotency-Key': key } } : {}),
  })
}

export const newRequestKey = () => crypto.randomUUID()
export const claimDailyReward = (sessionToken: string, day: string) => playerPost<DailyRewardStatus>('/daily-reward/claim', sessionToken, { day }, newRequestKey())
