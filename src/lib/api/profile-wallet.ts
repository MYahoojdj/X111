import { apiRequest } from './client'

export type Profile = {
  id: string
  username: string | null
  displayName: string | null
  email?: string | null
  phone: string | null
  avatarUrl: string | null
  referralCode: string
  kycStatus: string
  health: number
  createdAt: string
}

export type ProfileUpdate = Partial<{
  username: string
  displayName: string
  phone: string
  avatarUrl: string
}>

export type WalletSummary = {
  balance: string
  currency: string
  isLocked: boolean
  totalDeposited: string
  withdrawUnlockAt: string
  canWithdraw: boolean
  depositsNeededToUnlock: string
}

export type WalletRecords = {
  transactions: Array<{
    id: string
    type: string
    amount: string
    balance_after: string
    description: null
    created_at: string
  }>
  bets: Array<{
    id: string
    amount: string
    payout: string
    profit: string
    status: string
    game_type: string
    multiplier: string | null
    record_status?: string
    record_label?: string
    created_at: string
  }>
  deposits: Array<{
    id: string
    amount: string
    bonus?: string | number | null
    currency: string
    status: string
    gateway: string | null
    account_label: string | null
    created_at: string
  }>
  withdrawals: Array<{
    id: string
    amount: string
    currency: string
    method: string
    destination: string
    status: string
    created_at: string
  }>
  wallet: {
    balance: string
    total_deposited: string
    total_withdrawn: string
    total_won: string
    total_wagered: string
    currency: string
    is_locked: boolean
  } | null
}

export function setupProfile(sessionToken: string, referredByCode?: string): Promise<{ ok: true }> {
  return apiRequest('/auth/setup-profile', {
    method: 'POST',
    sessionToken,
    ...(referredByCode ? { body: JSON.stringify({ referredByCode }) } : {}),
  })
}

export function getMyProfile(sessionToken: string): Promise<Profile> {
  return apiRequest('/me/profile', { sessionToken })
}

export function updateMyProfile(
  sessionToken: string,
  profile: ProfileUpdate,
): Promise<Profile> {
  return apiRequest('/me/profile', {
    method: 'PATCH',
    sessionToken,
    body: JSON.stringify(profile),
  })
}

export function getMyWalletSummary(sessionToken: string): Promise<WalletSummary> {
  return apiRequest('/wallet/summary', { sessionToken })
}

export function getMyWalletRecords(sessionToken: string): Promise<WalletRecords> {
  return apiRequest('/wallet/records', { sessionToken })
}
