import type { FormEvent } from 'react'
import { ActionButton, StatTiles } from '../legacy/game-scenes/_shared/panel-ui'
import { BetAmountControl } from './BetAmountControl'

type Card = { rank: number; suit: number }
type Draw = { direction: 'hi' | 'lo'; card: Card }
const ranks = ['A','2','3','4','5','6','7','8','9','10','J','Q','K']
const suits = ['♠','♥','♦','♣']

function Face({ card, back = false }: { card?: Card; back?: boolean }) {
  if (back || !card) return <div className="hilo-card hilo-back" aria-label="Face-down card"><span>HL</span></div>
  const rank = ranks[card.rank] ?? '?'
  const suit = suits[card.suit] ?? '♠'
  return <div className={'hilo-card hilo-card-front' + ([1,2].includes(card.suit) ? ' hilo-red' : '')} aria-label={rank + suit}>
    <span>{rank}<br />{suit}</span><b>{suit}</b><span>{rank}<br />{suit}</span>
  </div>
}

function odds(rank: number, high: boolean) {
  return Math.max(0, high ? 12 - rank : rank) / 13
}

export function HiLoBoard({ card, draws, multiplier, active }: {
  card?: Card; draws: Draw[]; multiplier: number; active: boolean
}) {
  return <div className="hilo-board">
    <div className="hilo-readout"><small>Multiplier</small><strong>{multiplier.toFixed(2)}×</strong></div>
    <div className="hilo-deck"><Face back /><Face key={`${draws.length}-${card?.rank ?? 6}-${card?.suit ?? 1}`} card={card ?? { rank: 6, suit: 1 }} /></div>
    <div className="hilo-history"><span>This round · {draws.length} draws</span>
      <div>{draws.length ? draws.map((draw, i) => <b key={i}>{ranks[draw.card.rank]}{suits[draw.card.suit]}</b>)
        : <small>{active ? 'Draw history will appear here' : 'Place a bet to start'}</small>}</div>
    </div>
  </div>
}

export function HiLoControls({ amount, setAmount, currency, card, multiplier, draws, active, busy, pending, onSubmit, onGuess, cashout, retry }: {
  amount: string; setAmount: (v: string) => void; currency: string; card?: Card; multiplier: number
  draws: Draw[]; active: boolean; busy: boolean; pending: boolean; onSubmit: (e: FormEvent) => void
  onGuess: (index: number) => void; cashout: () => void; retry: () => void
}) {
  const current = card?.rank ?? 6
  const probability = (high: boolean) => odds(current, high)
  const next = (high: boolean) => probability(high) ? multiplier * Math.max(1.01, .99 / probability(high)) : 0
  return <div className="hilo-controls">
    <form onSubmit={onSubmit}>
      <BetAmountControl amount={amount} setAmount={setAmount} currency={currency} disabled={active || busy} />
      {!active && <ActionButton type="submit" disabled={busy}>Bet</ActionButton>}
    </form>
    <StatTiles items={[{ label: 'Multiplier', value: multiplier.toFixed(2) + '×', accent: true },
      { label: 'Potential', value: active ? (Number(amount) * multiplier).toFixed(2) : '—' },
      { label: 'Streak', value: String(draws.length) }]} />
    <section className="hilo-guesses"><h3>Choose next card <small>Tie loses</small></h3>
      {([true, false] as const).map(high => <button key={String(high)} type="button"
        className={high ? 'hilo-high' : 'hilo-low'} disabled={!active || busy || pending || !probability(high)}
        onClick={() => onGuess(high ? 0 : 1)}>
        <span><i>{high ? '↑' : '↓'}</i><b>{high ? 'Higher' : 'Lower'}<small>Next {high ? '>' : '<'} {ranks[current]}</small></b></span>
        <span><strong>{next(high).toFixed(2)}×</strong><small>{(probability(high) * 100).toFixed(1)}%</small></span>
      </button>)}
    </section>
    {active && <ActionButton type="button" disabled={busy || (!pending && !draws.length)} onClick={pending ? retry : cashout}>
      {pending ? 'Retry settlement' : 'Cash out · ' + (Number(amount) * multiplier).toFixed(2)}
    </ActionButton>}
    <p className="hilo-foot">Maximum bet {currency} 20,000</p>
  </div>
}
