import { useEffect, useState } from 'react'
import { newRequestKey, playerPost } from '../lib/api/player'
import './rift-runner-game.css'

type Mode = 'safe' | 'boost' | 'hyper'
const routes: Record<Mode, { mult: number; gates: number; risk: string; color: string }> = {
  safe: { mult: 1.72, gates: 3, risk: 'low', color: '#24d7d0' },
  boost: { mult: 2.94, gates: 5, risk: 'medium', color: '#728bff' },
  hyper: { mult: 7.84, gates: 8, risk: 'high', color: '#ff4f91' },
}
type Receipt = { outcome: Record<string, unknown>; won: boolean; newBalance: number | string }
const fmt = (n: number) => n.toLocaleString('en-PK', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

export function RiftRunnerGame({ initialBalance, token, onBalance, onAction, onResult }: {
  initialBalance: number; token: string; onBalance: () => Promise<void>; onAction: () => void; onResult: (won: boolean) => void
}) {
  const [scale, setScale] = useState(() => Math.min(1, window.innerWidth / 720))
  const [balance, setBalance] = useState(initialBalance)
  const [amount, setAmount] = useState('100')
  const [mode, setMode] = useState<Mode>('boost')
  const [busy, setBusy] = useState(false)
  const [receipt, setReceipt] = useState<Receipt | null>(null)
  const [error, setError] = useState('')
  useEffect(() => setBalance(initialBalance), [initialBalance])
  useEffect(() => { const resize = () => setScale(Math.min(1, window.innerWidth / 720)); window.addEventListener('resize', resize); return () => window.removeEventListener('resize', resize) }, [])
  async function launch(e: React.FormEvent) {
    e.preventDefault(); if (busy) return
    const stake = Number(amount)
    if (!Number.isFinite(stake) || stake < 10 || stake > 20000 || stake > balance) { setError(stake > balance ? 'Insufficient balance.' : 'Bet must be between PKR 10 and PKR 20,000.'); return }
    onAction(); setBusy(true); setError(''); setReceipt(null)
    try {
      const data = await playerPost<Receipt>('/games/bet', token, { gameType: 'rift-runner', amount: stake, choice: { mode } }, newRequestKey())
      setReceipt(data); setBalance(Number(data.newBalance)); onResult(data.won); void onBalance().catch(() => {})
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Unable to launch Rift Runner.') }
    finally { setBusy(false) }
  }
  const route = routes[mode]
  return <div className="rift-room-host" style={{ '--rift-scale': scale } as React.CSSProperties}>
    <main className="rift-room">
      <section className="rift-scene">
        <header><div><small>◉ RIFT RUNNER</small><h1>{receipt ? receipt.won ? 'Route cleared' : 'Run ended' : 'Set your course'}</h1><p>{busy ? 'Launching through the rift…' : 'Choose a route, then launch the run.'}</p></div><div className="rift-target"><small>Target</small><b>{route.mult.toFixed(2)}×</b></div></header>
        <div className="rift-flight" style={{ '--rift-color': route.color } as React.CSSProperties}>
          {Array.from({ length: 4 }, (_, i) => <i className={busy ? 'rift-ring active' : 'rift-ring'} key={i} style={{ width: 220 + i * 96, height: 116 + i * 84, animationDelay: `${i * 120}ms` }} />)}
          <img className={busy ? 'rift-ship flying' : 'rift-ship'} src="/games/nex11/rift-runner-v2.webp" alt="" />
          {receipt && typeof receipt.outcome.progress === 'number' && <div className="rift-progress"><i style={{ width: `${Number(receipt.outcome.progress)}%` }} /></div>}
        </div>
      </section>
      <form className="rift-controls" onSubmit={launch}>
        <fieldset disabled={busy}><legend>Choose a route</legend>{(Object.keys(routes) as Mode[]).map(key => <button type="button" aria-pressed={mode === key} className={mode === key ? 'selected' : ''} key={key} onClick={() => setMode(key)}>
          <span><b>{key}</b><small>{routes[key].gates} gates · {routes[key].risk} risk</small></span><strong style={{ color: routes[key].color }}>{routes[key].mult.toFixed(2)}×</strong>
        </button>)}</fieldset>
        <section className="rift-bets"><label htmlFor="rift-amount">Bet amount <small>Balance · PKR {fmt(balance)}</small></label>
          <input id="rift-amount" aria-label="Bet amount" type="number" min="10" max="20000" value={amount} disabled={busy} onChange={e => setAmount(e.target.value)} />
          <div>{[100,500,1000,5000].map(v => <button type="button" key={v} disabled={busy} onClick={() => setAmount(String(v))}>{v >= 1000 ? `${v / 1000}k` : v}</button>)}</div>
          <aside><button type="button" disabled={busy} onClick={() => setAmount(String(Math.max(10, Math.floor(Number(amount) / 2))))}>½</button><button type="button" disabled={busy} onClick={() => setAmount(String(Math.min(20000, Math.floor(Number(amount) * 2))))}>2×</button></aside>
        </section>
        {error && <p className="rift-error" role="alert">{error}</p>}
        <button className="rift-launch" disabled={busy}>{busy ? 'Launching…' : `Launch ${mode}`}</button>
      </form>
    </main>
  </div>
}
