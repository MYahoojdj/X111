import type { CSSProperties, FormEvent } from 'react'
import { BetAmountControl } from './BetAmountControl'
import { ActionButton } from '../legacy/game-scenes/_shared/panel-ui'
import './jhandi-munda-room.css'

const choices = [
  { id:'heart', label:'Heart', face:'♥', color:'#ef4444' },
  { id:'spade', label:'Spade', face:'♠', color:'#f1f5f9' },
  { id:'diamond', label:'Diamond', face:'◆', color:'#ef4444' },
  { id:'club', label:'Club', face:'♣', color:'#f1f5f9' },
  { id:'anchor', label:'Flag', face:'⚑', color:'#22c55e' },
  { id:'crown', label:'Crown', face:'♛', color:'#eab308' },
]
const symbol = (id: string) => choices.find(item => item.id === id) ?? choices[0]

export function JhandiMundaRoom({ amount, setAmount, currency, choice, setChoice, result, busy, error, onSubmit }: {
  amount: string; setAmount: (value: string) => void; currency: string; choice: string; setChoice: (value: string) => void
  result: Record<string, unknown> | null; busy: boolean; error: string; onSubmit: (event: FormEvent) => void
}) {
  const outcome = result?.outcome && typeof result.outcome === 'object' ? result.outcome as Record<string, unknown> : result ?? {}
  const dice = Array.isArray(outcome.dice) ? outcome.dice.map(String) : choices.map(item => item.id)
  const matches = Number(outcome.matches ?? 0)
  return <main className="jm-room">
    <section className="jm-main">
      <div className="jm-dice-board" aria-label="Six Jhandi Munda dice">
        <div className="jm-dice-grid">{dice.slice(0,6).map((id,index) => <div key={index} className={'jm-die ' + (busy ? 'rolling' : '') + (result && id === String(outcome.symbol) ? ' matched' : '')} style={{'--die-color':symbol(id).color,'--die-delay':`${index*55}ms`} as CSSProperties}>
          <span>{symbol(id).face}</span>
        </div>)}</div>
      </div>
      <section className="jm-paytable" aria-label="Payout by matches">
        <div>{[1,2,3,4,5,6].map(count => <div key={count} className={result && matches === count ? 'active' : ''}><small>{count} match{count > 1 ? 'es' : ''}</small><b>{count}×</b></div>)}</div>
        <span>{result ? `${matches} matches · ${Number(result.multiplier ?? outcome.multiplier ?? 0)}×` : 'Pick a symbol and roll all six dice'}</span>
      </section>
      <p className={'jm-status ' + (result ? result.won === true ? 'win' : 'loss' : '')} aria-live="polite">
        {busy ? 'The dice are rolling…' : result ? `${matches} ${matches === 1 ? 'match' : 'matches'} · ${result.won === true ? 'Winning roll' : 'Round complete'}` : 'Pick a symbol and roll all six dice'}
      </p>
    </section>
    <form className="jm-controls" onSubmit={onSubmit}>
      <section className="jm-symbols"><h2>Choose your symbol</h2><div>{choices.map((item,index) => <button type="button" key={item.id} disabled={busy} aria-pressed={choice === item.id} className={choice === item.id ? 'selected' : ''} onClick={() => setChoice(item.id)}>
        <small>{index + 1}</small><b style={{color:item.color}}>{item.face}</b><span>{item.label}</span>
      </button>)}</div></section>
      <BetAmountControl amount={amount} setAmount={setAmount} disabled={busy} currency={currency} />
      {error && <p className="jm-error" role="alert">{error}</p>}
      <ActionButton type="submit" disabled={busy}>{busy ? 'Rolling…' : 'Roll'}</ActionButton>
    </form>
  </main>
}
