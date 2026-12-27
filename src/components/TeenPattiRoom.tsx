import { useEffect, useRef, useState } from 'react'
import { ChevronRight, ChartNoAxesCombined, Users } from 'lucide-react'
import { soundLevels } from '../lib/game-audio'
import { fireGameResultFx } from './game-result-fx'
import { zones, empty, type TpZone, type TpBets } from './teen-patti-ui-data'
import { makeRoster, makeBotEvents } from './teen-patti-bots'
import { spectatorDeal } from './teen-patti-spectator'
import './teen-patti-room.css'

export type { TpBets } from './teen-patti-ui-data'
type Card = { rank: number; suit: number }
type Sprite = { id: string; value: number; x: number; y: number }
type Receipt = Record<string, unknown> & { handA?: Card[]; handB?: Card[]; winner?: string; catA?: number; catB?: number; payout?: number; profit?: number; won?: boolean }
const chips = [10, 50, 100, 500, 1000, 5000, 10000]
const labels = ['Player A','Pair+ A','Pair+ B','Player B']
const ranks = ['A','2','3','4','5','6','7','8','9','10','J','Q','K']
const suits = ['♠','♥','♦','♣']
const cats = ['High Card','Pair','Colour','Sequence','Pure Sequence','Trail']
const fmt = (v: number) => v.toLocaleString('en-PK', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const chipImg = (v: number) => `/games/dragon-tiger/chip-set/chip-set-${v}.webp`
const total = (b: TpBets) => zones.reduce((sum, z) => sum + b[z], 0)
function CardFace({ card }: { card: Card }) {
  return <div className="tp-card-face" style={{ color: card.suit === 1 ? '#e02b4a' : card.suit === 2 ? '#1796e8' : '#141a28' }}><b>{ranks[card.rank]}</b><span>{suits[card.suit]}</span></div>
}
function Hand({ cards, side, revealed }: { cards?: Card[]; side: 'a' | 'b'; revealed: number }) {
  return <div className={`tp-hand tp-hand-${side}`}>{[0,1,2].map(i => <div key={i} className={`tp-card ${i < revealed && cards?.[i] ? 'tp-flipped tp-card-revealed' : ''}`} style={{ '--card-i': i } as React.CSSProperties}>
    {i < revealed && cards?.[i] ? <CardFace card={cards[i]}/> : <img src="/games/teen-patti/card-back.webp" alt=""/>}
  </div>)}</div>
}

export function TeenPattiRoom({ balance, currency, onBet, error }: {
  balance?: string; currency: string; onBet: (bets: TpBets) => Promise<Record<string, unknown> | null>; error: string
}) {
  const [bets, setBets] = useState<TpBets>(empty)
  const betsRef = useRef(bets); betsRef.current = bets
  const [last, setLast] = useState<TpBets | null>(null)
  const [chip, setChip] = useState(100)
  const [expanded, setExpanded] = useState(false)
  const [seconds, setSeconds] = useState(20)
  const [phase, setPhase] = useState<'betting' | 'reveal'>('betting')
  const [receipt, setReceipt] = useState<Receipt | null>(null)
  const [flip, setFlip] = useState(0)
  const [history, setHistory] = useState<string[]>([])
  const [modal, setModal] = useState<'players' | 'trends' | null>(null)
  const [notice, setNotice] = useState('')
  const [seed] = useState(() => Math.floor(Date.now() / 30000))
  const [botTotals, setBotTotals] = useState<TpBets>(empty)
  const [sprites, setSprites] = useState<Record<TpZone, Sprite[]>>({ 'player-a': [], 'pp-a': [], 'pp-b': [], 'player-b': [] })
  const spriteSeq = useRef(0)
  const makeSprite = (value: number): Sprite => {
    const id = ++spriteSeq.current
    return { id: String(id), value, x: 8 + (id * 29 % 76), y: 24 + (id * 17 % 55) }
  }
  const addSprites = (items: { zone: TpZone; value: number }[]) => {
    const placed = items.map(({ zone, value }) => ({ zone, sprite: makeSprite(value) }))
    setSprites(old => {
      const next = { ...old }
      for (const { zone, sprite } of placed) next[zone] = [...next[zone], sprite].slice(-40)
      return next
    })
  }
  const botTotalsRef = useRef<TpBets>(botTotals)
  const bots = useRef(makeRoster(seed))
  const events = useRef(makeBotEvents(seed, bots.current.length))
  const eventIndex = useRef(0)
  const pending = useRef(false)
  const submitRef = useRef(onBet); submitRef.current = onBet
  const sound = useRef<HTMLAudioElement | null>(null)
  const resultSound = useRef<HTMLAudioElement | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const alive = useRef(true)
  const playSound = (path: string, outcome = false) => {
    if (localStorage.getItem('nex11-muted') === 'true') return
    const target = outcome ? resultSound : sound
    target.current?.pause(); target.current = new Audio(path.startsWith('/') ? path : `/sounds/teen-patti/${path}`)
    target.current.volume = soundLevels().effects; void target.current.play().catch(() => {})
  }
  useEffect(() => { alive.current = true; return () => { alive.current = false; if (timer.current) clearTimeout(timer.current); sound.current?.pause(); resultSound.current?.pause() } }, [])
  const revealReceipt = (r: Receipt, placed: TpBets | null) => {
    if (timer.current) clearTimeout(timer.current)
    setReceipt(r); setFlip(0)
    let cardsShown = 0
    const revealNextCard = () => {
      if (!alive.current) return
      cardsShown += 1
      setFlip(cardsShown)
      playSound('card-deal.wav')
      if (cardsShown < 6) {
        timer.current = setTimeout(revealNextCard, 380)
        return
      }
      timer.current = setTimeout(() => {
        if (!alive.current) return
        const category = Number(r.winner === 'player-a' ? r.catA : r.catB)
        playSound(category >= 4 ? 'reveal-high.wav' : category >= 2 ? 'reveal-mid.wav' : 'reveal-low.wav')
        if (r.winner) setHistory(h => [...h, r.winner!].slice(-30))
        if (!placed || total(placed) === 0) return
        const profit = typeof r.profit === 'number' ? r.profit : Number(r.payout ?? 0) - total(placed)
        const won = typeof r.won === 'boolean' ? r.won : profit > 0
        if (won) {
          fireGameResultFx('teen-patti', true)
          playSound('/sounds/win.mp3', true)
        } else if (profit < 0 || r.won === false) {
          fireGameResultFx('teen-patti', false)
          playSound('/sounds/loss.mp3', true)
        }
      }, 360)
    }
    timer.current = setTimeout(revealNextCard, 260)
  }
  const closeRound = useRef<() => void>(() => {})
  closeRound.current = () => {
    const placed = { ...betsRef.current }
    setPhase('reveal'); setSeconds(10); setFlip(0)
    if (total(placed) === 0) {
      const demo = spectatorDeal()
      revealReceipt(demo, null)
    } else {
      setLast(placed)
      pending.current = true
      void submitRef.current(placed).then(data => {
        if (!alive.current || !data) return
        const outcome = data.outcome && typeof data.outcome === 'object' ? data.outcome as Record<string, unknown> : {}
        const r = { ...data, ...outcome } as Receipt
        revealReceipt(r, placed)
      }).catch(() => {}).finally(() => { pending.current = false })
    }
  }
  useEffect(() => {
    let deadline = Date.now() + 20000, current: 'betting' | 'reveal' = 'betting'
    const tick = () => {
      const left = Math.max(0, Math.ceil((deadline - Date.now()) / 1000))
      setSeconds(left)
      if (current === 'betting') {
        const elapsed = 20 - left
        const newChips: { zone: TpZone; value: number }[] = []
        let changed = false
        const next = { ...botTotalsRef.current }
        while (eventIndex.current < events.current.length && events.current[eventIndex.current].at <= elapsed) {
          const ev = events.current[eventIndex.current++]; next[ev.zone] += ev.amount; changed = true
          newChips.push({ zone: ev.zone, value: ev.amount })
        }
        if (changed) { botTotalsRef.current = next; setBotTotals(next); addSprites(newChips) }
      }
      if (left) return
      if (current === 'betting') { current = 'reveal'; deadline = Date.now() + 10000; closeRound.current() }
      else if (!pending.current) {
        current = 'betting'; deadline = Date.now() + 20000; setPhase('betting'); setBets(empty()); setReceipt(null); setFlip(0)
        const nextSeed = Math.floor(Date.now() / 30000)
        events.current = makeBotEvents(nextSeed, bots.current.length); eventIndex.current = 0
        botTotalsRef.current = empty(); setBotTotals(botTotalsRef.current)
        setSprites({ 'player-a': [], 'pp-a': [], 'pp-b': [], 'player-b': [] })
      }
    }
    const interval = setInterval(tick, 200)
    return () => clearInterval(interval)
  }, [])
  useEffect(() => { if (!notice) return; const id = setTimeout(() => setNotice(''), 2600); return () => clearTimeout(id) }, [notice])
  const add = (zone: TpZone) => {
    if (phase !== 'betting' || seconds <= 2) { setNotice('Bets are closed'); return }
    if (total(betsRef.current) + chip > 20000) { setNotice('Maximum PKR 20,000 per round'); return }
    if (balance !== undefined && total(betsRef.current) + chip > Number(balance.replace(/,/g, ''))) { setNotice('Insufficient balance'); return }
    setBets(b => ({ ...b, [zone]: b[zone] + chip })); addSprites([{ zone, value: chip }]); playSound('card-deal.wav')
  }
  const repeat = () => {
    if (phase !== 'betting' || seconds <= 2) { setNotice('Bets are closed'); return }
    if (!last) { setNotice('Select a chip and tap a betting zone'); return }
    const sum = total(betsRef.current) + total(last)
    if (sum > 20000 || (balance !== undefined && sum > Number(balance.replace(/,/g, '')))) { setNotice('Bet exceeds available limit'); return }
    setBets(b => Object.fromEntries(zones.map(z => [z, b[z] + last[z]])) as TpBets)
    addSprites(zones.filter(z => last[z] > 0).map(zone => ({ zone, value: last[zone] }))); playSound('card-deal.wav')
  }
  const winner = receipt?.winner
  const playerBalance = Number((balance ?? '0').replace(/,/g, '')) - (phase === 'betting' ? total(bets) : 0)
  const zoneTotals = Object.fromEntries(zones.map(z => [z, bets[z] + botTotals[z]])) as TpBets
  const leftTotal = zoneTotals['player-a'], rightTotal = zoneTotals['player-b']
  const share = leftTotal + rightTotal ? leftTotal / (leftTotal + rightTotal) : .5
  const rate = Math.round(100 * Math.max(share, 1 - share))
  const zoneWon = (z: TpZone) => flip >= 6 && (winner === z || (z === 'pp-a' && Number(receipt?.catA) >= 1) || (z === 'pp-b' && Number(receipt?.catB) >= 1))
  return <div className="tp-room">
    <section className="tp-table">
      <img className="tp-table-background" src="/games/teen-patti/bg-table.webp" alt=""/>
      <div className="tp-table-shade"/>
      <div className="tp-version">Version 1.0.0<br/>Teen Patti 20-20</div>
      {(['a','b'] as const).map((side, s) => <div className={`tp-roster tp-roster-${side}`} key={side}>
        {(s ? bots.current.slice(2,4) : bots.current.slice(0,2)).map(bot => <div className="tp-person" key={bot.id}>
          <img src={`/games/dragon-tiger/avatar-pack/${bot.avatarIdx + 1}.webp`} alt=""/><b>🪙 {fmt(bot.balance)}</b><small>{bot.name}</small>
        </div>)}
      </div>)}
      <div className="tp-hands"><Hand cards={receipt?.handA} side="a" revealed={Math.min(3, flip)}/><b>VS</b><Hand cards={receipt?.handB} side="b" revealed={Math.max(0, flip - 3)}/></div>
      <div className="tp-table-crests" data-winner={flip >= 6 ? winner : undefined}><img src="/games/teen-patti/crest-a.webp" alt=""/><img src="/games/teen-patti/crest-b.webp" alt=""/></div>
      <div className="tp-countdown">{phase === 'betting' ? `Start Betting ${seconds}` : `Free Time ${seconds}`}</div>
      {flip >= 6 && receipt && <div className="tp-reveal-badge"><img src={`/games/teen-patti/rank-${['high','pair','colour','seq','pure-seq','trail'][Number(winner === 'player-a' ? receipt.catA : receipt.catB)] ?? 'high'}.webp`} alt=""/>
        {winner === 'player-a' ? 'Player A' : winner === 'player-b' ? 'Player B' : winner} wins
        <small>{cats[Number(winner === 'player-a' ? receipt.catA : receipt.catB)]}</small></div>}
    </section>
    <div className="tp-history"><button aria-label="Live players" onClick={() => setModal('players')}><Users size={17}/></button>
      <div>{history.length ? history.map((w, i) => <b key={i} className={w === 'player-a' ? 'tp-h-a' : 'tp-h-b'}>{w === 'player-a' ? 'A' : 'B'}</b>) : <span>First round — place your bets</span>}</div>
      <button aria-label="Round trends" onClick={() => setModal('trends')}><ChartNoAxesCombined size={17}/></button>
    </div>
    <div className="tp-zones">{zones.map((z, i) => <button key={z} className={`tp-zone tp-zone-${z} ${zoneWon(z) ? 'tp-zone-winner' : flip >= 6 ? 'tp-zone-loser' : ''}`} onClick={() => add(z)} disabled={phase !== 'betting' || seconds <= 2}>
      {(z === 'player-a' || z === 'player-b') && <img className="tp-zone-crest" src={`/games/teen-patti/crest-${z === 'player-a' ? 'a' : 'b'}.webp`} alt=""/>}
      {zoneTotals[z] > 0 && <span className="tp-zone-total">{fmt(zoneTotals[z])}</span>}
      {sprites[z].map(s => <img key={s.id} className="tp-zone-chip" src={chipImg(chips.filter(c => c <= s.value).at(-1) ?? 10)} alt="" style={{ left: `${s.x}%`, top: `${s.y}%` }} />)}
      <span className="tp-zone-label">{labels[i]}<small>{z.startsWith('pp') ? '3.70' : '1.96'}×</small></span>
      {bets[z] > 0 && <span className="tp-own-bet">{fmt(bets[z])}</span>}
    </button>)}</div>
    <div className="tp-rate"><span>★ Rate:{rate}%</span><b>A</b><i><em style={{ left: `${(1 - share) * 100}%` }}/></i><b>B</b></div>
    <div className="tp-bottom"><div className="tp-player"><b>P</b><span><small>Player One</small><strong>{currency} {fmt(Math.max(0, playerBalance))}</strong></span></div>
      <div className="tp-rack">{(expanded ? chips : chips.slice(0, 5)).map(v => <button key={v} aria-label={`Select ${v} chip`} aria-pressed={chip === v} onClick={() => setChip(v)}><img src={chipImg(v)} alt={String(v)}/></button>)}
        <button className="tp-expand" aria-label="Expand chip rack" onClick={() => setExpanded(v => !v)}><ChevronRight size={20} style={{ transform: expanded ? 'rotate(180deg)' : undefined }}/></button></div>
      <button className="tp-continue" onClick={repeat} disabled={phase !== 'betting'}>Continue</button>
    </div>
    {(notice || error) && <div className="tp-toast" role="status">{notice || error}</div>}
    {modal && <div className="tp-modal-backdrop" onClick={() => setModal(null)}><section className="tp-modal" role="dialog" aria-modal="true" onClick={e => e.stopPropagation()}>
      <header><strong>{modal === 'players' ? 'Live players' : 'Round trends'}</strong><button onClick={() => setModal(null)}>×</button></header>
      {modal === 'players' ? <><p>Simulated table roster</p>{bots.current.map(bot => <p key={bot.id}>{bot.name} · {currency} {fmt(bot.balance)}</p>)}</> : <><p>Player A · {history.filter(w => w === 'player-a').length}</p><p>Player B · {history.filter(w => w === 'player-b').length}</p><div className="tp-history">{history.map((w, i) => <b key={i} className={w === 'player-a' ? 'tp-h-a' : 'tp-h-b'}>{w === 'player-a' ? 'A' : 'B'}</b>)}</div></>}
    </section></div>}
  </div>
}
