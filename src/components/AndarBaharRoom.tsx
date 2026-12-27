import { lazy, Suspense, useEffect, useRef, useState, type FormEvent } from 'react'
import { soundLevels } from '../lib/game-audio'
import { fireGameResultFx } from './game-result-fx'
import './andar-bahar-room.css'

const Scene = lazy(() => import('../legacy/game-scenes/andar-bahar/ab-scene').then(m => ({ default: m.ABScene })))
type Side = 'andar' | 'bahar'
type Card = { rank: number; suit: number }
type Outcome = { joker?: Card; andar?: Card[]; bahar?: Card[]; matchSide?: Side }
const ranks = ['A','2','3','4','5','6','7','8','9','10','J','Q','K']
const suits = ['♠','♥','♦','♣']
const colors = ['#141a28','#e02b4a','#1796e8','#141a28']
const format = (n: number) => n.toLocaleString('en-PK', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

function PlayingCard({ card, mini = false, highlight = false }: { card: Card; mini?: boolean; highlight?: boolean }) {
  return <div className={`ab-playing-card ${mini ? 'ab-mini' : ''} ${highlight ? 'ab-highlight' : ''}`} style={{ color: colors[card.suit] ?? colors[0] }}>
    {!mini && <span className="ab-corner">{ranks[card.rank]}<br/>{suits[card.suit]}</span>}
    <strong>{ranks[card.rank]}</strong><span>{suits[card.suit]}</span>
  </div>
}

export function AndarBaharRoom({ amount, setAmount, side, setSide, currency, busy, result, error, onSubmit, onReset }: {
  amount: string; setAmount: (v: string) => void; side: string; setSide: (v: string) => void; currency: string
  busy: boolean; result: Record<string, unknown> | null; error: string; onSubmit: (e: FormEvent) => void; onReset: () => void
}) {
  const [phase, setPhase] = useState<'idle' | 'dealing' | 'won' | 'lost'>('idle')
  const [joker, setJoker] = useState<Card | null>(null)
  const [lanes, setLanes] = useState<Record<Side, Card[]>>({ andar: [], bahar: [] })
  const [match, setMatch] = useState<Side | null>(null)
  const [recent, setRecent] = useState<{ side: Side; won: boolean }[]>([])
  const [fx, setFx] = useState<{ kind: 'deal' | 'win' | 'lose'; seq: number } | null>(null)
  const seq = useRef(0)
  const sound = useRef<HTMLAudioElement | null>(null)
  const playSound = (path: string) => {
    if (localStorage.getItem('nex11-muted') === 'true') return
    sound.current?.pause()
    sound.current = new Audio(path); sound.current.volume = soundLevels().effects
    void sound.current.play().catch(() => {})
  }
  useEffect(() => () => sound.current?.pause(), [])
  useEffect(() => {
    if (!result) return
    const data = (result.outcome ?? result) as Outcome
    if (!data.joker || !Array.isArray(data.andar) || !Array.isArray(data.bahar) || !data.matchSide) return
    const matched = data.matchSide, won = result.won === true
    setPhase('dealing'); setJoker(data.joker); setMatch(null); setLanes({ andar: [], bahar: [] })
    const order: { side: Side; card: Card }[] = []
    for (let i = 0; i < Math.max(data.andar.length, data.bahar.length); i++) {
      if (data.andar[i]) order.push({ side: 'andar', card: data.andar[i] })
      if (data.bahar[i]) order.push({ side: 'bahar', card: data.bahar[i] })
    }
    let index = 0, timer: ReturnType<typeof setTimeout>
    const step = () => {
      const item = order[index++]
      if (item) {
        setLanes(prev => ({ ...prev, [item.side]: [...prev[item.side], item.card] }))
        setFx({ kind: 'deal', seq: ++seq.current }); playSound('/sounds/teen-patti/card-deal.wav')
      }
      if (index < order.length) timer = setTimeout(step, 260)
      else timer = setTimeout(() => {
        setMatch(matched); setPhase(won ? 'won' : 'lost'); setFx({ kind: won ? 'win' : 'lose', seq: ++seq.current })
        setRecent(r => [{ side: matched, won }, ...r].slice(0, 12))
        fireGameResultFx('andar-bahar', won)
        playSound(won ? '/sounds/win.mp3' : '/sounds/loss.mp3')
      }, 420)
    }
    timer = setTimeout(step, 520)
    return () => clearTimeout(timer)
  }, [result])
  const reset = () => { setPhase('idle'); setJoker(null); setLanes({ andar: [], bahar: [] }); setMatch(null); setFx(null); onReset() }
  const dealing = busy || phase === 'dealing', settled = phase === 'won' || phase === 'lost'
  const profit = (Number(amount) || 0) * .96
  const matchedCard = match ? lanes[match].at(-1) : null
  const scale = (n: number) => setAmount(String(Math.min(20000, Math.max(10, Math.round(n * 100) / 100))))
  return <div className="ab-room">
    <section className="ab-stage">
      <Suspense fallback={null}><Scene phase={dealing ? 'dealing' : phase} fx={fx}/></Suspense>
      <div className="ab-vignette"/>
      <div className="ab-recent"><span>Recent</span>{recent.length ? recent.map((r, i) => <b key={i} className={r.won ? 'ab-win' : 'ab-loss'}>{r.side === 'andar' ? 'A' : 'B'}</b>) : <small>No rounds yet</small>}</div>
      <div className="ab-joker"><span>Joker</span><div className="ab-joker-card">{joker ? <PlayingCard card={joker} mini highlight/> : <div className="ab-card-placeholder">?</div>}</div>
        <b className={phase === 'won' ? 'ab-win-text' : phase === 'lost' ? 'ab-loss-text' : ''}>
          {phase === 'won' ? `You won · +${currency} ${format(profit)}` : phase === 'lost' ? `${match} matched · −${currency} ${format(Number(amount))}` : dealing ? 'Dealing…' : `Bet on ${side}`}
        </b>
      </div>
      <div className="ab-lanes">{(['andar','bahar'] as const).map(s => <div key={s} className={`ab-lane ${match === s ? 'ab-lane-winner' : side === s ? 'ab-lane-picked' : ''}`}>
        <div className="ab-lane-label"><strong>{s}</strong>{side === s && <small>Your pick</small>}</div>
        <div className="ab-lane-cards">{lanes[s].length ? lanes[s].map((c, i) => <PlayingCard key={i} card={c} mini highlight={match === s && i === lanes[s].length - 1}/>) : <span>—</span>}</div>
      </div>)}</div>
      {settled && <div className={`ab-stamp ${phase === 'won' ? 'ab-win' : 'ab-loss'}`}><small>{match} matched{matchedCard ? ` · ${ranks[matchedCard.rank]}${suits[matchedCard.suit]}` : ''}</small><strong>{phase === 'won' ? '+' : '−'}{currency} {format(phase === 'won' ? profit : Number(amount))}</strong></div>}
    </section>
    <form className="ab-controls" onSubmit={onSubmit}>
      <div className="ab-panel"><div className="ab-label">Your side</div><div className="ab-side-switch">
        {(['andar','bahar'] as const).map(s => <button type="button" key={s} disabled={dealing} aria-pressed={side === s} onClick={() => setSide(s)}>{s}</button>)}
      </div></div>
      <div className="ab-panel"><div className="ab-label">Bet amount</div><div className="ab-presets">{[100,500,1000,5000].map(n => <button type="button" key={n} disabled={dealing} aria-pressed={Number(amount) === n} onClick={() => setAmount(String(n))}>{n >= 1000 ? `${n / 1000}k` : n}</button>)}</div>
        <div className="ab-amount-row"><label><span>{currency}</span><input type="number" min="10" max="20000" step="0.01" required disabled={dealing} value={amount} onChange={e => setAmount(e.target.value)}/></label>
          <button type="button" disabled={dealing} onClick={() => scale(Number(amount) / 2)}>½</button><button type="button" disabled={dealing} onClick={() => scale(Number(amount) * 2)}>2×</button></div>
      </div>
      <div className="ab-stats">{[['Win chance','~50%'],['Multiplier','1.96×'],['Profit',`+${profit >= 1000 ? `${(profit / 1000).toFixed(1)}k` : profit.toFixed(0)}`]].map(([label, value]) => <div key={label}><small>{label}</small><strong>{value}</strong></div>)}</div>
      {error && <p className="ab-error" role="alert">{error}</p>}
      {settled ? <button type="button" className="ab-deal-button ab-new" onClick={reset}>New round</button> : <button className="ab-deal-button" disabled={dealing}>{dealing ? 'Dealing…' : 'Deal'}</button>}
    </form>
  </div>
}
