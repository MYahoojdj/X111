// Flight Deck display timing and types, adapted from X111.
export const BOARDING_MS = 6000
export const BETWEEN_ROUNDS_MS = 2400
export const MIN_STAKE = 10
export const MAX_STAKE = 500
export const MAX_MULTIPLIER = 25
const GROWTH_PER_MS = 0.00017

export type BetSlot = 0 | 1
export type FlightDeckWager = { slot: BetSlot; stake: number; target: number | null; cashedOutAt: number | null }
export type FlightDeckSettlement = { round: number; bets: FlightDeckWager[] }
export type FlightDeckBet = {
  id: string; round: number; slot: BetSlot; stake: number; target: number | null; multiplier: number | null; payout: number
}
export type FlightDeckReceipt = { balance: number; bets: FlightDeckBet[] }

export const flightDuration = (multiplier: number) => Math.log(multiplier) / GROWTH_PER_MS
export const flightMultiplier = (elapsed: number) => Math.floor(Math.exp(Math.max(0, elapsed) * GROWTH_PER_MS) * 100) / 100
export function flightDeckCashout(flightAt: number, crashAt: number, target: number | null, now: number, manual: boolean) {
  if (now < flightAt) return null
  const crashesAt = flightAt + flightDuration(crashAt)
  if (target !== null && target < crashAt && now >= flightAt + flightDuration(target)) return target
  if (!manual || now >= crashesAt) return null
  const multiplier = flightMultiplier(now - flightAt)
  return multiplier > 1 && multiplier < crashAt ? multiplier : null
}
