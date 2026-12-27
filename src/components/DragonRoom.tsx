import { useEffect, useMemo, useRef, useState } from 'react'
import { ChevronRight, UserRound } from 'lucide-react'
import {
  DT_CHIP_VALUES, DT_ZONES, emptyDtBets, dtReturn, dtTotal, mulberry32,
  type DtBets, type DtCard, type DtZone,
} from '../lib/dragon-tiger'
import { DT_RESULT_DELAY_MS, dtLatestResultNumber, dtRoundNumberAt, dtRoundOutcome, dtRoundTimes } from '../lib/dragon-tiger-sequence'
import { makeBotEvents, makeRoster, sumEventsByBot } from '../lib/dragon-tiger-bots'
import { dragonNow, pendingDragonBets, recordDragonBets, syncDragonClock } from '../lib/dragon-tiger-settlements'
import { fireGameResultFx } from './game-result-fx'

const A = (file: string) => '/games/dragon-tiger/' + file
const fmt = (n: number) => n.toLocaleString('en-PK', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const ranks = ['A','2','3','4','5','6','7','8','9','10','J','Q','K']
const suits = ['♠','♥','♦','♣']
const labels: Record<DtZone, string> = { dragon: 'Dragon', tie: 'Tie', tiger: 'Tiger' }
type Props = {
  token: string; balance?: string; playerName?: string; avatarUrl?: string
  onDeposit: () => void; sound: (won?: boolean) => void
  chipPlace: () => void; tick: () => void; playWinner: (side: DtZone) => void
}
type Frame = { round: number; second: number; locked: boolean; step: number; botCount: number; betting: boolean }
type Sprite = { zone: DtZone; amount: number; x: number; y: number; id: string }
const spriteChip = (amount: number) => [...DT_CHIP_VALUES].reverse().find(v => v <= amount) ?? 10

function Card({ card, flipped, glow }: { card: DtCard | null; flipped: boolean; glow: boolean }) {
  const color = card?.suit === 1 ? '#e02b4a' : card?.suit === 2 ? '#1796e8' : '#141a28'
  return <div className={'dt-flip' + (flipped ? ' flipped' : '') + (glow ? ' glow' : '')}>
    <div className="dt-flip-inner"><div className="dt-card-back" />
      <div className="dt-card-face" style={{ color }}>{card && <>
        <small>{ranks[card.rank]}<br />{suits[card.suit]}</small>
        <strong>{ranks[card.rank]}</strong><span>{suits[card.suit]}</span>
      </>}</div>
    </div>
  </div>
}

function frameAt(now: number, events: ReturnType<typeof makeBotEvents>): Frame {
  const round = dtRoundNumberAt(now)
  const times = dtRoundTimes(round)
  const betting = now < times.revealAt
  const elapsed = now - times.revealAt
  const step = betting ? 0 : elapsed < 400 ? 1 : elapsed < 1000 ? 2 : elapsed < 1600 ? 3 : elapsed < DT_RESULT_DELAY_MS ? 4 : elapsed < 4400 ? 5 : 6
  const seconds = Math.max(1, Math.ceil(((betting ? times.revealAt : times.endsAt) - now) / 1000))
  const botCount = events.findIndex(e => e.at > (now - times.startsAt) / 1000)
  return { round, second: seconds, locked: now >= times.locksAt, step, betting, botCount: botCount < 0 ? events.length : botCount }
}

export function DragonRoom({ token, balance, playerName, avatarUrl, onDeposit, sound, chipPlace, tick, playWinner }: Props) {
  const initialRound = useRef(dtRoundNumberAt(dragonNow()))
  const [roster, setRoster] = useState(() => makeRoster(initialRound.current))
  const [frame, setFrame] = useState<Frame>(() => frameAt(dragonNow(), makeBotEvents(initialRound.current, roster.length)))
  const [stakes, setStakes] = useState<DtBets>(() => pendingDragonBets(token).find(p => p.roundNumber === initialRound.current)?.bets ?? emptyDtBets())
  const stakesRef = useRef(stakes)
  const [last, setLast] = useState<DtBets | null>(null)
  const [ownSprites, setOwnSprites] = useState<Sprite[]>([])
  const [chip, setChip] = useState<number>(100)
  const [expanded, setExpanded] = useState(false)
  const [dialog, setDialog] = useState<'players' | 'trends' | null>(null)
  const [notice, setNotice] = useState('')
  const noticeTimer = useRef<number | undefined>(undefined)
  const callbacks = useRef({ sound, chipPlace, tick, playWinner })
  const settledRound = useRef<number | null>(null)
  const rate = useRef(.5)
  useEffect(() => { callbacks.current = { sound, chipPlace, tick, playWinner } }, [sound, chipPlace, tick, playWinner])
  function toast(message: string) {
    setNotice(message); clearTimeout(noticeTimer.current)
    noticeTimer.current = window.setTimeout(() => setNotice(''), 1900)
  }
  useEffect(() => {
    void syncDragonClock(token)
    let round = initialRound.current
    let events = makeBotEvents(round, roster.length)
    let clashSoundRound: number | null = null
    function tick() {
      const now = dragonNow()
      const nextRound = dtRoundNumberAt(now)
      if (nextRound !== round) {
        if (dtTotal(stakesRef.current)) setLast(stakesRef.current)
        stakesRef.current = emptyDtBets(); setStakes(stakesRef.current); setOwnSprites([])
        round = nextRound; events = makeBotEvents(round, roster.length)
      }
      const next = frameAt(now, events)
      setFrame(prev => Object.keys(next).every(k => prev[k as keyof Frame] === next[k as keyof Frame]) ? prev : next)
      if (next.step === 4 && clashSoundRound !== round) {
        clashSoundRound = round
        callbacks.current.playWinner(dtRoundOutcome(round).winner)
      }
      if (next.step >= 5 && settledRound.current !== round) {
        settledRound.current = round
        const outcome = dtRoundOutcome(round)
        const own = stakesRef.current
        if (dtTotal(own)) {
          const profit = dtReturn(own, outcome.winner) - dtTotal(own)
          if (profit !== 0) {
            callbacks.current.sound(profit > 0)
            fireGameResultFx('dragon-tiger', profit > 0)
          }
        }
        const byBot = sumEventsByBot(events)
        setRoster(previous => previous.map(bot => {
          const bets = byBot.get(bot.id)
          return bets ? { ...bot, balance: Math.max(120, bot.balance + dtReturn(bets, outcome.winner) - dtTotal(bets)) } : bot
        }))
      }
    }
    tick()
    const interval = window.setInterval(tick, 80)
    document.addEventListener('visibilitychange', tick)
    return () => { clearInterval(interval); document.removeEventListener('visibilitychange', tick) }
    // The roster size is fixed for the lifetime of this table.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token])
  useEffect(() => {
    const failed = (e: Event) => {
      const detail = (e as CustomEvent<{ token: string; error?: string }>).detail
      if (detail.token === token && detail.error) setNotice(detail.error)
    }
    window.addEventListener('dragon-settled', failed)
    return () => { window.removeEventListener('dragon-settled', failed); clearTimeout(noticeTimer.current) }
  }, [token])
  useEffect(() => {
    if (!dialog) return
    const close = (e: KeyboardEvent) => { if (e.key === 'Escape') setDialog(null) }
    window.addEventListener('keydown', close)
    return () => window.removeEventListener('keydown', close)
  }, [dialog])

  const events = useMemo(() => makeBotEvents(frame.round, roster.length), [frame.round, roster.length])
  const visibleEvents = useMemo(() => events.slice(0, frame.botCount), [events, frame.botCount])
  const botBets = useMemo(() => sumEventsByBot(visibleEvents), [visibleEvents])
  const totals = useMemo(() => {
    const t = { ...stakes }
    for (const e of visibleEvents) t[e.zone] += e.amount
    return t
  }, [stakes, visibleEvents])
  const sprites = useMemo(() => {
    const rng = mulberry32(frame.round ^ 0x37ab21)
    const list: Sprite[] = visibleEvents.map((e, i) => ({ zone: e.zone, amount: e.amount, x: 8 + rng() * 74, y: 16 + rng() * 60, id: 'b' + i }))
    return [...list, ...ownSprites].filter((s, i, all) => all.slice(i + 1).filter(t => t.zone === s.zone).length < 40)
  }, [frame.round, visibleEvents, ownSprites])
  const history = useMemo(() => {
    const latest = dtLatestResultNumber(dtRoundTimes(frame.round).startsAt + (frame.betting ? 0 : 15000 + (frame.step >= 5 ? DT_RESULT_DELAY_MS : 0)))
    return Array.from({ length: 60 }, (_, i) => dtRoundOutcome(latest - 59 + i).winner)
  }, [frame.round, frame.betting, frame.step])
  const outcome = frame.betting ? null : dtRoundOutcome(frame.round)
  const winner = outcome?.winner
  const showResult = frame.step >= 5
  const share = totals.dragon + totals.tiger ? totals.dragon / (totals.dragon + totals.tiger) : rate.current
  useEffect(() => { rate.current = share }, [share])
  function place(bets: DtBets) {
    const now = dragonNow()
    if (dtRoundNumberAt(now) !== frame.round || now >= dtRoundTimes(frame.round).locksAt) { toast('Bets are closed'); return }
    const amount = dtTotal(bets)
    if (dtTotal(stakesRef.current) + amount > 20000) { toast('Max PKR 20,000 per round'); return }
    if (balance == null || amount > Number(balance.replaceAll(',', ''))) { onDeposit(); return }
    const next = { ...stakesRef.current }
    const additions: Sprite[] = []
    for (const zone of DT_ZONES) {
      next[zone] += bets[zone]
      if (bets[zone]) additions.push({ zone, amount: bets[zone], x: 8 + Math.random() * 74, y: 16 + Math.random() * 60, id: 'p' + crypto.randomUUID() })
    }
    stakesRef.current = next; setStakes(next)
    setOwnSprites(s => [...s, ...additions])
    recordDragonBets(token, frame.round, next)
    callbacks.current.chipPlace()
  }
  const ranked = [...roster].sort((a, b) => b.balance - a.balance)
  const rosterSlot = (bot: typeof roster[number], crowned: boolean) => <div className="dt-roster-slot" key={bot.id}>
    <div className="dt-roster-avatar"><img src={A('avatar-pack/' + (bot.avatarIdx + 1) + '.webp')} alt="" />
      {crowned && <img className="dt-crown" src={A('crown.webp')} alt="" />}</div>
    <span className="dt-roster-balance"><img src={A('coin.webp')} alt="" />{fmt(bot.balance)}</span><small>{bot.name}</small>
  </div>
  return <div className="dragon-room-body">
    <section className={'dragon-arena dt-arena step-' + frame.step + (showResult ? ' resolved' : '')}>
      <span className="dt-round-id">DT-{frame.round}</span>
      <img className={'dragon-hero ' + (showResult && winner !== 'dragon' ? 'dim' : '') + (frame.step === 4 && winner === 'dragon' ? ' clash' : '')} src={A('dragon-hero.webp')} alt="" />
      <img className={'tiger-hero ' + (showResult && winner !== 'tiger' ? 'dim' : '') + (frame.step === 4 && winner === 'tiger' ? ' clash' : '')} src={A('tiger-hero.webp')} alt="" />
      {frame.step === 4 && <img className="dt-burst" src={A('vs-burst.webp')} alt="" />}
      <div className="dt-card-stack">
        <div className="dt-card-line">
          <Card card={outcome?.dragonCard ?? null} flipped={frame.step >= 2} glow={showResult && winner === 'dragon'} />
          <img src={A('vs-emblem.webp')} alt="VS" />
          <Card card={outcome?.tigerCard ?? null} flipped={frame.step >= 3} glow={showResult && winner === 'tiger'} />
        </div>
        <div className={'dragon-banner' + (frame.betting && !frame.locked && frame.second <= 5 ? ' urgent' : '')}>
          {frame.betting ? frame.locked ? 'Stop Betting' : 'Start Betting ' + frame.second : 'Free Time ' + frame.second}
        </div>
        {showResult && winner && <span className={'dt-winner-label ' + winner}>{winner === 'tie' ? 'Tie!' : labels[winner] + ' Wins!'}</span>}
      </div>
      <div className="dt-roster left">{ranked.slice(0, 3).map((b, i) => rosterSlot(b, i === 0))}</div>
      <div className="dt-roster right">{ranked.slice(3, 6).map((b, i) => rosterSlot(b, i === 0))}</div>
    </section>
    <div className="dragon-history">
      <button className="dt-players-button" aria-label="Table players" onClick={() => setDialog('players')}><UserRound size={16} /></button>
      <div>{history.map((z, i) => <span key={i} className={'history-chip ' + z}>{z === 'tie' ? 'Tie' : z[0].toUpperCase()}</span>)}</div>
      <button onClick={() => setDialog('trends')} aria-label="Round trends">↗</button>
    </div>
    <div className="dragon-zones">{DT_ZONES.map(z => <button key={z}
      className={'dragon-zone ' + z + (showResult && winner === z ? ' winner' : '') + (showResult && winner !== z ? ' lost' : '')}
      disabled={frame.locked} onClick={() => place({ ...emptyDtBets(), [z]: chip })}>
      {totals[z] > 0 && <span className="zone-total">{fmt(totals[z])}</span>}
      {z !== 'tie' && <img className="dt-mark" src={A(z + '-mark.webp')} alt="" />}
      <span className="dt-zone-label"><strong>{labels[z]}</strong><small>{z === 'tie' ? '8:1' : '1:1'}</small></span>
      {sprites.filter(s => s.zone === z).map(s => <img key={s.id} className="dt-sprite" src={A('chip-set/chip-set-' + spriteChip(s.amount) + '.webp')}
        style={{ left: s.x + '%', top: s.y + '%' }} alt="" />)}
      {stakes[z] > 0 && <span className="dt-own-stake">{fmt(stakes[z])}</span>}
    </button>)}</div>
    <div className="dragon-rate"><span>★</span><b>Rate: {Math.round(Math.max(share, 1 - share) * 100)}%</b>
      <span>D</span><i><em style={{ left: (1 - share) * 100 + '%' }} /></i><span>T</span></div>
    <div className="dragon-bottom">
      <div className="dragon-player">{avatarUrl ? <img src={avatarUrl} alt="" /> : <i>{(playerName?.trim()[0] ?? 'Y').toUpperCase()}</i>}<span>{playerName ?? 'Player One'}</span></div>
      <div className="dragon-chips">{DT_CHIP_VALUES.slice(0, expanded ? undefined : 5).map(n => <button key={n} aria-label={'Chip ' + n}
        aria-pressed={chip === n} className={chip === n ? 'selected' : ''} onClick={() => { setChip(n); tick() }}>
        <img src={A('chip-set/chip-set-' + n + '.webp')} alt={String(n)} /></button>)}
        <button className="more-chips" onClick={() => setExpanded(!expanded)} aria-label="More chips"><ChevronRight size={18} /></button></div>
      <button className="dragon-continue" disabled={frame.locked || !last} onClick={() => last && place(last)}>Continue</button>
    </div>
    {notice && <div className="dt-toast" role="status">{notice}</div>}
    {dialog && <div className="game-modal-backdrop" onMouseDown={() => setDialog(null)}>
      <section className="game-modal-card" role="dialog" aria-modal="true" aria-label={dialog === 'players' ? 'Table players' : 'Round trends'} onMouseDown={e => e.stopPropagation()}>
        <div className="game-modal-heading"><h2>{dialog === 'players' ? 'Table players' : 'Round trends'}</h2><button className="header-icon" onClick={() => setDialog(null)} aria-label="Close">×</button></div>
        {dialog === 'players' ? <>
          <p>{roster.length} simulated players · Table total {fmt(dtTotal(totals))}</p>
          <div className="dt-player-list">{ranked.map(bot => <div key={bot.id}>
            <img src={A('avatar-pack/' + (bot.avatarIdx + 1) + '.webp')} alt="" /><span>{bot.name}</span>
            <small>{dtTotal(botBets.get(bot.id) ?? emptyDtBets()) ? 'Bet ' + fmt(dtTotal(botBets.get(bot.id)!)) : ''}</small><b>{fmt(bot.balance)}</b>
          </div>)}</div>
        </> : <><div className="dt-trend-counts">{DT_ZONES.map(z => {
          const count = history.filter(h => h === z).length
          return <div key={z}><span className={'history-chip ' + z}>{labels[z]}</span><b>{count}</b><small>{Math.round(count / history.length * 100)}%</small></div>
        })}</div><div className="dt-trend-grid">{history.map((z, i) => <span key={i} className={'history-chip ' + z}>{z === 'tie' ? '•' : z[0].toUpperCase()}</span>)}</div>
          <p>Last {history.length} rounds · D 1:1 · T 1:1 · Tie 8:1</p></>}
      </section>
    </div>}
  </div>
}
