import { useQuery } from '@tanstack/react-query'
import { ApiError } from './api/client'
import { getCatalogue, getDepositMethods, getPromotions, getReferrals, getSpinStatus, getWithdrawalMethods } from './api/player'
import { getMyProfile, getMyWalletRecords, getMyWalletSummary, setupProfile } from './api/profile-wallet'
import { getMySupportContacts } from './api/support-contacts'
import { apiRequest } from './api/client'

export const playerQueryKeys = {
  all: ['player'] as const,
  profile: ['player', 'profile'] as const,
  wallet: ['player', 'wallet'] as const,
  walletRecords: ['player', 'wallet-records'] as const,
  catalogue: ['player', 'catalogue'] as const,
  promotions: ['player', 'promotions'] as const,
  referrals: ['player', 'referrals'] as const,
  depositMethods: ['player', 'deposit-methods'] as const,
  withdrawalMethods: ['player', 'withdrawal-methods'] as const,
  supportContacts: ['player', 'support-contacts'] as const,
  spinStatus: ['player', 'spin-status'] as const,
  depositStatus: (depositId: string) => ['player', 'deposit-status', depositId] as const,
}

export function usePlayerProfile(token?: string, enabled = true) {
  return useQuery({
    queryKey: playerQueryKeys.profile,
    queryFn: async () => {
      try {
        return await getMyProfile(token!)
      } catch (error) {
        if (!(error instanceof ApiError) || error.code !== 'PROFILE_SETUP_REQUIRED') throw error
        await setupProfile(token!)
        return getMyProfile(token!)
      }
    },
    enabled: Boolean(token) && enabled,
    staleTime: 5 * 60_000,
  })
}

export function usePlayerWallet(token?: string, enabled = true) {
  return useQuery({
    queryKey: playerQueryKeys.wallet,
    queryFn: () => getMyWalletSummary(token!),
    enabled: Boolean(token) && enabled,
    staleTime: 5_000,
  })
}

export function usePlayerWalletRecords(token?: string, enabled = true) {
  return useQuery({
    queryKey: playerQueryKeys.walletRecords,
    queryFn: () => getMyWalletRecords(token!),
    enabled: Boolean(token) && enabled,
    staleTime: 15_000,
  })
}

export function usePlayerCatalogue(token?: string, enabled = true) {
  return useQuery({
    queryKey: playerQueryKeys.catalogue,
    queryFn: () => getCatalogue(token!),
    enabled: Boolean(token) && enabled,
    staleTime: 5 * 60_000,
  })
}

export function usePlayerPromotions(token?: string, enabled = true) {
  return useQuery({
    queryKey: playerQueryKeys.promotions,
    queryFn: () => getPromotions(token!),
    enabled: Boolean(token) && enabled,
    staleTime: 5 * 60_000,
  })
}

export function usePlayerReferrals(token?: string, enabled = true) {
  return useQuery({
    queryKey: playerQueryKeys.referrals,
    queryFn: () => getReferrals(token!),
    enabled: Boolean(token) && enabled,
    staleTime: 60_000,
  })
}

export function usePlayerDepositMethods(token?: string, enabled = true) {
  return useQuery({
    queryKey: playerQueryKeys.depositMethods,
    queryFn: () => getDepositMethods(token!),
    enabled: Boolean(token) && enabled,
    staleTime: 5 * 60_000,
  })
}

export function usePlayerWithdrawalMethods(token?: string, enabled = true) {
  return useQuery({
    queryKey: playerQueryKeys.withdrawalMethods,
    queryFn: () => getWithdrawalMethods(token!),
    enabled: Boolean(token) && enabled,
    staleTime: 5 * 60_000,
  })
}

export function usePlayerSupportContacts(token?: string, enabled = true) {
  return useQuery({
    queryKey: playerQueryKeys.supportContacts,
    queryFn: () => getMySupportContacts(token!),
    enabled: Boolean(token) && enabled,
    staleTime: 15 * 60_000,
  })
}

export function usePlayerSpinStatus(token?: string, enabled = true) {
  return useQuery({
    queryKey: playerQueryKeys.spinStatus,
    queryFn: () => getSpinStatus(token!),
    enabled: Boolean(token) && enabled,
    staleTime: 30_000,
  })
}

export function usePlayerDepositStatus(token?: string, depositId?: string | null, enabled = true) {
  return useQuery({
    queryKey: playerQueryKeys.depositStatus(depositId ?? ''),
    queryFn: () => apiRequest<{ depositId: string; status: string }>(
      `/deposits/status/${encodeURIComponent(depositId!)}`,
      { sessionToken: token },
    ),
    enabled: Boolean(token && depositId) && enabled,
    staleTime: 0,
    refetchInterval: query => query.state.data?.status === 'pending'
      ? 3_000
      : query.state.status === 'error' ? 10_000 : false,
    refetchIntervalInBackground: false,
  })
}
