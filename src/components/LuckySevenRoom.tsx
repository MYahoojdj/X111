import { lazy, Suspense, useEffect, useRef, useState, type FormEvent } from 'react'
import type { DiceController } from '../legacy/game-scenes/lucky-seven/dice-pair-canvas'
import { DieFace } from '../legacy/game-scenes/lucky-seven/dice-faces'
import { ProbabilityBar, TotalStrip, SIDE_META } from '../legacy/game-scenes/lucky-seven/odds-strips'
import { SEVEN_COMBOS, SEVEN_SIDES, type SevenSide } from '../legacy/game-scenes/lucky-seven/seven-display'

const DicePair = lazy(() => import('../legacy/game-scenes/lucky-seven/dice-pair-canvas').then(m => ({ default: m.DicePairCanvas })))
const presets = [100, 500, 1000, 5000]
const fmt = (n: number) => n.toLocaleString('en-PK', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const multiplier = (side: SevenSide) => Number((.98 / (SEVEN_COMBOS[side] / 36)).toFixed(2))
const isSide = (s: string): s is SevenSide => s === 'under' || s === 'seven' || s === 'over'
type Roll = { dice: [number, number]; total: number; side: SevenSide; won: boolean; profit: number; stake: number }

function readRoll(result: Record<string, unknown> | null, side: SevenSide, stake: number): Roll | null {
  if (!result) return null
  const outcome = result.outcome && typeof result.outcome === 'object' ? result.outcome as Record<string, unknown> : result
  const dice = outcome.dice
  if (!Array.isArray(dice) || dice.length !== 2 || !dice.every(n => Number.isInteger(n) && n >= 1 && n <= 6)) return null
  const total = dice[0] + dice[1]
  return { dice: [dice[0], dice[1]], total, side, won: result.won === true, profit: Number(result.profit ?? 0), stake }
}

export function LuckySevenRoom({ amount, setAmount, side, setSide, currency, busy, result, error, onSubmit }: {
  amount: string; setAmount: (v: string) => void; side: string; setSide: (v: string) => void
  currency: string; busy: boolean; result: Record<string, unknown> | null; error: string; onSubmit: (e: FormEvent) => void
}) {
  const picked: SevenSide = isSide(side) ? side : 'under'
  const controller = useRef<DiceController | null>(null)
  const form = useRef<HTMLFormElement>(null)
  const [landed, setLanded] = useState(false)
  const [history, setHistory] = useState<Roll[]>([])
  const [stats, setStats] = useState({ rounds: 0, wins: 0, net: 0 })
  const [autoRounds, setAutoRounds] = useState(10)
  const [autoLeft, setAutoLeft] = useState<number | null>(null)
  const remaining = useRef(0)
  const lastResult = useRef<Record<string, unknown> | null>(null)
  const current = useRef<Roll | null>(null)
  const active = useRef(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const locked = busy || autoLeft !== null
  const valid = Number.isFinite(Number(amount)) && Number(amount) >= 10 && Number(amount) <= 20000
  const stop = () => {
    active.current = false
    if (timer.current) clearTimeout(timer.current)
    timer.current = null
    setAutoLeft(null)
  }
  useEffect(() => () => { active.current = false; if (timer.current) clearTimeout(timer.current) }, [])
  useEffect(() => {
    if (busy) { setLanded(false); controller.current?.roll() }
  }, [busy])
  useEffect(() => {
    if (error) { active.current = false; setAutoLeft(null); controller.current?.cancel() }
    if (!result || result === lastResult.current) return
    lastResult.current = result
    current.current = readRoll(result, picked, Number(amount))
    if (current.current) controller.current?.reveal(current.current.dice)
    else { active.current = false; setAutoLeft(null); controller.current?.cancel() }
  }, [result, error, picked, amount])
  function settled() {
    const roll = current.current
    if (!roll) return
    current.current = null
    setLanded(true)
    setHistory(h => [roll, ...h].slice(0, 12))
    setStats(s => ({ rounds: s.rounds + 1, wins: s.wins + Number(roll.won),
      net: s.net + (roll.won ? roll.profit : -roll.stake) }))
    if (!active.current) return
    if (Number.isFinite(remaining.current)) remaining.current -= 1
    if (remaining.current <= 0) { stop(); return }
    setAutoLeft(remaining.current)
    timer.current = setTimeout(() => { if (active.current) form.current?.requestSubmit() }, 900)
  }
  function startAuto() {
    if (active.current) { stop(); return }
    if (!valid || busy) return
    remaining.current = autoRounds === 0 ? Infinity : autoRounds
    active.current = true
    setAutoLeft(remaining.current)
    form.current?.requestSubmit()
  }
  const shown = landed ? readRoll(result, picked, Number(amount)) : null
  const scale = (factor: number) => setAmount(String(Math.max(10, Math.min(20000, Math.round((Number(amount) || 10) * factor * 100) / 100))))
  return <div className="game-layout lucky-seven-layout">
    <section className="lucky-seven-stage">
      <div className="ls-grid" aria-hidden="true" />
      <span className="ls-live">Live dice</span>
      <div className="ls-canvas"><Suspense fallback={<div className="ls-fallback"><DieFace value={3} size={96} /><DieFace value={4} size={96} /></div>}>
        <DicePair initial={[3, 4]} onSettled={settled} controllerRef={controller} />
      </Suspense></div>
      <ol className="ls-history" aria-label="Last rolls">{history.map((h, i) => <li key={i} className={h.won ? 'win' : 'loss'}>{h.total}</li>)}</ol>
      <div className="ls-banner" role="status" aria-live="polite">
        {shown ? <><div className={'ls-total ' + (shown.won ? 'win' : 'loss')}>
          <DieFace value={shown.dice[0]} size={30} />{shown.total}<DieFace value={shown.dice[1]} size={30} /></div>
          <span className={shown.won ? 'win' : 'loss'}>{SIDE_META[shown.total < 7 ? 'under' : shown.total > 7 ? 'over' : 'seven'].label} · {shown.won ? '+' : '-'}{currency} {fmt(shown.won ? shown.profit : shown.stake)}</span></>
          : <><strong>{busy ? '…' : '?'}</strong><small>{busy ? 'Rolling' : 'Bet on ' + SIDE_META[picked].label}</small></>}
      </div>
    </section>
    <aside className="lucky-seven-controls">
      <section className="ls-panel">
        <h3>Your pick</h3>
        <div className="ls-picks" role="group" aria-label="Choose a side">
          {SEVEN_SIDES.map((s, i) => <button type="button" key={s} disabled={locked} aria-pressed={picked === s}
            className={'ls-pick ' + (picked === s ? 'selected' : '')} onClick={() => setSide(s)}>
            <em>{i + 1}</em><b className={SIDE_META[s].text}>{SIDE_META[s].label}</b><small>{SIDE_META[s].range}</small>
            <strong>{multiplier(s).toFixed(2)}×</strong><small>{(SEVEN_COMBOS[s] / 36 * 100).toFixed(1)}%</small>
          </button>)}
        </div>
        <div className="ls-odds"><ProbabilityBar picked={picked} landed={shown ? shown.total < 7 ? 'under' : shown.total > 7 ? 'over' : 'seven' : null} />
          <TotalStrip picked={picked} landedTotal={shown?.total ?? null} /></div>
      </section>
      <form ref={form} onSubmit={onSubmit}>
        <section className="ls-panel">
          <h3>Bet amount</h3>
          <div className="ls-presets">{presets.map(p => <button key={p} type="button" disabled={locked}
            aria-pressed={Number(amount) === p} onClick={() => setAmount(String(p))}>{p >= 1000 ? p / 1000 + 'k' : p}</button>)}</div>
          <div className="ls-amount"><label><span>{currency}</span><input aria-label="Bet amount" type="number" min="10" max="20000" step=".01"
            value={amount} disabled={locked} required onChange={e => setAmount(e.target.value)} /></label>
            <button type="button" disabled={locked} onClick={() => scale(.5)}>½</button>
            <button type="button" disabled={locked} onClick={() => scale(2)}>2×</button>
            <button type="button" disabled={locked} onClick={() => setAmount('20000')}>Max</button>
          </div>
          <div className="ls-profit"><span>Profit on win</span><b>+{currency} {fmt(valid ? Number(amount) * (multiplier(picked) - 1) : 0)}</b></div>
        </section>
        {error && <p className="notice" role="alert">{error}</p>}
        <button className="ls-roll" type="submit" disabled={locked || !valid}>{busy ? 'Rolling…' : autoLeft !== null ? 'Auto-play running' : 'Roll dice'}</button>
      </form>
      <section className="ls-panel ls-auto">
        <h3>Auto-play</h3>
        <div className="ls-presets">{[5, 10, 25, 0].map(n => <button key={n} type="button" disabled={autoLeft !== null}
          aria-pressed={autoRounds === n} onClick={() => setAutoRounds(n)}>{n || '∞'}</button>)}</div>
        <button type="button" className="ls-auto-action" disabled={autoLeft === null && (busy || !valid)} onClick={startAuto}>
          {autoLeft === null ? 'Start auto' : 'Stop · ' + (Number.isFinite(autoLeft) ? autoLeft + ' left' : '∞')}</button>
      </section>
      <div className="ls-stats">{[
        ['Rounds', stats.rounds], ['Wins', stats.wins],
        ['Net ' + currency, fmt(stats.net)]
      ].map(([label, value]) => <div key={label}><small>{label}</small><b>{value}</b></div>)}</div>
    </aside>
  </div>
}
