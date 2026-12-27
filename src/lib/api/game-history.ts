import { apiRequest } from './client'

export type GameHistoryRecord = {
  id: string
  gameType: string
  amount: string
  payout: string
  profit: string
  status: string
  createdAt: string
}

export function getMyGameHistory(
  sessionToken: string,
  gameType?: string,
): Promise<GameHistoryRecord[]> {
  const filter = gameType === undefined
    ? ''
    : `?game=${encodeURIComponent(gameType)}`
  return apiRequest(`/games/history${filter}`, { sessionToken })
}
