import { useEffect, useRef, useState } from 'react'
import { CoinControls } from './CoinControls'
import { CoinThreeCanvas } from '../legacy/game-scenes/coin-flip/coin-canvas'
import { playerPost, newRequestKey } from '../lib/api/player'
import './coinflip-game.css'

type Side = 'heads' | 'tails'
type BetResponse = { outcome: { result: Side }; won: boolean; newBalance: number | string; error?: string }

export function CoinflipGame({ token, onBalance, onAction, onResult }: {
  token: string; onBalance: () => Promise<void>; onAction: () => void; onResult: (won: boolean) => void
}) {
  const [scale, setScale] = useState(() => Math.min(1, window.innerWidth / 720))
  const [amount, setAmount] = useState('100')
  const [pick, setPick] = useState<Side>('heads')
  const [busy, setBusy] = useState(false)
  const [auto, setAuto] = useState(false)
  const [result, setResult] = useState<Side | null>(null)
  const [won, setWon] = useState<boolean | null>(null)
  const [error, setError] = useState('')
  const form = useRef<HTMLFormElement>(null)
  const autoRef = useRef(false)
  useEffect(() => {
    const resize = () => setScale(Math.min(1, window.innerWidth / 720))
    window.addEventListener('resize', resize)
    return () => window.removeEventListener('resize', resize)
  }, [])
  useEffect(() => { autoRef.current = auto }, [auto])
  useEffect(() => {
    if (!auto || busy || !result) return
    const timer = window.setTimeout(() => form.current?.requestSubmit(), 1100)
    return () => window.clearTimeout(timer)
  }, [auto, busy, result])
  async function flip(e: React.FormEvent) {
    e.preventDefault()
    if (busy) return
    const stake = Number(amount)
    if (!Number.isFinite(stake) || stake < 10 || stake > 20000) { setError('Bet must be between PKR 10 and PKR 20,000.'); return }
    onAction(); setBusy(true); setError(''); setResult(null); setWon(null)
    try {
      const data = await playerPost<BetResponse>('/games/bet', token,
        { gameType: 'coinflip', amount: stake, choice: { pick } }, newRequestKey())
      window.setTimeout(() => {
        setResult(data.outcome.result); setWon(data.won); setBusy(false); onResult(data.won)
        void onBalance().catch(() => {})
        if (!autoRef.current) setAuto(false)
      }, 1100)
    } catch (cause) {
      setBusy(false); setAuto(false); setError(cause instanceof Error ? cause.message : 'Unable to flip coin.')
    }
  }
  return <div className="coinflip-frame" style={{ '--coinflip-scale': scale } as React.CSSProperties}>
    <div className="coinflip-canvas"><main className="coinflip-game">
      <section className="coinflip-stage">
        <div className="coinflip-scene"><CoinThreeCanvas result={result} flipping={busy} /></div>
        <div className="coinflip-readout" aria-live="polite">
          <strong className={won === null ? '' : won ? 'win' : 'lose'}>{busy ? '—— ——' : result ?? 'READY'}</strong>
          <span>{busy ? 'Flipping…' : `Bet on ${pick}`}</span>
        </div>
      </section>
      <CoinControls amount={amount} setAmount={setAmount} pick={pick} setPick={v => setPick(v as Side)}
        busy={busy} auto={auto} toggleAuto={() => setAuto(value => !value)} onSubmit={flip} formRef={form} />
      {error && <p className="coinflip-error" role="alert">{error}</p>}
    </main></div>
  </div>
}
