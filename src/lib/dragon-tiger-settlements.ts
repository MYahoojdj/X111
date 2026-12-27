import { ApiError } from './api/client'
import { apiRequest } from './api/client'
import { playerPost } from './api/player'
import { dtRoundTimes } from './dragon-tiger-sequence'
import { type DtBets } from './dragon-tiger'

type Pending = { roundNumber: number; bets: DtBets }
const timers = new Map<string, number>()
let clockOffset = 0
export const dragonNow = () => Date.now() + clockOffset
export async function syncDragonClock(token: string) {
  const sent = Date.now()
  try {
    const { now } = await apiRequest<{ now: number }>('/games/dragon-tiger/clock', { sessionToken: token, cache: 'no-store' })
    if (Number.isFinite(now)) clockOffset = now - (sent + Date.now()) / 2
  } catch { /* Use the local clock until synchronization is available. */ }
}
const storageKey = (token: string) => 'pulse-dragon-tiger-pending:' + token
export const dragonTotal = (b: DtBets) => b.dragon + b.tie + b.tiger

export function pendingDragonBets(token: string): Pending[] {
  try { return JSON.parse(sessionStorage.getItem(storageKey(token)) ?? '[]') as Pending[] }
  catch { return [] }
}
function save(token: string, entries: Pending[]) {
  sessionStorage.setItem(storageKey(token), JSON.stringify(entries))
  window.dispatchEvent(new CustomEvent('dragon-bets-changed', { detail: { token } }))
}
function schedule(token: string, roundNumber: number) {
  const key = token + ':' + roundNumber
  if (timers.has(key)) return
  const run = async () => {
    const entry = pendingDragonBets(token).find(p => p.roundNumber === roundNumber)
    if (!entry) { timers.delete(key); return }
    const remaining = dtRoundTimes(roundNumber).endsAt - dragonNow()
    if (remaining > 0) { timers.set(key, window.setTimeout(() => void run(), remaining + 150)); return }
    try {
      await playerPost('/games/dragon-tiger/settle', token, entry)
      save(token, pendingDragonBets(token).filter(p => p.roundNumber !== roundNumber))
      window.dispatchEvent(new CustomEvent('dragon-settled', { detail: { token, roundNumber } }))
      timers.delete(key)
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) { timers.delete(key); return }
      if (error instanceof ApiError && error.status < 500 && error.code !== 'ROUND_FLYING') {
        save(token, pendingDragonBets(token).filter(p => p.roundNumber !== roundNumber))
        window.dispatchEvent(new CustomEvent('dragon-settled', { detail: { token, roundNumber, error: error.message } }))
        timers.delete(key)
      } else timers.set(key, window.setTimeout(() => void run(), 3000))
    }
  }
  timers.set(key, window.setTimeout(() => void run(), Math.max(100, dtRoundTimes(roundNumber).endsAt - dragonNow() + 150)))
}
export function resumeDragonSettlements(token: string) {
  for (const entry of pendingDragonBets(token)) schedule(token, entry.roundNumber)
}
export function recordDragonBets(token: string, roundNumber: number, bets: DtBets) {
  const entries = pendingDragonBets(token).filter(p => p.roundNumber !== roundNumber)
  save(token, [...entries, { roundNumber, bets }])
  schedule(token, roundNumber)
}
