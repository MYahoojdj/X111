import { lazy, Suspense, useEffect, useRef, useState, type FormEvent } from 'react'

const Warp = lazy(() => import('../legacy/game-scenes/limbo/limbo-warp').then(m => ({ default: m.LimboWarp })))
const MIN = 1.05
const MAX = 1000
const LOG_MIN = Math.log(MIN)
const LOG_RANGE = Math.log(MAX) - LOG_MIN
const clamp = (n: number) => Math.min(MAX, Math.max(MIN, Number.isFinite(n) ? n : MIN))
const fmt = (n: number) => n.toLocaleString('en-PK', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

export function LimboRoom({ amount, setAmount, target, setTarget, currency, busy, result, error, onSubmit }: {
  amount: string; setAmount: (v: string) => void; target: string; setTarget: (v: string) => void
  currency: string; busy: boolean; result: Record<string, unknown> | null; error: string; onSubmit: (e: FormEvent) => void
}) {
  const [auto, setAuto] = useState(false)
  const form = useRef<HTMLFormElement>(null)
  const autoRef = useRef(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const lastResult = useRef<Record<string, unknown> | null>(null)
  const value = clamp(Number(target))
  const outcome = result?.outcome && typeof result.outcome === 'object' ? result.outcome as Record<string, unknown> : result
  const rolled = outcome ? Number(outcome.result ?? 1) : 1
  const won = result?.won === true
  const phase = busy ? 'rolling' : result ? won ? 'won' : 'lost' : 'idle'
  const slider = Math.round((Math.log(value) - LOG_MIN) / LOG_RANGE * 1000)
  const valid = Number(target) >= MIN && Number(target) <= MAX && Number(amount) >= 10 && Number(amount) <= 20000
  const stop = () => {
    autoRef.current = false
    setAuto(false)
    if (timer.current) clearTimeout(timer.current)
    timer.current = null
  }
  useEffect(() => () => { autoRef.current = false; if (timer.current) clearTimeout(timer.current) }, [])
  useEffect(() => {
    if (error) { autoRef.current = false; setAuto(false); return }
    if (busy || !result || lastResult.current === result) return
    lastResult.current = result
    if (autoRef.current) timer.current = setTimeout(() => { if (autoRef.current) form.current?.requestSubmit() }, 900)
  }, [busy, result, error])
  function toggleAuto() {
    if (autoRef.current) { stop(); return }
    if (!valid || busy) return
    lastResult.current = result
    autoRef.current = true
    setAuto(true)
    form.current?.requestSubmit()
  }
  const presetTarget = (n: number) => setTarget(n.toFixed(2))
  const scaleAmount = (factor: number) => setAmount(String(Math.max(10, Math.min(20000, Math.round((Number(amount) || 10) * factor * 100) / 100))))
  return <div className="game-layout limbo-layout">
    <section className="limbo-stage">
      <Suspense fallback={<div className="limbo-ring-fallback" />}><Warp phase={phase} multiplier={Number.isFinite(rolled) ? rolled : 1} accent="#2b8cff" /></Suspense>
      <div className="limbo-focal" aria-hidden="true" />
      {result && !busy && <div className={'limbo-tint ' + (won ? 'win' : 'loss')} aria-hidden="true" />}
      <div className="limbo-readout" role="status" aria-live="polite">
        <strong className={result && !busy ? won ? 'win' : 'loss' : ''}>{(busy ? 1 : rolled).toFixed(2)}×</strong>
        {result && !busy
          ? <span className={'limbo-result ' + (won ? 'win' : 'loss')}>{won ? '+' : '-'}{currency} {fmt(won ? Number(amount) * (value - 1) : Number(amount))}</span>
          : <small>{busy ? 'Rolling…' : 'Win at ' + value.toFixed(2) + '× or higher'}</small>}
      </div>
    </section>
    <aside className="limbo-controls">
      <form ref={form} onSubmit={onSubmit}>
        <section className="limbo-panel">
          <div className="limbo-title"><span>Target multiplier</span><b>{value.toFixed(2)}×</b></div>
          <div className="limbo-slider">
            <div className="limbo-track"><i style={{ width: slider / 10 + '%' }} /></div>
            <input aria-label="Target multiplier slider" type="range" min={0} max={1000} value={slider} disabled={busy || auto}
              onChange={e => {
                const n = Math.exp(LOG_MIN + Number(e.target.value) / 1000 * LOG_RANGE)
                presetTarget(n < 10 ? Number(n.toFixed(2)) : n < 100 ? Number(n.toFixed(1)) : Math.round(n))
              }} />
            <i className="limbo-thumb" style={{ left: slider / 10 + '%' }} />
          </div>
          <div className="limbo-targets">
            {[2, 5, 10, 50].map(n => <button type="button" key={n} disabled={busy || auto} aria-pressed={value === n}
              onClick={() => presetTarget(n)}>{n}×</button>)}
            <label><input aria-label="Custom target multiplier" type="number" min={MIN} max={MAX} step=".01" value={target}
              disabled={busy || auto} onChange={e => setTarget(e.target.value)}
              onBlur={() => presetTarget(clamp(Number(target)))} required /><span>×</span></label>
          </div>
        </section>
        <section className="limbo-panel">
          <div className="limbo-title"><span>Bet amount</span></div>
          <div className="limbo-presets">{[100, 500, 1000, 5000].map(n => <button type="button" key={n}
            disabled={busy || auto} aria-pressed={Number(amount) === n} onClick={() => setAmount(String(n))}>{n >= 1000 ? n / 1000 + 'k' : n}</button>)}</div>
          <div className="limbo-amount"><label><span>{currency}</span><input aria-label="Bet amount" type="number" min="10" max="20000" step=".01"
            value={amount} disabled={busy || auto} onChange={e => setAmount(e.target.value)} required /></label>
            <button type="button" disabled={busy || auto} onClick={() => scaleAmount(.5)}>½</button>
            <button type="button" disabled={busy || auto} onClick={() => scaleAmount(2)}>2×</button>
          </div>
          <div className="limbo-stats">
            <div><small>Win chance</small><b>{(.99 / value * 100).toFixed(2)}%</b></div>
            <div><small>Multiplier</small><b className="accent">{value.toFixed(2)}×</b></div>
            <div><small>Profit</small><b>+{Math.max(0, Number(amount) * (value - 1) || 0).toLocaleString('en-PK', { maximumFractionDigits: 0 })}</b></div>
          </div>
        </section>
        {error && <p className="notice" role="alert">{error}</p>}
        <div className="limbo-actions">
          <button type="submit" disabled={busy || auto || !valid}>{busy ? 'Rolling…' : 'Roll'}</button>
          <button type="button" onClick={toggleAuto} disabled={!auto && (busy || !valid)}>{auto ? 'Stop' : 'Auto'}</button>
        </div>
      </form>
    </aside>
  </div>
}
