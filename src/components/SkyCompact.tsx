import { useState, type Dispatch, type SetStateAction } from 'react'
import { ChevronDown, Minus, Plus } from 'lucide-react'
import { NumberField } from '../legacy/game-scenes/skyrise/bet-card'
import type { BetCardState, BetId, LiveBet, PlayerBet, RoundPhase } from '../legacy/game-scenes/skyrise/types'
import './sky-compact.css'

const clampAmount = (n: number) => Math.min(20000, Math.max(10, Math.round((Number.isFinite(n) ? n : 10) * 100) / 100))
const format = (n: number) => n.toLocaleString('en-PK', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

function SkySwitch({ label, checked, disabled, onChange }: {
  label: string; checked: boolean; disabled?: boolean; onChange: (checked: boolean) => void
}) {
  return <button type="button" className="sky-switch" role="switch" aria-label={label}
    aria-checked={checked} disabled={disabled} onClick={() => onChange(!checked)}><span /></button>
}

export function SkyHistory({ history }: { history: number[] }) {
  const result = (n: number, i: number) => <span className="sky-result" data-tier={n >= 10 ? 'high' : n >= 2 ? 'mid' : 'low'} key={i}>{n.toFixed(2)}×</span>
  return <div className="sky-compact-history" aria-label="Recent rounds">
    <div>{history.length ? history.slice(0, 7).map(result) : <small>Recent rounds</small>}</div>
    <details><summary aria-label="Show round history"><ChevronDown size={16} /></summary>
      <section><strong>Recent rounds</strong><div>{history.length ? history.map(result) : <small>No rounds yet.</small>}</div></section>
    </details>
  </div>
}

export function SkyBetControls({ id, state, setState, phase, multiplier, onPlace, onCancel, onCashout, onToggle }: {
  id: BetId; state: BetCardState; setState: Dispatch<SetStateAction<BetCardState>>
  phase: RoundPhase; multiplier: number; onPlace: () => void; onCancel: () => void; onCashout: () => void; onToggle?: () => void
}) {
  const patch = (p: Partial<BetCardState>) => setState(s => ({ ...s, ...p }))
  const amount = (n: number) => patch({ amount: clampAmount(n) })
  const disabled = state.status !== 'idle'
  const action = state.status === 'inflight' ? 'cashout' : state.status === 'queued' ? 'cancel' : 'bet'
  const finished = state.status === 'cashed' || state.status === 'lost'
  const label = state.status === 'cashed' ? 'Cashed at ' + state.cashedAt?.toFixed(2) + '×'
    : state.status === 'lost' ? 'Flew Away' : action === 'cashout' ? 'Cash Out' : action === 'cancel' ? 'Cancel' : phase === 'betting' ? 'Bet' : 'Next Round'
  return <section className="sky-compact-card" aria-label={'Bet ' + id}>
    <div className="sky-card-tabs">
      <div>{[false, true].map(auto => <button key={String(auto)} aria-pressed={state.showAuto === auto} onClick={() => patch({ showAuto: auto })}>{auto ? 'Auto' : 'Bet'}</button>)}</div>
      {onToggle && <button className="sky-card-toggle" onClick={onToggle} aria-label={id === 'A' ? 'Add second bet' : 'Remove second bet'}>{id === 'A' ? <Plus size={14} /> : <Minus size={14} />}</button>}
    </div>
    <div className="sky-card-controls">
      <div className="sky-card-amounts">
        <div className="sky-amount-stepper">
          <button disabled={disabled} onClick={() => amount(state.amount / 2)} aria-label="Halve bet"><Minus size={14} /></button>
          <NumberField ariaLabel="Bet amount" value={state.amount} disabled={disabled} onInput={n => patch({ amount: n })} onCommit={amount} className="sky-amount-input" />
          <button disabled={disabled} onClick={() => amount(state.amount * 2)} aria-label="Double bet"><Plus size={14} /></button>
        </div>
        <div className="sky-presets">{[100, 200, 500, 1000].map(n => <button key={n} disabled={disabled} aria-pressed={state.amount === n} onClick={() => amount(n)}>{n === 1000 ? '1K' : n}</button>)}</div>
      </div>
      <button className="sky-place" data-action={finished ? 'finished' : action} disabled={finished || (action === 'cashout' && phase !== 'flight')}
        onClick={action === 'cashout' ? onCashout : action === 'cancel' ? onCancel : onPlace}>
        <span>{label}</span><strong>{format(state.status === 'cashed' ? state.amount * (state.cashedAt ?? 1) : action === 'cashout' ? state.amount * multiplier : state.amount)}</strong>
      </button>
    </div>
    {state.showAuto && <div className="sky-auto-options">
      <div className="sky-auto-row"><span>Auto bet</span>
        <SkySwitch label="Auto bet" checked={state.autoBet} onChange={autoBet => patch({ autoBet })} /></div>
      <div className="sky-auto-row"><span>Auto cash out</span>
        <SkySwitch label="Auto cash out" checked={state.autoCashout} disabled={disabled} onChange={autoCashout => patch({ autoCashout })} />
        {state.autoCashout && <>
          <NumberField ariaLabel="Auto cash out multiplier" value={state.autoCashoutTarget} disabled={disabled}
            onInput={n => patch({ autoCashoutTarget: n })} onCommit={n => patch({ autoCashoutTarget: Math.min(100, Math.max(1.5, n)) })} className="sky-auto-input" />
          <button className="sky-auto-clear" aria-label="Turn off auto cash out" disabled={disabled} onClick={() => patch({ autoCashout: false })}>×</button>
        </>}
      </div>
      {state.autoBet && <>
        <div className="sky-auto-row"><span>Stop after wins</span><SkySwitch label="Stop after wins" checked={state.stopOnWinStreak} onChange={stopOnWinStreak => patch({ stopOnWinStreak })} /></div>
        {state.stopOnWinStreak && <input aria-label="Win streak limit" type="number" min={1} value={state.winStreakLimit} onChange={e => patch({ winStreakLimit: Math.max(1, Number(e.target.value)) })} />}
        <div className="sky-auto-row"><span>Stop after losses</span><SkySwitch label="Stop after losses" checked={state.stopOnLossStreak} onChange={stopOnLossStreak => patch({ stopOnLossStreak })} /></div>
        {state.stopOnLossStreak && <input aria-label="Loss streak limit" type="number" min={1} value={state.lossStreakLimit} onChange={e => patch({ lossStreakLimit: Math.max(1, Number(e.target.value)) })} />}
      </>}
    </div>}
  </section>
}

export function SkyCompactBets({ bets, playerBets }: { bets: LiveBet[]; playerBets: PlayerBet[] }) {
  const [tab, setTab] = useState('All bets')
  const rows = tab === 'My bets' ? playerBets : tab === 'Top' ? [...bets, ...playerBets].filter(b => b.cashedAt != null).sort((a, b) => b.amount * (b.cashedAt ?? 0) - a.amount * (a.cashedAt ?? 0)).slice(0, 10) : [...playerBets, ...bets]
  return <section className="sky-compact-bets">
    <div className="sky-bets-tabs">{['All bets', 'My bets', 'Top'].map(t => <button key={t} aria-pressed={tab === t} onClick={() => setTab(t)}>{t}</button>)}</div>
    <div className="sky-bets-title"><span>{tab === 'Top' ? 'Top cash outs' : tab}</span><strong>{rows.length}</strong></div>
    {tab !== 'My bets' && <small className="sky-simulation-label">Includes simulated players</small>}
    {rows.length ? <table><thead><tr><th>Player</th><th>Bet</th><th>×</th><th>Paid</th></tr></thead>
      <tbody>{rows.map(b => <tr key={b.id} data-cashed={b.cashedAt != null}><td>{b.name}</td><td>{b.amount.toLocaleString('en-PK')}</td><td>{b.cashedAt != null ? b.cashedAt.toFixed(2) + '×' : '—'}</td><td>{b.cashedAt != null ? format(b.amount * b.cashedAt) : '—'}</td></tr>)}</tbody>
    </table> : <p>No bets to show.</p>}
  </section>
}
