import type { FormEvent, RefObject } from 'react'
import { ActionButton, GlassPanel, SegmentedToggle, StatTiles } from '../legacy/game-scenes/_shared/panel-ui'

export function CoinControls({ amount, setAmount, pick, setPick, busy, auto, toggleAuto, onSubmit, formRef }: {
  amount: string; setAmount: (v: string) => void; pick: string; setPick: (v: string) => void
  busy: boolean; auto: boolean; toggleAuto: () => void; onSubmit: (e: FormEvent) => void
  formRef: RefObject<HTMLFormElement | null>
}) {
  const locked = busy || auto
  const scaled = (factor: number) => setAmount(String(Math.min(20000, Math.max(10, Math.round(Number(amount) * factor * 100) / 100 || 10))))
  const glyph = (heads: boolean) => <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor">
    <path d={heads ? 'M3 18 L5 7 L9 12 L12 5 L15 12 L19 7 L21 18 Z M3 19 H21 V21 H3 Z' : 'M12 3 L13.6 10 L21 9 L15.5 13 L21 17 L13.6 16 L12 23 L10.4 16 L3 17 L8.5 13 L3 9 L10.4 10 Z'} />
  </svg>
  return <form ref={formRef} className="coin-controls" onSubmit={onSubmit}>
    <GlassPanel>
      <div className="mb-3 text-[12px] uppercase tracking-[2px] text-white/45">Your Pick</div>
      <SegmentedToggle value={pick} onChange={setPick} disabled={locked} options={[
        { id: 'heads', label: <>{glyph(true)} Heads</> }, { id: 'tails', label: <>{glyph(false)} Tails</> },
      ]} />
    </GlassPanel>
    <GlassPanel>
      <div className="mb-3 text-[12px] uppercase tracking-[2px] text-white/45">Bet Amount</div>
      <div className="grid grid-cols-4 gap-2">{[100, 500, 1000, 5000].map(n =>
        <button type="button" key={n} disabled={locked} onClick={() => setAmount(String(n))}
          className={`min-h-[44px] rounded-full border py-2 font-bp-mono text-[17px] font-bold ${Number(amount) === n
            ? 'border-bp-accent/60 bg-bp-accent/25 text-white' : 'border-white/[0.06] bg-black/25 text-white/75'}`}>
          {n >= 1000 ? n / 1000 + 'k' : n}
        </button>)}</div>
      <div className="mt-3 flex gap-2">
        <div className="relative min-w-0 flex-1">
          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[13px] text-white/40">PKR</span>
          <input aria-label="Bet amount" type="number" min="10" max="20000" step="0.01" required disabled={locked}
            value={amount} onChange={e => setAmount(e.target.value)}
            className="w-full rounded-full border border-white/[0.07] bg-black/35 py-3.5 pl-12 pr-3 font-bp-mono text-[17px] font-bold text-white" />
        </div>
        {[['½', 0.5], ['2×', 2]].map(([label, factor]) => <button type="button" key={label}
          disabled={locked} onClick={() => scaled(Number(factor))}
          className="min-w-[48px] rounded-full border border-white/[0.07] bg-black/35 px-2 font-bp-mono text-[18px] font-bold text-white/85">{label}</button>)}
      </div>
    </GlassPanel>
    <StatTiles items={[{ label: 'Win chance', value: '50%' }, { label: 'Multiplier', value: '1.96×', accent: true },
      { label: 'Profit', value: '+' + ((Number(amount) || 0) * 0.96).toFixed(2) }]} />
    <div className="flex gap-2.5">
      <ActionButton type="submit" disabled={busy || auto}> {busy ? 'Flipping…' : 'Flip Coin'} </ActionButton>
      <button type="button" onClick={toggleAuto} disabled={busy && !auto}
        className={`min-w-[72px] rounded-full border px-3 font-bp-ui text-[13px] font-black uppercase tracking-wider ${auto
          ? 'border-bp-accent/60 bg-bp-accent/20 text-bp-accent' : 'border-white/[0.08] bg-white/[0.04] text-white/55'}`}>
        {auto ? 'Stop' : 'Auto'}
      </button>
    </div>
  </form>
}
