import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react'
import { Layers2, Plus, Spade } from 'lucide-react'
import type { CatalogueGame } from '../lib/api/player'
import { playerPost } from '../lib/api/player'
import { apiRequest, ApiError } from '../lib/api/client'
import { createGameAudio } from '../lib/game-audio'
import { GameToolbar } from './GameToolbar'
import { blackjackLicense } from './blackjack-license'
import styles from './blackjack.module.css'
import './blackjack-room.css'

type Suit = '♠' | '♥' | '♦' | '♣'
type Card = { rank: string; suit: Suit; value: number }
type Hand = {
  id: string; version: number; phase: 'playing' | 'complete'
  player: Card[]; dealer: Card[]; stake: number; payout: number; message: string
}
type Snapshot = { balance: string; locked: boolean; round: Hand | null }
type Move = 'hit' | 'stand' | 'double'
type Request = { action: 'deal'; amount: number; requestId: string } |
  { action: Move; roundId: string; version: number; requestId: string }
type Props = {
  game: CatalogueGame; token: string; balance?: string; currency: string
  onBack: () => void; onDeposit: () => void; onBalance: () => Promise<void>
}
const minStake = 10
const maxStake = 20000
const format = new Intl.NumberFormat('en', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const suits: Record<Suit, string> = { '♠': 'spades', '♥': 'hearts', '♦': 'diamonds', '♣': 'clubs' }
const chips = [
  { value: 10, fill: '#186654', edge: '#bde6cd' },
  { value: 25, fill: '#8f2947', edge: '#ffc8d4' },
  { value: 50, fill: '#244a76', edge: '#c8dfff' },
  { value: 100, fill: '#795b2d', edge: '#ffe2a0' },
]

// Display the total of the public cards returned by the API.
function visibleTotal(cards: Card[]) {
  let total = cards.reduce((sum, card) => sum + card.value, 0)
  let aces = cards.filter(card => card.rank === 'A').length
  while (total > 21 && aces-- > 0) total -= 10
  return total
}

function CardHand({ label, cards, hidden = false }: { label: string; cards: Card[]; hidden?: boolean }) {
  return <div className="bj-hand">
    <div className={styles.handLabel}>{label}{cards.length > 0 && <span className="bj-total">{visibleTotal(cards)}</span>}</div>
    <ul aria-label={label + ' cards'} className="bj-cards">
      {!cards.length && <><li className={styles.emptyCard} aria-label="Waiting for cards" /><li className={styles.emptyCard} aria-hidden /></>}
      {cards.map(({ rank, suit }, index) => <li key={rank + suit} aria-label={rank + ' of ' + suits[suit]}
        className={styles.card + (suit === '♥' || suit === '♦' ? ' ' + styles.cardRed : '')}
        style={{ '--deal-delay': (index < 2 ? index * 165 : 0) + 'ms' } as CSSProperties}>
        <span aria-hidden>{rank}{suit}</span><span className="bj-pip" aria-hidden>{suit}</span><span className="bj-inverted" aria-hidden>{rank}{suit}</span>
      </li>)}
      {hidden && <li className={styles.card + ' ' + styles.cardBack} aria-label="Face-down card">✦</li>}
    </ul>
  </div>
}

export function BlackjackRoom({ token, game, balance, currency, onBack, onDeposit, onBalance }: Props) {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null)
  const [stake, setStake] = useState(minStake)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [muted, setMuted] = useState(() => localStorage.getItem('nex11-muted') === 'true')
  const pending = useRef<Request | null>(null)
  const running = useRef(false)
  const audio = useRef<ReturnType<typeof createGameAudio> | null>(null)
  const round = snapshot?.round
  const playing = round?.phase === 'playing'
  const wallet = snapshot ? Number(snapshot.balance) : 0

  useEffect(() => {
    audio.current = createGameAudio('blackjack')
    return () => { audio.current?.dispose(); audio.current = null }
  }, [])
  const refresh = useCallback(async () => {
    if (running.current || pending.current) return
    running.current = true
    setBusy(true); setError('')
    try {
      setSnapshot(await apiRequest<Snapshot>('/games/blackjack', { sessionToken: token, cache: 'no-store' }))
    } catch (err) {
      setError(err instanceof ApiError && err.status === 404 ? 'Blackjack is unavailable. The game endpoint was not found.' : 'Unable to load Blackjack. Please retry.')
    } finally { running.current = false; setBusy(false) }
  }, [token])
  useEffect(() => { void refresh() }, [refresh])

  async function submit(request: Request) {
    if (running.current) return
    pending.current = request
    running.current = true
    setBusy(true); setError('')
    let reload = false
    try {
      const next = await playerPost<Snapshot>('/games/blackjack', token, request, request.requestId)
      pending.current = null
      setSnapshot(next)
      audio.current?.action()
      if (next.round?.phase === 'complete') audio.current?.result(next.round.payout > next.round.stake)
      void onBalance().catch(() => {})
    } catch (err) {
      if (err instanceof ApiError && err.status < 500) {
        pending.current = null
        setError(err.message)
        reload = err.status === 409
      } else setError('Connection interrupted. Retry the same action to recover your hand.')
    } finally {
      running.current = false; setBusy(false)
      if (reload) void refresh()
    }
  }
  function move(action: Move) {
    if (!round || pending.current) return
    void submit({ action, roundId: round.id, version: round.version, requestId: crypto.randomUUID() })
  }
  function toggleSound() {
    const next = !muted
    setMuted(next); localStorage.setItem('nex11-muted', String(next))
    window.dispatchEvent(new Event('nex11-sound-settings'))
  }
  return <main className="live-room bj-room">
    <GameToolbar game={game} token={token} muted={muted} toggleSound={toggleSound} onBack={onBack} wide
      balance={snapshot?.balance ?? balance} currency={currency} onDeposit={onDeposit} />
    <div className="bj-content">
      <div className={styles.cabinet}>
        <div className="bj-wallet"><span>Balance</span><strong>{snapshot ? format.format(wallet) : balance ?? '—'}</strong></div>
        <section aria-label="Blackjack table" className={styles.table}>
          <div aria-hidden className={styles.tableArt} />
          <header className="bj-title"><Spade size={17} fill="currentColor" /><h1>Blackjack</h1><p>Blackjack pays 3 to 2</p></header>
          <div className="bj-hands"><CardHand label="Dealer" cards={round?.dealer ?? []} hidden={playing} />
            <CardHand label="Your hand" cards={round?.player ?? []} /></div>
        </section>
        <div className="bj-controls">
          <p role="status" className={styles.result} data-outcome={round?.phase === 'complete' && round.payout > round.stake ? 'win' : undefined}>
            {round?.message ?? (snapshot ? 'Choose a stake to deal a hand.' : 'Loading Blackjack…')}
            {!!round?.payout && <strong> {format.format(round.payout)} returned</strong>}
          </p>
          {error && <div className="bj-error" role="alert">{error}
            {(!snapshot || pending.current) && <button className={styles.action} disabled={busy} onClick={() => {
              if (pending.current) void submit(pending.current)
              else void refresh()
            }}>Retry</button>}
          </div>}
          {playing && round ? <>
            <p className="bj-caption">Current stake · {format.format(round.stake)}</p>
            <div className="bj-actions" role="group" aria-label="Hand actions">
              <button className={styles.action} disabled={busy || !!pending.current} onClick={() => move('hit')}><Plus size={15} /> Hit</button>
              <button className={styles.action} disabled={busy || !!pending.current} onClick={() => move('stand')}>Stand</button>
              <button className={styles.action} disabled={busy || !!pending.current || snapshot?.locked || round.player.length !== 2 || wallet < round.stake || round.stake * 2 > maxStake} onClick={() => move('double')}>Double</button>
            </div>
          </> : <>
            <label className="bj-stake">Stake <input type="number" min={minStake} max={maxStake} step={1} value={stake || ''} disabled={!snapshot || busy || !!pending.current || snapshot.locked}
              onChange={e => setStake(e.target.valueAsNumber)} /></label>
            <div className="bj-chips" role="group" aria-label="Stake presets">{chips.map(chip =>
              <button key={chip.value} className={styles.chip} aria-pressed={stake === chip.value}
                style={{ '--chip-fill': chip.fill, '--chip-edge': chip.edge } as CSSProperties}
                disabled={!snapshot || busy || !!pending.current || snapshot.locked || chip.value > wallet}
                onClick={() => setStake(chip.value)}>{chip.value}</button>)}</div>
            <button className={styles.action + ' ' + styles.deal} disabled={!snapshot || busy || !!pending.current || snapshot.locked || !Number.isSafeInteger(stake) || stake < minStake || stake > maxStake || stake > wallet}
              onClick={() => void submit({ action: 'deal', amount: stake, requestId: crypto.randomUUID() })}><Layers2 size={17} /> {busy ? 'Working…' : 'Deal · ' + format.format(stake)}</button>
            {snapshot?.locked && <p className="bj-caption">This wallet is locked.</p>}
          </>}
        </div>
      </div>
      <details className="bj-license"><summary>Open-source license</summary>
        <p>Adapted from <a href="https://github.com/Paidguy/casino/blob/0e2c5317d0004488ec234f20c58c1fcceba3b7a0/pages/Blackjack.tsx">Paidguy/casino</a>.</p><pre>{blackjackLicense}</pre>
      </details>
    </div>
  </main>
}
