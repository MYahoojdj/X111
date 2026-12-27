import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { Antenna, ArrowLeft, Cloud, Compass, Heart, History, Info, Menu, MessageCircle, Minus, PanelLeft, Plane, Plus, Radar, Send, Smile, Volume2, VolumeX, Wind, CircleHelp, X } from 'lucide-react'
import type { CatalogueGame } from '../../lib/api/player'
import { createGameAudio } from '../../lib/game-audio'
import { CashoutFlash } from '../CashoutFlash'
import { demoBets, demoMessages, DEMO_PILOTS } from './flight-deck-demo'
import { BOARDING_MS, MAX_STAKE, MIN_STAKE, type BetSlot } from './flight-deck'
import type { DeckPanel, FlightDeckAction, FlightDeckState } from './flight-deck-state'
import { useAviatorFlight } from './use-aviator-flight'
import { useCashoutSound } from './use-cashout-sound'
import './aviator-room.css'

type Props = {
  game: CatalogueGame; token: string; balance?: string; currency: string
  onBack: () => void; onDeposit: () => void; onBalance: () => Promise<void>
}
const number = new Intl.NumberFormat('en', { maximumFractionDigits: 2 })
const money = new Intl.NumberFormat('en', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const pilotIcons = [Plane, Compass, Radar, Cloud, Wind, Antenna]
const pilotTones = ['#4d9cc8', '#9974d2', '#399d89', '#c36d87', '#b98c4e', '#6582bc']
const targetChoices = [1.25, 1.5, 2, 3, 5, 10]

function PilotAvatar({ name }: { name: string }) {
  if (name === 'Deck Control') return <span className="avi-pilot-icon avi-deck-avatar" aria-hidden>
    <img src="/games/nex11/flight-deck-round-aircraft.svg" alt="" />
  </span>
  const index = Array.from(name).reduce((sum, char) => sum + char.charCodeAt(0), 0) % pilotIcons.length
  const Icon = pilotIcons[index]
  return <span className="avi-pilot-icon" aria-hidden style={{ '--pilot-tone': pilotTones[index] } as React.CSSProperties}><Icon size={13} strokeWidth={1.8} /></span>
}

function ChatMessage({ id, author, text, liked, onReact }: {
  id: string; author: string; text: string; liked: boolean; onReact: (id: string) => void
}) {
  const [sentAt] = useState(() => new Date())
  return <div className="avi-chat-message">
    <PilotAvatar name={author} />
    <div><p className="avi-message-meta"><strong>{author}</strong><time dateTime={sentAt.toISOString()}>
      {sentAt.toLocaleTimeString('en-GB', { hour12: false })}</time></p><p>{text}</p></div>
    <button aria-label={'React to ' + author} aria-pressed={liked} onClick={() => onReact(id)}><Heart size={16} fill={liked ? 'currentColor' : 'none'} /></button>
  </div>
}

function FlightChart({ state }: { state: FlightDeckState }) {
  const fillId = useId()
  const progress = 1 - Math.pow(state.multiplier, -2)
  const x = 34 + 724 * progress
  const lift = 214 * Math.pow(progress, .86)
  const y = 282 - lift
  const chartWidth = 920
  const chartHeight = 300
  const rightClearance = (1 - x / chartWidth) * 100
  const aircraftWidth = 150
  const aircraftHeight = 74
  const tailLeft = `${9 / aircraftWidth * 100}%`
  const tailTop = `${66 / aircraftHeight * 100}%`
  const curve = `M 34 282 C ${34 + 724 * progress * .4} 282 ${34 + 724 * progress * .68} ${282 - lift * .48} ${x} ${y}`
  return <section className="avi-chart" data-phase={state.phase} aria-label="Flight chart">
    <svg viewBox="0 0 920 300" preserveAspectRatio="none" aria-hidden>
      <defs><linearGradient id={fillId} x1="0%" x2="0%" y1="0%" y2="100%">
        <stop stopColor="#ed214e" stopOpacity=".62" /><stop offset="100%" stopColor="#9c1131" stopOpacity=".38" />
      </linearGradient></defs>
      {state.phase !== 'boarding' && progress > 0 && <g opacity={state.phase === 'ended' ? '.78' : '1'}>
        <path d={curve + ' V 282 Z'} fill={`url(#${fillId})`} />
        <path d={curve} stroke="#f72553" strokeWidth="3" strokeLinecap="round" fill="none" vectorEffect="non-scaling-stroke" />
      </g>}
    </svg>
    {state.phase !== 'boarding' && <div className="avi-plane-anchor" aria-hidden style={{
      left: `${x / chartWidth * 100}%`, top: `${y / chartHeight * 100}%`,
      translate: `-${tailLeft} -${tailTop}`,
      width: `min(clamp(68px, 11vw, 136px), max(18px, calc(${rightClearance}% - 4px)), 35cqh)`,
    }}><img className="avi-plane" src="/planes/plane-1.svg" alt="" style={{ transformOrigin: `${tailLeft} ${tailTop}` }} /></div>}
    {state.phase === 'boarding' ? <div className="avi-boarding">
      <img src="/games/nex11/partners-logo.svg" alt="" />
      <i><b style={{ width: Math.max(0, Math.min(100, (state.startsAt + BOARDING_MS - state.now) / BOARDING_MS * 100)) + '%' }} /></i>
      <img src="/games/nex11/official.svg" alt="" />
    </div> : <div className="avi-readout">{state.phase === 'ended' && <i aria-hidden />}<small>{state.phase === 'flying' ? 'In flight' : 'Flight ended'}</small><strong>{state.multiplier.toFixed(2)}×</strong></div>}
    <span className="avi-round-badge">Round {number.format(state.round)}</span>
  </section>
}

function BetPanel({ slot, panel, state, act, settlementBlocked }: {
  slot: BetSlot; panel: DeckPanel; state: FlightDeckState; act: (a: FlightDeckAction) => void; settlementBlocked: boolean
}) {
  const [auto, setAuto] = useState(false)
  const [collapsed, setCollapsed] = useState(false)
  const settings = (settings: Partial<Pick<DeckPanel, 'stake' | 'autoBet' | 'target'>>) => act({ type: 'settings', slot, settings })
  const locked = Boolean(panel.bet || panel.nextBet)
  const action = panel.nextBet || panel.bet && state.phase === 'boarding' ? 'cancel' : panel.bet ? 'collect' : 'bet'
  const label = action === 'cancel' ? 'Cancel bet' : action === 'collect' ? 'Cash out' : state.phase === 'boarding' ? 'Bet' : 'Bet next round'
  const amount = action === 'collect' ? panel.stake * state.multiplier : panel.stake
  const setStake = (stake: number) => settings({ stake: Math.min(MAX_STAKE, Math.max(MIN_STAKE, Math.round(stake) || MIN_STAKE)) })
  return <section className="avi-bet-panel">
    <header><strong>Bet {slot === 0 ? 'A' : 'B'}</strong>
      {!collapsed && <div className="avi-tabs">{[false, true].map(v => <button key={String(v)} aria-pressed={auto === v} onClick={() => setAuto(v)}>{v ? 'Auto' : 'Bet'}</button>)}</div>}
      {slot === 1 && <button className="avi-collapse" disabled={locked || panel.autoBet} aria-label={collapsed ? 'Expand Bet B' : 'Collapse Bet B'} onClick={() => setCollapsed(!collapsed)}>{collapsed ? <Plus size={15} /> : <Minus size={15} />}</button>}
    </header>
    {!collapsed && <><div className="avi-bet-controls">
      <div><div className="avi-stepper">
        <button disabled={locked || panel.stake <= MIN_STAKE} onClick={() => setStake(panel.stake - 5)} aria-label="Decrease stake"><Minus size={14} /></button>
        <input aria-label="Stake" type="number" min={MIN_STAKE} max={MAX_STAKE} value={panel.stake} disabled={locked} onChange={e => settings({ stake: Number(e.target.value) })} onBlur={() => setStake(panel.stake)} />
        <button disabled={locked || panel.stake >= MAX_STAKE} onClick={() => setStake(panel.stake + 5)} aria-label="Increase stake"><Plus size={14} /></button>
      </div><div className="avi-presets">{[10, 25, 50, 100].map(n => <button key={n} disabled={locked} aria-pressed={panel.stake === n} onClick={() => setStake(n)}>{n}</button>)}</div></div>
      <button className="avi-action" data-action={action} disabled={action === 'collect' && state.phase !== 'flying' || action === 'bet' && (settlementBlocked || panel.stake < MIN_STAKE || panel.stake > MAX_STAKE || panel.stake > state.availableBalance)}
        onClick={() => act({ type: action, slot })}><span>{label}</span><strong>{money.format(amount)}</strong></button>
    </div>
    {auto && <div className="avi-auto">
      <label>Auto bet <button type="button" role="switch" aria-label="Auto bet" aria-checked={panel.autoBet} disabled={settlementBlocked && !panel.autoBet} className="avi-auto-switch" onClick={() => settings({ autoBet: !panel.autoBet })}><i /></button></label>
      <label>Auto cash out <select aria-label="Auto cash out" disabled={locked} value={panel.target ?? ''} onChange={e => settings({ target: e.target.value === '' ? null : Number(e.target.value) })}>
        <option value="">Off</option>{targetChoices.map(target => <option key={target} value={target}>{target}×</option>)}
      </select></label>
    </div>}</>}
  </section>
}

function FlightLog({ state, bets, onClose, onRules, view, setView }: {
  state: FlightDeckState; bets: ReturnType<typeof demoBets>; onClose: () => void; onRules: () => void
  view: string; setView: (view: string) => void
}) {
  const paid = bets.filter(b => b.cashout !== null).length
  const rounds = view === 'Top' ? [...state.rounds].sort((a, b) => b.multiplier - a.multiplier) : state.rounds
  const openBets = state.panels.flatMap((panel, slot) => {
    const bet = panel.bet ?? panel.nextBet
    return bet ? [{ slot, stake: bet.stake, next: Boolean(panel.nextBet) }] : []
  })
  return <aside className="avi-log">
    <div className="avi-log-tabs">{['All bets', 'Previous', 'Top', 'My bets'].map(v => <button key={v} aria-pressed={view === v} onClick={() => setView(v)}>{v}</button>)}</div>
    {view === 'All bets' && <div className="avi-log-summary"><div><span className="avi-avatar-stack">{bets.slice(0, 3).map(b => <PilotAvatar key={b.pilot} name={b.pilot} />)}</span><strong>{paid}/{DEMO_PILOTS} cashed out</strong></div>
      <div><b>{number.format(bets.reduce((n, b) => n + b.payout, 0))}</b><small>payouts</small></div>
      <i><span style={{ width: paid / DEMO_PILOTS * 100 + '%' }} /></i></div>}
    {view === 'Previous' || view === 'Top' ? <div className="avi-log-scroll avi-history-list">
      {rounds.map(r => <div className="avi-history-row" key={r.round}><span>Round {number.format(r.round)}</span>
        <b data-tier={r.multiplier >= 5 ? 'high' : r.multiplier >= 2 ? 'mid' : 'low'}>{r.multiplier.toFixed(2)}×</b></div>)}
      {!rounds.length && <p className="avi-log-empty">Waiting for the first flight to finish.</p>}
    </div> : view === 'My bets' ? <div className="avi-log-scroll avi-history-list">
      {openBets.map(b => <div className="avi-history-row" key={'open-' + b.slot}><b>Bet {b.slot ? 'B' : 'A'} · {number.format(b.stake)}</b>
        <span className="avi-open-status">{b.next ? 'Next round' : state.phase === 'boarding' ? 'Queued' : 'In flight'}</span></div>)}
      {state.bets.map(b => <div className="avi-history-row avi-wallet-row" key={b.id}>
        <div><b>Round {number.format(b.round)} · Bet {b.slot ? 'B' : 'A'}</b><span>{number.format(b.stake)} staked</span></div>
        <div><b data-paid={Boolean(b.payout)}>{b.multiplier ? b.multiplier.toFixed(2) + '×' : 'Missed'}</b><span>{number.format(b.payout)} returned</span></div>
      </div>)}
      {!openBets.length && !state.bets.length && <p className="avi-log-empty">Your bets appear here.</p>}
    </div> : <div className="avi-log-scroll"><table><thead><tr><th>Pilot</th><th>Stake</th><th>×</th><th>Paid</th></tr></thead><tbody>
      {bets.map(b => <tr key={b.pilot} data-paid={b.cashout !== null}><th scope="row"><PilotAvatar name={b.pilot} />{b.pilot}</th><td>{number.format(b.stake)}</td>
        <td className="avi-cash-mult" data-tier={b.cashout !== null && b.cashout >= 2 ? 'mid' : 'low'}>{b.cashout === null ? '—' : b.cashout.toFixed(2) + '×'}</td>
        <td>{b.payout ? number.format(b.payout) : '—'}</td></tr>)}
    </tbody></table></div>}
    <footer><span>{view === 'All bets' ? 'Simulated bets' : 'Wallet bets'}</span><div>
      <button onClick={onRules}>Rules</button><button onClick={onClose} aria-label="Hide log" className="avi-hide-log">Hide log</button>
    </div></footer>
  </aside>
}

function FlightChat({ state, bets, onClose }: { state: FlightDeckState; bets: ReturnType<typeof demoBets>; onClose: () => void }) {
  const messages = useMemo(() => demoMessages(state, bets), [state.round, state.phase, state.multiplier, bets])
  const [draft, setDraft] = useState('')
  const [posts, setPosts] = useState<Array<{ id: number; text: string }>>([])
  const [liked, setLiked] = useState<string[]>([])
  const [info, setInfo] = useState(false)
  const [largeText, setLargeText] = useState(false)
  const [emoji, setEmoji] = useState(false)
  const scroll = useRef<HTMLDivElement>(null)
  useEffect(() => { if (scroll.current) scroll.current.scrollTop = scroll.current.scrollHeight }, [messages.length, posts.length])
  function react(id: string) { setLiked(v => v.includes(id) ? v.filter(item => item !== id) : [...v, id]) }
  return <aside className="avi-chat"><header><button onClick={() => setInfo(!info)} aria-label="About chat"><Info size={17} /></button>
    <div><strong>Flight chat</strong><small><b>{DEMO_PILOTS}</b> pilots</small></div><button onClick={onClose} aria-label="Close chat"><X size={17} /></button></header>
    {info && <p className="avi-chat-info">Messages and reactions stay in this session.</p>}
    <div className="avi-chat-scroll" ref={scroll} data-large={largeText}>
      {[...messages.map(m => ({ id: m.id, author: m.author, text: m.text })), ...posts.map(p => ({ id: 'you-' + p.id, author: 'You', text: p.text }))].map(m =>
        <ChatMessage key={m.id} {...m} liked={liked.includes(m.id)} onReact={react} />)}
    </div>
    <form onSubmit={e => { e.preventDefault(); if (draft.trim()) { setPosts(p => [...p, { id: Date.now(), text: draft.trim() }]); setDraft('') } }}>
      <input aria-label="Local chat message" placeholder="Your message..." maxLength={160} value={draft} onChange={e => setDraft(e.target.value)} />
      <div className="avi-composer-tools">
        <button type="button" aria-label="Choose emoji" aria-expanded={emoji} onClick={() => setEmoji(!emoji)}><Smile size={16} /></button>
        <button type="button" aria-label="Toggle larger text" aria-pressed={largeText} onClick={() => setLargeText(!largeText)}>Aa</button>
        <span>{draft.length}/160</span>
        <button aria-label="Send local message" disabled={!draft.trim()}><Send size={16} /></button>
      </div>
      {emoji && <div className="avi-emoji">{['🙂', '✈️', '👋', '👍', '🎉', '❤️'].map(symbol =>
        <button type="button" key={symbol} onClick={() => { setDraft(v => (v + symbol).slice(0, 160)); setEmoji(false) }}>{symbol}</button>)}</div>}
    </form>
  </aside>
}

export function AviatorRoom({ token, balance, currency, onBack }: Props) {
  const initialBalance = Number((balance ?? '0').replaceAll(',', '')) || 0
  const { state, act, cashout, error, retrySettlement } = useAviatorFlight(token, initialBalance)
  const [log, setLog] = useState(true)
  const [logView, setLogView] = useState('All bets')
  const [chat, setChat] = useState(() => window.innerWidth >= 1200)
  const [menu, setMenu] = useState(false)
  const [rules, setRules] = useState(false)
  const [sound, setSound] = useState(() => localStorage.getItem('nex11-muted') !== 'true')
  const bets = useMemo(() => demoBets(state), [state.round, state.phase, state.multiplier])
  const lastFlash = useRef(cashout?.id ?? 0)
  const playCashoutSound = useCashoutSound()
  const audio = useRef<ReturnType<typeof createGameAudio> | null>(null)
  const lastEnded = useRef(state.phase === 'ended' ? state.round : null)
  useEffect(() => {
    audio.current = createGameAudio('aviator')
    return () => { audio.current?.dispose(); audio.current = null }
  }, [])
  useEffect(() => {
    if (state.phase !== 'ended' || lastEnded.current === state.round) return
    lastEnded.current = state.round
    if (sound) audio.current?.flyAway()
  }, [state.phase, state.round, sound])
  useEffect(() => {
    if (!cashout || cashout.id === lastFlash.current) return
    lastFlash.current = cashout.id
    if (sound) playCashoutSound()
  }, [cashout, sound, playCashoutSound])
  return <main className="avi-room">
    <header className="avi-toolbar"><button onClick={onBack} aria-label="Back to lobby"><ArrowLeft size={17} /></button>
      <img src="/games/nex11/aviator-wordmark.svg" alt="Aviator" />
      <div className="avi-toolbar-right"><span title={'Balance in ' + currency}>Balance <b>{money.format(state.availableBalance)}</b></span>
        <div className="avi-menu"><button aria-label="Aviator menu" aria-expanded={menu} onClick={() => setMenu(!menu)}><Menu size={17} /></button>
          {menu && <div><button onClick={() => {
            setSound(!sound); localStorage.setItem('nex11-muted', String(sound))
            window.dispatchEvent(new Event('nex11-sound-settings'))
            if (!sound) audio.current?.activate()
          }}>{sound ? <Volume2 size={15} /> : <VolumeX size={15} />} Sound</button>
            <button onClick={() => { setLog(true); setLogView('My bets'); setMenu(false) }}><History size={15} /> My bet history</button>
            <button onClick={() => { setRules(true); setMenu(false) }}><CircleHelp size={15} /> How to play</button></div>}
        </div>
        <button aria-label={chat ? 'Hide flight chat' : 'Show flight chat'} aria-expanded={chat} onClick={() => setChat(!chat)}><MessageCircle size={17} /></button>
      </div>
    </header>
    <div className="avi-layout" data-log={log} data-chat={chat}>
      <section className="avi-flight">
        <div className="avi-strip"><button onClick={() => setLog(!log)} aria-label="Toggle flight log"><PanelLeft size={16} /></button>
          <div>{state.rounds.slice(0, 13).map(r => <span key={r.round} data-tier={r.multiplier >= 5 ? 'high' : r.multiplier >= 2 ? 'mid' : 'low'}>{r.multiplier.toFixed(2)}×</span>)}</div>
          <button onClick={() => { setLogView('Previous'); setLog(true) }}><History size={15} /> Rounds</button>
        </div>
        <div className="avi-chart-wrap"><FlightChart state={state} />
          {cashout && state.now < cashout.at + 1300 && <CashoutFlash key={cashout.id} amount={cashout.amountMinor / 100} round={cashout.round ?? state.round} />}
        </div>
        <div className="avi-panels">{([0, 1] as const).map(slot => <BetPanel key={slot} slot={slot} panel={state.panels[slot]} state={state} act={act} settlementBlocked={Boolean(error)} />)}</div>
        {error && <p className="avi-error" role="alert">{error} <button onClick={retrySettlement}>Retry settlement</button></p>}
      </section>
      {log && <FlightLog state={state} bets={bets} view={logView} setView={setLogView} onRules={() => setRules(true)} onClose={() => setLog(false)} />}
      {chat && <FlightChat state={state} bets={bets} onClose={() => setChat(false)} />}
    </div>
    {rules && <dialog open className="avi-rules"><h2>How to play</h2><p>Place a bet during boarding or queue one for the next flight. Cash out before the flight ends. Auto cash out is optional.</p><button onClick={() => setRules(false)}>Close</button></dialog>}
  </main>
}
