import { useEffect, useMemo, useReducer, useRef, useState } from 'react'
import { ApiError } from '../../lib/api/client'
import { playerPost } from '../../lib/api/player'
import type { WalletSummary } from '../../lib/api/profile-wallet'
import { queryClient } from '../../lib/query-client'
import { playerQueryKeys } from '../../lib/player-queries'
import { flightDeckPhase, flightDeckRoundHistory } from './flight-deck-clock'
import { createFlightDeck, flightDeckDisplay, flightDeckReducer, type FlightDeckAction, type Play } from './flight-deck-state'
import type { FlightDeckReceipt } from './flight-deck'

function restoreFlight(key: string, balance: number): Play {
  try {
    const saved = JSON.parse(sessionStorage.getItem(key) ?? 'null') as Play | null
    if (saved && Array.isArray(saved.wagers) && Array.isArray(saved.settlements) && saved.round && saved.settings) {
      return { ...saved, balance, error: null }
    }
  } catch { /* Start a fresh room if the session snapshot is unavailable. */ }
  return createFlightDeck(Date.now(), balance)
}

export function useAviatorFlight(token: string, balance: number) {
  const storageKey = 'aviator-flight-deck:' + token
  const [play, dispatch] = useReducer(flightDeckReducer, { storageKey, balance }, input => restoreFlight(input.storageKey, input.balance))
  const [retry, retrySettlement] = useReducer((n: number) => n + 1, 0)
  const [connectionError, setConnectionError] = useState('')
  const requests = useRef(new Map<number, Promise<FlightDeckReceipt>>())
  useEffect(() => {
    const tick = () => dispatch({ type: 'tick', now: Date.now() })
    const timer = window.setInterval(tick, 45)
    document.addEventListener('visibilitychange', tick)
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', tick) }
  }, [])
  useEffect(() => {
    try { sessionStorage.setItem(storageKey, JSON.stringify(play)) } catch { /* Storage may be unavailable. */ }
  // Persist changes to wagers and settlements without writing on every animation tick.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storageKey, play.round, play.wagers, play.queued, play.settlements, play.settings, play.bets, play.balance])
  useEffect(() => {
    if (Number.isFinite(balance)) dispatch({ type: 'balance', balance })
  }, [balance])
  const packet = play.settlements[0]
  useEffect(() => {
    if (!packet) return
    let active = true
    let timer: number | undefined
    async function send() {
      if (!packet) return
      let request = requests.current.get(packet.round)
      if (!request) {
        request = playerPost<FlightDeckReceipt>('/games/aviator/settle', token, packet, 'aviator-' + packet.round)
        requests.current.set(packet.round, request)
      }
      try {
        const receipt = await request
        if (active) {
          setConnectionError('')
          dispatch({ type: 'receipt', round: packet.round, receipt })
          queryClient.setQueryData<WalletSummary>(playerQueryKeys.wallet, previous =>
            previous ? { ...previous, balance: String(receipt.balance) } : previous)
        }
      } catch (error) {
        if (!active) return
        if (error instanceof ApiError && error.status < 500) {
          const message = error.status === 404
            ? 'Aviator settlement endpoint unavailable (404). Your bet remains pending.'
            : `Settlement failed: ${error.message} Your bet remains pending.`
          setConnectionError(message)
          dispatch({ type: 'error', round: packet.round, error: message })
        } else {
          setConnectionError('Settlement pending. Retrying…')
          timer = window.setTimeout(() => retrySettlement(), 5000)
        }
      } finally {
        if (requests.current.get(packet.round) === request) requests.current.delete(packet.round)
      }
    }
    void send()
    return () => { active = false; clearTimeout(timer) }
  }, [packet, token, retry])
  const ended = flightDeckPhase(play.round, play.now) === 'ended'
  const rounds = useMemo(() => flightDeckRoundHistory(play.round, ended), [play.round, ended])
  const state = flightDeckDisplay(play, rounds)
  const act = (action: FlightDeckAction) => dispatch({ type: 'control', action, now: Date.now(), round: state.round })
  return { state, act, cashout: play.cashout, error: connectionError || play.error, retrySettlement }
}
