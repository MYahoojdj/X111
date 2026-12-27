import { ChipRow, ControlCard } from '../legacy/game-scenes/_shared/panel-ui'

export function BetAmountControl({ amount, setAmount, disabled, currency }: {
  amount: string; setAmount: (v: string) => void; disabled: boolean; currency: string
}) {
  function scale(factor: number) {
    setAmount(String(Math.max(10, Math.min(20000, Math.round(Number(amount) * factor * 100) / 100 || 10))))
  }
  return <ControlCard>
    <div className="mb-2 flex items-center justify-between text-[12px] font-bold uppercase tracking-[1.5px] text-white/55">
      <span>Bet Amount</span><span className="font-bp-mono text-white/35">{currency}</span>
    </div>
    <div className="mb-2 flex gap-2">
      <input aria-label="Bet amount" type="number" min="10" max="20000" step=".01" required disabled={disabled}
        value={amount} onChange={e => setAmount(e.target.value)}
        className="min-w-0 flex-1 rounded-full border-white/[0.07] bg-black/35 font-bp-mono font-bold" />
      <button type="button" className="bet-scale" disabled={disabled} onClick={() => scale(.5)}>½</button>
      <button type="button" className="bet-scale" disabled={disabled} onClick={() => scale(2)}>2×</button>
    </div>
    <ChipRow values={[100, 500, 1000, 5000]} selected={Number(amount)} disabled={disabled} onSelect={n => setAmount(String(n))} />
  </ControlCard>
}
