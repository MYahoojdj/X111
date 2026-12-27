import { Tile } from '../legacy/game-scenes/_shared/mines-tile'
import { ActionButton, ChipRow, ControlCard, StatTiles } from '../legacy/game-scenes/_shared/panel-ui'
import type { FormEvent } from 'react'

function nextMultiplier(mines: number, count: number) {
  let ratio = 0.95
  for (let i = 0; i <= count; i++) ratio *= (25 - i) / (25 - mines - i)
  return Number.isFinite(ratio) && count < 25 - mines ? ratio : 0
}

export function MinesBoard({ mines, tiles, hit, shownMines, active, busy, pendingSettlement, multiplier, recents, onReveal }: {
  mines: number; tiles: number[]; hit: number | null; shownMines: number[]
  active: boolean; busy: boolean; pendingSettlement?: boolean; multiplier: number; recents: number[]; onReveal: (index: number) => void
}) {
  return <div className="mines-room-board">
    <div className="mines-recent"><i /> <span>Recent</span>
      <div>{recents.length ? recents.map((value, index) => <b key={index} className={value ? 'win' : 'loss'}>{value.toFixed(2)}×</b>) : <small>—</small>}</div>
    </div>
    <div className="mines-readout"><small>{active ? 'Current Multiplier' : 'Multiplier'}</small>
      <strong>{multiplier.toFixed(2)}×</strong>
      <span>{active ? 'Pick a tile' : 'Set bet & mines, then press Bet'}</span></div>
    <div className="mines-room-grid">{Array.from({ length: 25 }, (_, i) => {
      const state = hit === i ? 'mine' : tiles.includes(i) ? 'safe' : shownMines.includes(i) ? 'hidden-revealed-mine' : 'hidden'
      return <Tile key={i} state={state} gemStyle="diamond" disabled={!active || busy || pendingSettlement}
        isJustRevealedMine={hit === i} onClick={() => onReveal(i)} />
    })}</div>
    <div className="mines-board-badge">{tiles.length}/{25 - mines} gems · {mines} mines</div>
  </div>
}

export function MinesControls({ amount, setAmount, mines, setMines, active, busy, pendingSettlement, count, onSubmit, cashout, retrySettlement }: {
  amount: string; setAmount: (v: string) => void; mines: number; setMines: (v: number) => void
  active: boolean; busy: boolean; pendingSettlement?: boolean; count: number
  onSubmit: (e: FormEvent) => void; cashout: () => void; retrySettlement?: () => void
}) {
  const next = nextMultiplier(mines, count)
  const scale = (n: number) => setAmount(String(Math.max(10, Math.min(20000, Math.round(Number(amount) * n * 100) / 100 || 10))))
  return <form className="mines-controls coin-controls" onSubmit={onSubmit}>
    <ControlCard>
      <div className="mb-2 text-[12px] font-bold uppercase tracking-[1.5px] text-white/55">Bet Amount · PKR</div>
      <div className="mb-2 flex gap-2">
        <input aria-label="Bet amount" className="min-w-0 flex-1 rounded-full" type="number" min="10" max="20000" step=".01"
          value={amount} disabled={active || busy} onChange={e => setAmount(e.target.value)} required />
        <button type="button" disabled={active || busy} onClick={() => scale(.5)}>½</button>
        <button type="button" disabled={active || busy} onClick={() => scale(2)}>2×</button>
      </div>
      <ChipRow values={[100,500,1000,5000]} selected={Number(amount)} onSelect={n => setAmount(String(n))} disabled={active || busy} />
    </ControlCard>
    <ControlCard>
      <div className="mb-2 text-[12px] font-bold uppercase tracking-[1.5px] text-white/55">Mines · {mines} on board</div>
      <ChipRow values={[3,5,10,24]} selected={mines} onSelect={setMines} disabled={active || busy} />
    </ControlCard>
    <StatTiles items={[{ label: 'Gems', value: count + '/' + (25 - mines) },
      { label: 'Next', value: next ? next.toFixed(2) + '×' : '—', accent: true },
      { label: 'Profit', value: active && count ? '+' + (Number(amount) * (next - 1)).toFixed(2) : '—' }]} />
    {active ? pendingSettlement
      ? <ActionButton type="button" disabled={busy} onClick={retrySettlement}>Retry settlement</ActionButton>
      : <ActionButton type="button" disabled={busy || !count} onClick={cashout}>Cash out</ActionButton>
      : <ActionButton type="submit" disabled={busy}>Bet</ActionButton>}
  </form>
}
