import { lazy, Suspense, useMemo } from 'react'
import type { FormEvent } from 'react'
import { BetAmountControl } from './BetAmountControl'
import { ActionButton } from '../legacy/game-scenes/_shared/panel-ui'
import './keno-room.css'

const KenoScene = lazy(() => import('../legacy/game-scenes/keno/keno-scene').then(module => ({ default: module.KenoScene })))

type KenoRoomProps = {
  amount: string
  setAmount: (value: string) => void
  currency: string
  picks: number[]
  togglePick: (number: number, max: number) => void
  result: Record<string, unknown> | null
  busy: boolean
  error: string
  onSubmit: (event: FormEvent) => void
}

export function KenoRoom({ amount, setAmount, currency, picks, togglePick, result, busy, error, onSubmit }: KenoRoomProps) {
  const outcome = result?.outcome && typeof result.outcome === 'object' ? result.outcome as Record<string, unknown> : result ?? {}
  const drawn = useMemo(() => new Set(Array.isArray(outcome.draw) ? outcome.draw.map(Number) : []), [outcome.draw])
  const hits = [...drawn].filter(n => picks.includes(n)).length
  const won = result?.won === true || Number(result?.payout) > 0

  return <main className="keno-room">
    <section className="keno-stage" aria-label="Keno number board">
      <div className="keno-scene"><Suspense fallback={null}><KenoScene phase={result ? 'done' : busy ? 'playing' : 'idle'} fx={result ? { kind: won ? 'win' : 'lose', seq: 1 } : null} /></Suspense></div>
      <div className="keno-stage-top">
        <div className="keno-recent"><span>Recent</span><small>{result ? `${hits}/${picks.length} hit${hits === 1 ? '' : 's'}` : 'No rounds yet'}</small></div>
        <div className="keno-picked-count">{picks.length}/10 picked</div>
      </div>
      <div className={'keno-readout ' + (result ? won ? 'won' : 'lost' : '')} aria-live="polite">
        <strong>{result ? `${Number(result.multiplier ?? outcome.multiplier ?? 0).toFixed(2)}×` : '—'}</strong>
        <small>{busy ? 'Drawing…' : result ? `${hits}/${picks.length} hits` : picks.length ? 'Hit your numbers to win' : 'Pick 1–10 numbers'}</small>
      </div>
      <div className="keno-board">
        {Array.from({ length: 40 }, (_, index) => index + 1).map(number => {
          const picked = picks.includes(number)
          const isDrawn = drawn.has(number)
          return <button type="button" key={number} disabled={busy} aria-pressed={picked}
            className={`${picked ? 'picked ' : ''}${isDrawn ? 'drawn ' : ''}${picked && isDrawn ? 'hit' : ''}`}
            onClick={() => togglePick(number, 10)}>{number}</button>
        })}
      </div>
    </section>
    <form className="keno-controls" onSubmit={onSubmit}>
      <div className="keno-pick-actions">
        <button type="button" disabled={busy} onClick={() => {
          const values = Array.from({ length: 40 }, (_, i) => i + 1)
          for (let i = values.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [values[i], values[j]] = [values[j], values[i]] }
          // Toggle to clear the current selection before adding a fresh quick pick.
          picks.forEach(n => togglePick(n, 10))
          values.slice(0, 10).forEach(n => togglePick(n, 10))
        }}>Quick Pick</button>
        <button type="button" disabled={busy || picks.length === 0} onClick={() => picks.forEach(n => togglePick(n, 10))}>Clear</button>
      </div>
      <BetAmountControl amount={amount} setAmount={setAmount} disabled={busy} currency={currency} />
      <p className="keno-help">Choose 1–10 numbers on the board.</p>
      {error && <p className="keno-error" role="alert">{error}</p>}
      <ActionButton type="submit" disabled={busy || picks.length === 0}>{busy ? 'Drawing…' : `Play ${currency} ${Number(amount || 0).toFixed(2)}`}</ActionButton>
    </form>
  </main>
}
