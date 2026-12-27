import { useEffect, useMemo, useRef, useState } from 'react'
import { Users } from 'lucide-react'
import { ApiError } from '../lib/api/client'
import { playerPost, type CatalogueGame } from '../lib/api/player'
import { BetCard, createBetCardState } from '../legacy/game-scenes/skyrise/bet-card'
import { FlightCurve, MultiplierReadout, StarGridScene } from '../legacy/game-scenes/skyrise/scene'
import { LiveBetsPanel, randomBets } from '../legacy/game-scenes/skyrise/live-bets-panel'
import { aviatorRoundFromKey, aviatorRoundKey, phaseAt, roundAt } from '../legacy/game-scenes/skyrise/sequence'
import type { BetCardState, BetId, PlayerBet, RoundPhase } from '../legacy/game-scenes/skyrise/types'
import { SkyBetControls, SkyCompactBets, SkyHistory } from './SkyCompact'
import { CashoutFlash } from './CashoutFlash'

type Bet = { slot: BetId; amount: number; autoCashoutAt: number | null }
type Packet = {
  roundId: string; sequenceKey: string; bets: Bet[]
  betOutcomes: Array<{ slot: BetId; cashedOutAt: number | null }>
  delta: number
}
type Props = {
  game: CatalogueGame; token: string; balance?: string; onBalance: () => Promise<void>
  sound: (won?: boolean) => void; onOffset: (delta: number) => void
}
const ids: BetId[] = ['A', 'B']

export function SkyRoom({ game, token, balance, onBalance, sound, onOffset }: Props) {
  const [a, setA] = useState(() => createBetCardState(100, false, 2))
  const [b, setB] = useState(() => createBetCardState(500, false, 3))
  const [showB, setShowB] = useState(true)
  const [phase, setPhase] = useState<RoundPhase>('betting')
  const [multiplier, setMultiplier] = useState(1)
  const [crashAt, setCrashAt] = useState(1)
  const [countdown, setCountdown] = useState(5)
  const [number, setNumber] = useState(0)
  const [history, setHistory] = useState<number[]>([])
  const [error, setError] = useState('')
  const [cashoutFlash, setCashoutFlash] = useState<{ id: number; amount: number } | null>(null)
  const flashTimer = useRef<number | undefined>(undefined)
  function triggerCashoutFlash(amount: number) {
    window.clearTimeout(flashTimer.current)
    setCashoutFlash({ id: performance.now(), amount })
    flashTimer.current = window.setTimeout(() => setCashoutFlash(null), 1300)
  }
  useEffect(() => () => window.clearTimeout(flashTimer.current), [])
  const [sidebar, setSidebar] = useState<'open' | 'collapsed' | 'closed'>('open')
  const [mobileOpen, setMobileOpen] = useState(false)
  const [size, setSize] = useState({ width: 800, height: 400 })
  const stage = useRef<HTMLDivElement>(null)
  const cards = useRef({ A: a, B: b })
  const packet = useRef<Packet | null>(null)
  const pending = useRef(new Map<string, Packet>())
  const sending = useRef(new Set<string>())
  const lastRound = useRef('')
  const lastPhase = useRef<RoundPhase>('betting')
  const callbacks = useRef({ onBalance, onOffset, sound, balance })
  const storage = 'pulse-skyrise-packets:' + token
  const variant = game.slug === 'nexflight' ? 'nexflight' : 'aviator'
  useEffect(() => { cards.current = { A: a, B: b } }, [a, b])
  useEffect(() => { callbacks.current = { onBalance, onOffset, sound, balance } }, [onBalance, onOffset, sound, balance])
  function update(id: BetId, fn: (s: BetCardState) => BetCardState) {
    const next = fn(cards.current[id])
    cards.current = { ...cards.current, [id]: next }
    ;(id === 'A' ? setA : setB)(next)
  }
  function persist() { sessionStorage.setItem(storage, JSON.stringify([...pending.current.values()])) }
  async function settle(p: Packet) {
    if (sending.current.has(p.roundId)) return
    sending.current.add(p.roundId)
    try {
      await playerPost('/games/skyrise/settle', token, {
        roundId: p.roundId, sequenceKey: p.sequenceKey, bets: p.bets, betOutcomes: p.betOutcomes,
      })
      await callbacks.current.onBalance().catch(() => {})
      callbacks.current.onOffset(-p.delta)
      pending.current.delete(p.roundId); persist()
    } catch (e) {
      if (e instanceof ApiError && e.status < 500 && e.code !== 'ROUND_FLYING') {
        callbacks.current.onOffset(-p.delta)
        pending.current.delete(p.roundId); persist()
        setError(e.message)
      } else setError('Settlement is pending. Retrying…')
    } finally { sending.current.delete(p.roundId) }
  }
  const settleRef = useRef(settle)
  useEffect(() => { settleRef.current = settle })
  function queue(id: BetId) {
    const s = cards.current[id]
    if (!Number.isFinite(s.amount) || s.amount < 10 || s.amount > 20000) { setError('Enter a valid bet amount.'); return }
    if (s.autoCashout && (s.autoCashoutTarget < 1.05 || s.autoCashoutTarget > 100)) { setError('Choose an auto cashout from 1.05× to 100×.'); return }
    const available = Number((callbacks.current.balance ?? '0').replaceAll(',', ''))
    if (s.amount > available) { setError('Insufficient balance. Add funds to place a bet.'); return }
    setError(''); callbacks.current.sound(); callbacks.current.onOffset(-s.amount)
    update(id, x => ({ ...x, status: 'queued', cashedAt: null }))
  }
  function cancel(id: BetId) {
    const s = cards.current[id]
    if (s.status !== 'queued' || packet.current?.bets.some(bet => bet.slot === id)) return
    callbacks.current.onOffset(s.amount); callbacks.current.sound()
    update(id, x => ({ ...x, status: 'idle' }))
  }
  function cashout(id: BetId) {
    const p = packet.current
    if (!p || cards.current[id].status !== 'inflight') return
    const r = aviatorRoundFromKey(p.sequenceKey)
    const now = Date.now()
    if (now < r.flightAt || now >= r.crashesAt) return
    const at = Math.floor(Math.exp(.15 * (now - r.flightAt) / 1000) * 100) / 100
    if (at >= r.crashAt) return
    const bet = p.bets.find(x => x.slot === id)
    const outcome = p.betOutcomes.find(x => x.slot === id)
    if (!bet || !outcome || outcome.cashedOutAt != null) return
    outcome.cashedOutAt = at
    const win = Math.round(bet.amount * 100 * at) / 100
    p.delta += win; callbacks.current.onOffset(win); persist(); callbacks.current.sound(true)
    triggerCashoutFlash(win)
    update(id, s => ({ ...s, status: 'cashed', cashedAt: at, winStreak: s.winStreak + 1, lossStreak: 0 }))
  }
  const cashoutRef = useRef(cashout)
  useEffect(() => { cashoutRef.current = cashout })

  useEffect(() => {
    let alive = true
    try {
      const saved = JSON.parse(sessionStorage.getItem(storage) ?? '[]') as Packet[]
      for (const p of saved) {
        pending.current.set(p.roundId, p)
        callbacks.current.onOffset(p.delta)
        const r = aviatorRoundFromKey(p.sequenceKey)
        if (Date.now() < r.crashesAt) {
          packet.current = p
          for (const bet of p.bets) update(bet.slot, s => ({ ...s, amount: bet.amount,
            autoCashout: bet.autoCashoutAt != null, autoCashoutTarget: bet.autoCashoutAt ?? 2,
            status: p.betOutcomes.find(o => o.slot === bet.slot)?.cashedOutAt != null ? 'cashed' : 'inflight',
            cashedAt: p.betOutcomes.find(o => o.slot === bet.slot)?.cashedOutAt ?? null }))
        } else void settleRef.current(p)
      }
    } catch { setError('Unable to restore the previous round.') }
    const observer = new ResizeObserver(() => {
      const el = stage.current
      if (el && el.clientWidth && el.clientHeight) setSize({ width: el.clientWidth, height: el.clientHeight })
    })
    if (stage.current) observer.observe(stage.current)
    let frame = 0
    let lastPaint = 0
    const tick = (t: number) => {
      if (!alive) return
      if (t - lastPaint >= 32) {
        lastPaint = t
        const now = Date.now()
        const r = roundAt(now)
        const key = aviatorRoundKey(r)
        const p = phaseAt(now, r)
        if (packet.current) {
          const current = packet.current
          const pr = aviatorRoundFromKey(current.sequenceKey)
          for (const bet of current.bets) {
            if (cards.current[bet.slot].status === 'queued' && now >= pr.flightAt)
              update(bet.slot, s => ({ ...s, status: 'inflight' }))
            if (now >= pr.flightAt && bet.autoCashoutAt != null && bet.autoCashoutAt < pr.crashAt &&
              now >= pr.flightAt + Math.log(bet.autoCashoutAt) / .15 * 1000) {
              const outcome = current.betOutcomes.find(o => o.slot === bet.slot)
              if (outcome && outcome.cashedOutAt == null) {
                outcome.cashedOutAt = bet.autoCashoutAt
                const win = Math.round(bet.amount * 100 * bet.autoCashoutAt) / 100
                current.delta += win; callbacks.current.onOffset(win); callbacks.current.sound(true)
                triggerCashoutFlash(win)
                update(bet.slot, s => ({ ...s, status: 'cashed', cashedAt: bet.autoCashoutAt,
                  winStreak: s.winStreak + 1, lossStreak: 0 })); persist()
              }
            }
          }
          if (now >= pr.crashesAt) {
            for (const bet of current.bets) if (cards.current[bet.slot].status === 'inflight' || cards.current[bet.slot].status === 'queued')
              update(bet.slot, s => ({ ...s, status: 'lost', lossStreak: s.lossStreak + 1, winStreak: 0 }))
            packet.current = null
            void settleRef.current(current)
          }
        }
        if (lastRound.current !== key) {
          if (lastRound.current) for (const id of ids) update(id, s => {
            if (s.status !== 'cashed' && s.status !== 'lost') return s
            const auto = s.autoBet && !(s.status === 'cashed' ? s.stopOnWinStreak && s.winStreak >= s.winStreakLimit
              : s.stopOnLossStreak && s.lossStreak >= s.lossStreakLimit)
            if (auto) {
              const available = Number((callbacks.current.balance ?? '0').replaceAll(',', ''))
              if (available >= s.amount) { callbacks.current.onOffset(-s.amount); return { ...s, status: 'queued', cashedAt: null } }
            }
            return { ...s, status: 'idle', cashedAt: null, autoBet: false }
          })
          lastRound.current = key; setNumber(r.roundNumber)
        }
        if (p === 'betting' && now >= r.flightAt - 1000 && !packet.current) {
          const bets = ids.filter(id => cards.current[id].status === 'queued').map(slot => ({
            slot, amount: cards.current[slot].amount,
            autoCashoutAt: cards.current[slot].autoCashout ? cards.current[slot].autoCashoutTarget : null,
          }))
          if (bets.length) {
            const next: Packet = { roundId: crypto.randomUUID(), sequenceKey: key, bets,
              betOutcomes: bets.map(bet => ({ slot: bet.slot, cashedOutAt: null })),
              delta: -bets.reduce((n, bet) => n + bet.amount, 0) }
            packet.current = next; pending.current.set(next.roundId, next); persist()
          }
        }
        if (p !== lastPhase.current && p === 'crash') {
          callbacks.current.sound(false); setHistory(h => [r.crashAt, ...h].slice(0, 20))
        }
        lastPhase.current = p
        setPhase(p); setCrashAt(r.crashAt)
        setCountdown(Math.max(0, (r.flightAt - now) / 1000))
        setMultiplier(p === 'flight' ? Math.floor(Math.exp(.15 * (now - r.flightAt) / 1000) * 100) / 100
          : p === 'crash' || p === 'post' ? r.crashAt : 1)
      }
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    const retry = window.setInterval(() => {
      for (const p of pending.current.values()) {
        if (packet.current?.roundId !== p.roundId && Date.now() >= aviatorRoundFromKey(p.sequenceKey).crashesAt)
          void settleRef.current(p)
      }
    }, 5000)
    return () => { alive = false; cancelAnimationFrame(frame); clearInterval(retry); observer.disconnect() }
  // The clock and pending packets belong to this room session.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token])

  const roster = useMemo(() => randomBets(number), [number])
  const visible = phase === 'betting' ? Math.min(roster.length, Math.ceil(roster.length * (.3 + .7 * Math.min(1, (5 - countdown) / 4)))) : roster.length
  const bets = roster.slice(0, Math.max(0, visible)).map(bet => ({ ...bet,
    cashedAt: phase !== 'betting' && bet.cashedAtTarget != null && multiplier >= bet.cashedAtTarget &&
      (phase === 'flight' || bet.cashedAtTarget < crashAt) ? bet.cashedAtTarget : null }))
  const playerBets: PlayerBet[] = ids.filter(id => (id === 'A' ? a : b).status !== 'idle').map(id => {
    const s = id === 'A' ? a : b
    return { id, name: 'You · ' + id, amount: s.amount, status: s.status, cashedAt: s.cashedAt }
  })
  if (game.slug === 'skyrise') return <div className="sky-compact-layout">
    <SkyHistory history={history} />
    <section className="sky-compact-chart" ref={stage} data-phase={phase} aria-label="Flight chart">
      <svg className="sky-chart-axes" viewBox={`0 0 ${size.width} ${size.height}`} preserveAspectRatio="none" aria-hidden="true">
        <path d={`M 19 34 V ${size.height - 16} H ${size.width - 12} M 24 ${size.height - 26} H ${size.width - 18}`} fill="none" stroke="#68829d" strokeOpacity=".3" />
        {Array.from({ length: Math.max(0, Math.floor((size.width - 45) / 20)) }, (_, i) =>
          <circle key={i} cx={34 + i * 20} cy={size.height - 16} r="1" fill="#7896b6" />)}
        {Array.from({ length: Math.max(0, Math.floor((size.height - 60) / 20)) }, (_, i) =>
          <circle key={i} cx="19" cy={46 + i * 20} r="1" fill="#7896b6" />)}
      </svg>
      <FlightCurve phase={phase} multiplier={multiplier} crashAt={crashAt} width={size.width} height={size.height}
        cashoutTargets={playerBets.filter(x => (x.status === 'queued' || x.status === 'inflight') && (x.id === 'A' ? a : b).autoCashout)
          .map(x => ({ id: x.id, multiplier: (x.id === 'A' ? a : b).autoCashoutTarget }))} />
      <div className="sky-chart-heading"><span><i />{phase === 'flight' ? 'In flight' : phase === 'betting' ? 'Boarding' : 'Flew away'}</span><span>Round {number ? number.toLocaleString('en-US') : '—'}</span></div>
      {cashoutFlash && <CashoutFlash key={cashoutFlash.id} amount={cashoutFlash.amount} />}
      {phase === 'betting' || phase === 'loading' ? <div className="sky-chart-wait"><img src="/games/nex11/aviator-wordmark.svg" alt="" /><span>Waiting for next round</span><i><b style={{ width: Math.max(0, Math.min(100, countdown / 5 * 100)) + '%' }} /></i></div>
        : <div className="sky-chart-value">{multiplier.toFixed(2)}×</div>}
      {error && <button className="sky-error" role="alert" onClick={() => setError('')}>{error}</button>}
    </section>
    <SkyBetControls id="A" state={a} setState={setA} phase={phase} multiplier={multiplier}
      onPlace={() => queue('A')} onCancel={() => cancel('A')} onCashout={() => cashout('A')}
      onToggle={!showB ? () => setShowB(true) : undefined} />
    {showB && <SkyBetControls id="B" state={b} setState={setB} phase={phase} multiplier={multiplier}
      onPlace={() => queue('B')} onCancel={() => cancel('B')} onCashout={() => cashout('B')}
      onToggle={b.status === 'idle' ? () => setShowB(false) : undefined} />}
    <SkyCompactBets bets={bets} playerBets={playerBets} />
  </div>
  const panel = <LiveBetsPanel bets={bets} playerBets={playerBets}
    totalBet={bets.reduce((n, x) => n + x.amount, 0) + playerBets.reduce((n, x) => n + x.amount, 0)}
    totalPlayers={bets.length + playerBets.length} collapsed={sidebar === 'collapsed' && !mobileOpen}
    onToggleCollapse={() => setSidebar(sidebar === 'collapsed' ? 'open' : 'collapsed')}
    onClose={() => { setSidebar('closed'); setMobileOpen(false) }} />
  return <div className="sky-room-body">
    {sidebar !== 'closed' && <aside className={'sky-sidebar ' + (sidebar === 'collapsed' ? 'collapsed' : '')}>{panel}</aside>}
    {mobileOpen && <div className="sky-mobile-panel">{panel}</div>}
    <section className="sky-main">
      <div className="sky-stage" ref={stage}>
        <StarGridScene phase={phase} multiplier={multiplier} variant={variant} />
        <FlightCurve phase={phase} multiplier={multiplier} crashAt={crashAt} width={size.width} height={size.height} variant={variant}
          cashoutTargets={playerBets.filter(x => (x.status === 'queued' || x.status === 'inflight') && (x.id === 'A' ? a : b).autoCashout)
            .map(x => ({ id: x.id, multiplier: (x.id === 'A' ? a : b).autoCashoutTarget }))} />
        <MultiplierReadout phase={phase} multiplier={multiplier} crashAt={crashAt} countdown={countdown} variant={variant} />
        {cashoutFlash && <CashoutFlash key={cashoutFlash.id} amount={cashoutFlash.amount} />}
        <span className="sky-stage-badge">✦ ROUND #{number || '—'}</span>
        <div className="sky-history">{history.map((n, i) => <span key={i}>{n.toFixed(2)}×</span>)}</div>
        {sidebar === 'closed' && <button className="sky-show-bets sky-desktop-show" onClick={() => setSidebar('open')}><Users size={14} /> Bets</button>}
        <button className="sky-show-bets sky-mobile-show" onClick={() => { setSidebar('open'); setMobileOpen(true) }}><Users size={14} /> Bets</button>
        {error && <button className="sky-error" role="alert" onClick={() => setError('')}>{error}</button>}
      </div>
      <div className="sky-bet-cards">
        <BetCard id="A" state={a} setState={setA} phase={phase} multiplier={multiplier} onPlace={() => queue('A')}
          onCancel={() => cancel('A')} onCashout={() => cashoutRef.current('A')} onExpand={!showB ? () => setShowB(true) : undefined} skin={variant} />
        {showB && <BetCard id="B" state={b} setState={setB} phase={phase} multiplier={multiplier} onPlace={() => queue('B')}
          onCancel={() => cancel('B')} onCashout={() => cashoutRef.current('B')}
          onCollapse={b.status === 'idle' ? () => setShowB(false) : undefined} skin={variant} />}
      </div>
    </section>
  </div>
}
