import { useEffect, useRef, useState, type FormEvent } from 'react'
import { NexSlotsReels, type ReelsPhase } from '../legacy/game-scenes/nex-slots/reels'
import { SymbolArt } from '../legacy/game-scenes/nex-slots/symbol-art'
import { NEX_SLOTS_PAYLINES, NEX_SLOTS_PAYTABLE, SLOT_SYMBOLS, type SlotSymbol, type PayingSlotSymbol, type SlotsGrid, type SlotsLineWin } from '../legacy/game-scenes/nex-slots/slots-display'
import * as audio from '../legacy/game-scenes/nex-slots/slots-audio'
import { fireGameResultFx } from './game-result-fx'

const INITIAL: SlotsGrid = [['J','Q','K'],['A','GEM','BELL'],['Q','SEVEN','J'],['K','WILD','A'],['GEM','BELL','SEVEN']]
const PAYING: PayingSlotSymbol[] = ['J','Q','K','A','GEM','BELL','SEVEN']
const fmt = (n: number) => n.toLocaleString('en-PK', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
type Spin = { grid: SlotsGrid; lineWins: SlotsLineWin[]; payout: number; multiplier: number }
function readSpin(result: Record<string, unknown> | null): Spin | null {
  if (!result) return null
  const outcome = result.outcome && typeof result.outcome === 'object' ? result.outcome as Record<string, unknown> : result
  const grid = outcome.grid
  if (!Array.isArray(grid) || grid.length !== 5 || !grid.every(r => Array.isArray(r) && r.length === 3 && r.every(s => (SLOT_SYMBOLS as readonly unknown[]).includes(s)))) return null
  const wins = Array.isArray(outcome.lineWins) ? outcome.lineWins.filter(w => w && Number.isInteger(w.line) && w.line >= 0 && w.line < 10) as SlotsLineWin[] : []
  return { grid: grid as SlotsGrid, lineWins: wins, payout: Number(result.payout ?? 0), multiplier: Number(result.multiplier ?? 0) }
}
export function NexSlotsRoom({ amount, setAmount, currency, busy, result, error, onSubmit }: {
  amount: string; setAmount: (v: string) => void; currency: string; busy: boolean
  result: Record<string, unknown> | null; error: string; onSubmit: (e: FormEvent) => void
}) {
  const [grid, setGrid] = useState<SlotsGrid>(INITIAL)
  const [phase, setPhase] = useState<ReelsPhase>('idle')
  const [token, setToken] = useState(0)
  const [turbo, setTurbo] = useState(false)
  const [dialog, setDialog] = useState<'paytable' | 'auto' | null>(null)
  const [history, setHistory] = useState<Spin[]>([])
  const [selected, setSelected] = useState<Spin | null>(null)
  const [activeLine, setActiveLine] = useState(0)
  const [left, setLeft] = useState<number | null>(null)
  const form = useRef<HTMLFormElement>(null)
  const last = useRef<Record<string, unknown> | null>(null)
  const remaining = useRef(0)
  const running = useRef(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const pending = useRef<Spin | null>(null)
  const spin = readSpin(result)
  const valid = Number(amount) >= 10 && Number(amount) <= 20000
  function stop() {
    running.current = false
    setLeft(null)
    if (timer.current) clearTimeout(timer.current)
    timer.current = null
  }
  useEffect(() => () => { running.current = false; if (timer.current) clearTimeout(timer.current); audio.dispose() }, [])
  useEffect(() => {
    if (!busy) return
    setPhase('spinning')
    audio.setVolume(localStorage.getItem('nex11-muted') === 'true' ? 0 : .65)
    audio.startSpin(turbo)
  }, [busy, turbo])
  useEffect(() => {
    if (error) { running.current = false; setLeft(null); setPhase('idle'); audio.stopSpin() }
    if (!result || result === last.current) return
    last.current = result
    const next = readSpin(result)
    if (!next) { running.current = false; setLeft(null); setPhase('idle'); audio.stopSpin(); return }
    pending.current = next
    setGrid(next.grid); setActiveLine(0); setToken(t => t + 1); setPhase('landing')
  }, [result, error])
  function settled() {
    const next = pending.current
    if (!next) return
    pending.current = null
    setPhase('idle'); audio.stopSpin()
    fireGameResultFx('nex-slots', next.payout > 0)
    if (next.payout > 0) audio.win(next.multiplier >= 20 ? 'mega' : next.multiplier >= 5 ? 'big' : 'small')
    setHistory(h => [next, ...h].slice(0, 10))
    if (!running.current) return
    remaining.current -= 1
    if (remaining.current <= 0) { stop(); return }
    setLeft(remaining.current)
    timer.current = setTimeout(() => { if (running.current) form.current?.requestSubmit() }, 900)
  }
  function startAuto(count: number) {
    if (!valid || busy) return
    void audio.unlock()
    running.current = true; remaining.current = count; last.current = result
    setLeft(count); setDialog(null); form.current?.requestSubmit()
  }
  function submit(e: FormEvent) { void audio.unlock(); onSubmit(e) }
  const win = spin?.lineWins[activeLine] ?? null
  return <div className="slots-room">
    <div className="slots-top">
      <section className="slots-reels-frame">
        <NexSlotsReels grid={grid} phase={phase} landingToken={token} activeWin={phase === 'idle' ? win : null}
          turbo={turbo} onReelStop={i => audio.reelStop(i as audio.ReelIndex)} onSettled={settled} />
      </section>
      <div className={'slots-banner ' + (phase === 'idle' && spin?.payout ? 'won' : '')} role="status" aria-live="polite">
        {phase !== 'idle' ? 'Reels spinning…' : spin?.payout ? '+' + currency + ' ' + fmt(spin.payout) : spin ? 'No win this spin' : 'Set your stake and spin'}
        {phase === 'idle' && spin && spin.lineWins.length > 1 && <div className="slots-lines">{spin.lineWins.map((w, i) =>
          <button type="button" key={i} aria-pressed={activeLine === i} onClick={() => setActiveLine(i)}>L{w.line + 1}</button>)}</div>}
      </div>
    </div>
    <div className="slots-scroll"><div className="slots-controls">
      <section className="slots-stake">
        <header><h3>Stake</h3><button type="button" className="slots-paytable" onClick={() => setDialog('paytable')}>Paytable</button></header>
        <div className="slots-presets">{[10,50,100,500,1000].map(n => <button key={n} type="button" disabled={busy || left !== null}
          aria-pressed={Number(amount) === n} onClick={() => setAmount(String(n))}>{n === 1000 ? '1k' : n}</button>)}</div>
        <div className="slots-amount">
          <button type="button" disabled={busy || left !== null} aria-label="Decrease stake" onClick={() => setAmount(String(Math.max(10, Number(amount) - Math.max(10, Number(amount) * .1))))}>−</button>
          <label><span>{currency}</span><input aria-label="Stake" type="number" min="10" max="20000" step=".01" value={amount}
            disabled={busy || left !== null} onChange={e => setAmount(e.target.value)} /></label>
          <button type="button" disabled={busy || left !== null} aria-label="Increase stake" onClick={() => setAmount(String(Math.min(20000, Number(amount) + Math.max(10, Number(amount) * .1))))}>+</button>
        </div>
      </section>
      <form ref={form} onSubmit={submit}>
        <div className="slots-actions">
          <button type="submit" disabled={busy || left !== null || !valid}>Spin</button>
          <button type="button" onClick={() => left !== null ? stop() : setDialog('auto')} disabled={busy && left === null}>{left === null ? 'Auto' : 'Stop · ' + left}</button>
          <button type="button" aria-pressed={turbo} disabled={busy} onClick={() => setTurbo(t => !t)}>Turbo</button>
        </div>
      </form>
      {history.length > 0 && <div className="slots-history">{history.map((h, i) => <button key={i} type="button" onClick={() => setSelected(h)}>{h.multiplier.toFixed(2)}×</button>)}</div>}
      {error && <p className="notice" role="alert">{error}</p>}
    </div></div>
    {(dialog || selected) && <div className="slots-modal" role="dialog" aria-modal="true" aria-label={selected ? 'Spin details' : dialog === 'auto' ? 'Auto-spin' : 'Paytable'}>
      <section><header><h2>{selected ? 'Spin details' : dialog === 'auto' ? 'Auto-spin' : 'Paytable'}</h2>
        <button type="button" aria-label="Close" onClick={() => { setDialog(null); setSelected(null) }}>×</button></header>
        {selected ? <><NexSlotsReels grid={selected.grid} phase="idle" landingToken={0} activeWin={null} /><p>Payout {currency} {fmt(selected.payout)}</p></>
          : dialog === 'auto' ? <div className="slots-auto-counts">{[10,25,50].map(n => <button type="button" key={n} onClick={() => startAuto(n)}>{n} spins</button>)}</div>
          : <><div className="slots-payrows">{PAYING.map(s => <div key={s}><SymbolArt symbol={s as SlotSymbol} className="h-10 w-10" />
            {[3,4,5].map(n => <span key={n}>{n} symbols<br />{currency} {fmt(NEX_SLOTS_PAYTABLE[s][n as 3 | 4 | 5] / 10 * (Number(amount) || 10))}</span>)}</div>)}</div>
            <h3>10 fixed paylines</h3><div className="slots-paylines">{NEX_SLOTS_PAYLINES.map((line, i) => <div key={i}>
              <svg viewBox="0 0 100 48" aria-label={'Payline ' + (i + 1)}><polyline points={line.map((r, x) => (x * 22 + 6) + ',' + (r * 17 + 7)).join(' ')} fill="none" stroke="#f6d27a" strokeWidth="3" /></svg>Line {i + 1}</div>)}</div></>}
      </section>
    </div>}
  </div>
}
