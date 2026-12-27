import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { Building2, Coins, Gauge, Settings2, Target, Wallet } from 'lucide-react'
import type { SceneAction, ScenePlacement } from '../legacy/game-scenes/tower-crash/tower-scene'
import { practiceDrop, type PracticePlacement } from '../legacy/game-scenes/tower-crash/tower-practice'
import { TowerCrashControls } from './TowerCrashControls'
import './tower-crash-room.css'

const TowerScene = lazy(() => import('../legacy/game-scenes/tower-crash/tower-scene').then(m => ({ default: m.TowerCrashScene })))
const risks: Record<string, number> = { easy: 90, normal: 80, hard: 65, extreme: 50 }
const palettes = ['green', 'charcoal', 'yellow', 'red'] as const
const noPlacements: ScenePlacement[] = []
const title = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

export function TowerCrashRoom({ amount, setAmount, currency, risk, setRisk, round, result, busy, error, pendingSettlement, onStart, onBuild, onCollect, onRetry, onReset }: {
  amount: string; setAmount: (v: string) => void; currency: string; risk: string; setRisk: (v: string) => void
  round: { floors?: number; multiplier: number; placements?: ScenePlacement[]; stake?: number; difficulty?: string } | null
  result: Record<string, unknown> | null; busy: boolean; error: string
  pendingSettlement: boolean
  onStart: () => void; onBuild: () => void; onCollect: () => void; onRetry: () => void; onReset: () => void
}) {
  const [settings, setSettings] = useState(false)
  const [mode, setMode] = useState<'money' | 'practice'>('money')
  const [quality, setQuality] = useState<'high' | 'low'>('high')
  const [practice, setPractice] = useState<{ placements: PracticePlacement[]; score: number; best: number; combo: number; failed: boolean }>({ placements: [], score: 0, best: 0, combo: 0, failed: false })
  const [swingX, setSwingX] = useState(0)
  const swing = useRef(0)
  const clock = useRef(0)
  const [ready, setReady] = useState(false)
  const [action, setAction] = useState<SceneAction | null>(null)
  const [reset, setReset] = useState(0)
  const previous = useRef(round?.placements?.length ?? 0)
  const floors = round?.floors ?? 0
  const effectiveRisk = round?.difficulty && risks[round.difficulty] ? round.difficulty : risk
  const placements = mode === 'practice'
    ? practice.placements
    : round?.placements ?? (Array.isArray(result?.placements) ? result.placements : noPlacements)
  const next = Math.min(2000, Math.floor((99 / (risks[effectiveRisk] ?? 80)) ** (floors + 1) * 10000) / 10000)
  const money = (n: number) => `${currency} ${n.toLocaleString('en-PK', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
  const stake = Number(round?.stake ?? amount) || 0
  const collectable = floors ? stake * round!.multiplier : 0
  useEffect(() => {
    if (mode === 'money' && placements.length > previous.current) {
      const floor = placements.length
      setAction({ id: `drop-${floor}-${Date.now()}`, kind: 'drop', floor, x: 0, palette: placements[floor - 1]?.palette ?? palettes[(floor - 1) % 4], safe: true })
    }
    previous.current = placements.length
  }, [placements, mode])
  useEffect(() => {
    if (mode !== 'practice' || settings || practice.failed || action) return
    let frame = 0, last = 0
    const tick = (now: number) => {
      if (last) clock.current += Math.min(.04, (now - last) / 1000)
      last = now
      swing.current = Math.sin(clock.current * Math.min(2.6, 1.6 + practice.placements.length * .025)) * 1.15
      setSwingX(swing.current)
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [mode, settings, practice.failed, practice.placements.length, action])
  const complete = useCallback((id: string) => setAction(a => a?.id === id ? null : a), [])
  useEffect(() => {
    if (!action) return
    const timer = window.setTimeout(() => setAction(a => a?.id === action.id ? null : a), 1800)
    return () => window.clearTimeout(timer)
  }, [action])
  const onReady = useCallback(() => setReady(true), [])
  const contact = useCallback(() => {}, [])
  const locked = busy || !ready || !!action
  const resetPractice = () => {
    clock.current = 0; swing.current = 0; setSwingX(0); setAction(null); setReset(v => v + 1)
    setPractice(p => ({ placements: [], score: 0, best: p.best, combo: 0, failed: false }))
  }
  const dropPractice = () => {
    if (mode !== 'practice' || locked || settings || practice.failed) return
    const drop = practiceDrop(practice.placements, swing.current, practice.combo)
    setAction({ id: `practice-${Date.now()}`, kind: 'drop', floor: drop.placement.floor, x: drop.placement.x, palette: drop.placement.palette, safe: drop.safe, perfect: drop.perfect })
    setPractice(p => ({ ...p, placements: drop.safe ? [...p.placements, drop.placement] : p.placements,
      score: p.score + drop.points, best: Math.max(p.best, p.score + drop.points), combo: drop.combo, failed: !drop.safe }))
  }
  const resetRoom = () => { previous.current = 0; setAction(null); setReset(v => v + 1); onReset() }
  return <div className="tc-game tc-immersive tower-room" data-mode={mode}>
    <section className="tc-stage" aria-label="Tower Crash">
      <Suspense fallback={<div className="tc-scene-loading">Preparing the construction site…</div>}>
        <TowerScene placements={placements} hangingX={mode === 'practice' ? swingX : 0} action={action} paused={settings || (mode === 'practice' && practice.failed && !action)} crashed={mode === 'practice' ? practice.failed : result?.event === 'crashed'}
          hookEmpty={!!result} freeSway={mode === 'money'} resetKey={reset} reducedMotion={false} quality={quality} onDrop={dropPractice} onReady={onReady} onContact={contact} onComplete={complete}/>
      </Suspense>
      <div className="tc-scene-top">
        <div className="tc-hud-group">
          <button className="tc-control-toggle" aria-label="Tower controls" aria-expanded={settings} disabled={busy} onClick={() => setSettings(!settings)}><Settings2 size={19}/></button>
          <span className="tc-hud-chip" data-risk={effectiveRisk}><span className="tc-hud-icon"><Gauge size={16}/></span><span><small>Risk</small><b>{title(effectiveRisk)}</b></span></span>
        </div>
        <span className="tc-hud-chip tc-floor-chip"><span className="tc-hud-icon"><Building2 size={16}/></span><span><small>Floors</small><b>{floors}</b></span></span>
      </div>
      {mode === 'money' && <div className="tc-scene-bottom">
        <div className="tc-hud-stat"><span className="tc-hud-icon"><Wallet size={16}/></span><span><small>Collectable</small><strong>{money(collectable)}</strong></span></div>
        <i className="tc-hud-divider"/>
        <div className="tc-hud-stat"><span className="tc-hud-icon tc-hud-icon-alt"><Target size={16}/></span><span><small>Next landing</small><strong>{next.toFixed(4)}×</strong></span></div>
      </div>}
      {mode === 'practice' && !practice.failed && <button className="tc-scene-drop tc-yellow" disabled={locked || settings} onClick={dropPractice}>Drop block</button>}
      {mode === 'practice' && practice.failed && !action && <div className="tc-result-layer"><div className="tc-stage-result"><small>Tower down</small><strong>{practice.score} points</strong><button className="tc-yellow" onClick={resetPractice}>Try again</button></div></div>}
      {mode === 'money' && !result && pendingSettlement && <div className="tc-action-dock">
        <button className="tc-yellow" disabled={busy} onClick={onRetry}>{busy ? 'Processing…' : 'Retry settlement'}</button>
      </div>}
      {mode === 'money' && !result && !pendingSettlement && <div className="tc-action-dock">
        <button className="tc-blue" disabled={locked || !round || !floors} onClick={onCollect}><span>Collect</span><strong><Wallet size={13}/> {money(collectable)}</strong></button>
        <button className="tc-yellow" disabled={locked || (!round && (!(Number(amount) > 0) || !Number.isFinite(Number(amount))))} onClick={round ? onBuild : onStart}>
          <span>{busy ? 'Processing…' : round ? 'Build next' : 'Start round'}</span><strong>{round ? `${next.toFixed(4)}× next` : <><Coins size={13}/> {money(stake)}</>}</strong>
        </button>
      </div>}
      {error && <div className="tower-room-error" role="alert">{error}</div>}
      {mode === 'money' && result && <div className="tc-result-layer"><div className="tc-stage-result" role="status"><small>{result.event === 'crashed' ? 'Tower down' : 'Round complete'}</small><strong>{money(Number(result.payout ?? result.terminalPayout ?? 0))}</strong><button className="tc-yellow" onClick={resetRoom}>New round</button></div></div>}
      {settings && <TowerCrashControls amount={amount} setAmount={setAmount} currency={currency} risk={risk} setRisk={setRisk}
        locked={!!round} busy={busy} next={next} mode={mode} setMode={v => { if (v !== mode) { setMode(v); setAction(null); setReset(n => n + 1) } }}
        quality={quality} setQuality={setQuality} onClose={() => setSettings(false)} score={practice.score} best={practice.best} combo={practice.combo} resetPractice={resetPractice}/>}
    </section>
  </div>
}
