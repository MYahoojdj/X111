import { useEffect, useRef, useState } from 'react'
import { TowerScene, type TowerFx, type TowerFxKind } from '../legacy/game-scenes/dragon-tower/tower-scene'
import { newRequestKey, playerPost } from '../lib/api/player'
import './dragon-tower-game.css'

type Difficulty = 'easy' | 'medium' | 'hard' | 'expert' | 'master'
type Phase = 'idle' | 'playing' | 'lost' | 'cashed'
const ROWS = 9
const PRESETS = [100, 500, 1000, 5000]
const config: Record<Difficulty, { tiles: number; safe: number; mult: number }> = {
  easy: { tiles: 4, safe: 3, mult: 1.32 }, medium: { tiles: 3, safe: 2, mult: 1.48 },
  hard: { tiles: 2, safe: 1, mult: 1.98 }, expert: { tiles: 3, safe: 1, mult: 2.97 }, master: { tiles: 4, safe: 1, mult: 3.96 },
}
type StartResult = { roundId: string; seedHash: string; newBalance: number | string }
type RevealResult = { result: 'safe' | 'dragon' | 'won'; row: number; tileIndex?: number; rowsCleared: number; multiplier?: number; newBalance?: number | string; layout?: number[][] }
type CashoutResult = { multiplier: number; payout: number | string; newBalance: number | string; layout: number[][] }
const mult = (difficulty: Difficulty, rows: number) => Number((config[difficulty].mult ** rows).toFixed(2))
const money = (value: number) => value.toLocaleString('en-PK', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

export function DragonTowerGame({ token, onBalance, onAction, onResult }: {
  token: string; onBalance: () => Promise<void>; onAction: () => void; onResult: (won: boolean) => void
}) {
  const [scale, setScale] = useState(() => Math.min(1, window.innerWidth / 720))
  const [difficulty, setDifficulty] = useState<Difficulty>('easy')
  const [amount, setAmount] = useState('500')
  const [phase, setPhase] = useState<Phase>('idle')
  const [rows, setRows] = useState(0)
  const [picks, setPicks] = useState<number[]>([])
  const [layout, setLayout] = useState<number[][] | null>(null)
  const [hit, setHit] = useState<{ row: number; tile: number } | null>(null)
  const [seed, setSeed] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [fx, setFx] = useState<TowerFx>(null)
  const fxSeq = useRef(0)
  const roundId = useRef<string | null>(null)
  const cfg = config[difficulty]
  const current = mult(difficulty, rows)
  const next = mult(difficulty, Math.min(rows + 1, ROWS))
  const bump = (kind: TowerFxKind, row: number) => setFx({ kind, row, seq: ++fxSeq.current })
  useEffect(() => {
    const resize = () => setScale(Math.min(1, window.innerWidth / 720))
    window.addEventListener('resize', resize)
    return () => window.removeEventListener('resize', resize)
  }, [])

  async function start() {
    if (busy || phase === 'playing') return
    const stake = Number(amount)
    if (!Number.isFinite(stake) || stake < 10 || stake > 20000) { setError('Bet must be between PKR 10 and PKR 20,000.'); return }
    onAction(); setBusy(true); setError('')
    try {
      const data = await playerPost<StartResult>('/games/dragon-tower', token, { amount: stake, difficulty }, newRequestKey())
      roundId.current = data.roundId; setSeed(data.seedHash); setRows(0); setPicks([]); setLayout(null); setHit(null); setPhase('playing')
      void onBalance().catch(() => {})
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Unable to start round.') }
    finally { setBusy(false) }
  }
  async function reveal(row: number, tile: number) {
    if (busy || phase !== 'playing' || row !== rows || !roundId.current) return
    onAction(); setBusy(true); setError('')
    try {
      const data = await playerPost<RevealResult>('/games/dragon-tower/reveal', token, { roundId: roundId.current, tileIndex: tile })
      setPicks(old => { const nextPicks = [...old]; nextPicks[row] = tile; return nextPicks })
      if (data.result === 'safe') { setRows(data.rowsCleared); bump('pick', row) }
      else if (data.result === 'dragon') {
        roundId.current = null; setRows(data.rowsCleared); setLayout(data.layout ?? null); setHit({ row: data.row, tile: data.tileIndex ?? tile }); setPhase('lost'); bump('lose', data.row); onResult(false); void onBalance().catch(() => {})
      } else {
        roundId.current = null; setRows(data.rowsCleared); setLayout(data.layout ?? null); setPhase('cashed'); bump('win', row); onResult(true); void onBalance().catch(() => {})
      }
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Unable to reveal tile.') }
    finally { setBusy(false) }
  }
  async function cashout() {
    if (busy || phase !== 'playing' || rows < 1 || !roundId.current) return
    onAction(); setBusy(true); setError('')
    try {
      const data = await playerPost<CashoutResult>('/games/dragon-tower/cashout', token, { roundId: roundId.current })
      roundId.current = null; setLayout(data.layout); setPhase('cashed'); bump('win', rows - 1); onResult(true); void onBalance().catch(() => {})
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Unable to cash out.') }
    finally { setBusy(false) }
  }
  function reset() { roundId.current = null; setPhase('idle'); setRows(0); setPicks([]); setLayout(null); setHit(null); setSeed(''); setError('') }
  return <div className="dragon-tower-frame" style={{ '--tower-scale': scale } as React.CSSProperties}>
    <main className="dragon-tower-canvas">
      <section className="dragon-tower-stage">
        <TowerScene phase={phase} fx={fx} />
        <div className="tower-hud">
          <div className="tower-recent"><i /> <span>Recent</span><b className="good">1.32×</b><b className="bad">0.00×</b><b className="good">3.49×</b><b className="bad">0.00×</b></div>
        </div>
        <div className="tower-heading"><small>{phase === 'playing' ? 'Current multiplier' : phase === 'lost' ? 'Burned!' : phase === 'cashed' ? 'Cashed out' : 'Multiplier'}</small>
          <strong>{current.toFixed(2)}<em>×</em></strong><span>{phase === 'playing' ? `Next: ${next.toFixed(2)}×` : phase === 'lost' ? 'Dragon found' : phase === 'cashed' ? 'Round complete' : 'Pick difficulty & bet, then press Bet'}</span></div>
        <div className="tower-board">
          {Array.from({ length: ROWS }, (_, index) => ROWS - 1 - index).map(row => {
            const active = phase === 'playing' && row === rows
            return <div className={'tower-row ' + (active ? 'active' : '')} key={row}>
              <small>{mult(difficulty, row + 1).toFixed(2)}×</small><div>
                {Array.from({ length: cfg.tiles }, (_, tile) => {
                  const picked = picks[row] === tile
                  const safe = layout?.[row]?.includes(tile) ?? false
                  const dragon = Boolean(layout) && !safe
                  const isHit = hit?.row === row && hit.tile === tile
                  const cls = isHit ? 'hit' : picked ? 'safe' : safe ? 'egg' : dragon ? 'dragon' : active ? 'selectable' : ''
                  return <button key={tile} className={cls} type="button" aria-label={`Row ${row + 1}, tile ${tile + 1}`} disabled={!active || busy} onClick={() => void reveal(row, tile)}>
                    {picked || safe ? '✦' : dragon ? '◈' : active ? '?' : '◆'}
                  </button>
                })}
              </div>
            </div>
          })}
        </div>
        {phase !== 'playing' && phase !== 'idle' && <div className={'tower-result ' + phase}>{phase === 'lost' ? 'DRAGON!' : `${current.toFixed(2)}×`}</div>}
        <div className="tower-footer"><span>{seed ? `Fair · #${seed.slice(0, 8).toUpperCase()}` : `${difficulty} · ${cfg.safe}/${cfg.tiles} safe`}</span><span>Row {Math.min(rows + (phase === 'playing' ? 1 : 0), ROWS)}/{ROWS}</span></div>
      </section>
      <aside className="tower-controls">
        <div className="tower-difficulty"><div><span>Difficulty</span><b>{difficulty}</b></div><nav>{(['easy','medium','hard','expert','master'] as Difficulty[]).map(d => <button type="button" key={d} disabled={phase === 'playing' || busy} className={difficulty === d ? 'selected' : ''} onClick={() => setDifficulty(d)}>{d.slice(0, 3)}</button>)}</nav></div>
        <div className="tower-bet"><label htmlFor="tower-amount">Bet amount <span>PKR</span></label><div className="tower-amount-row"><input id="tower-amount" type="number" min="10" max="20000" value={amount} disabled={phase === 'playing' || busy} onChange={e => setAmount(e.target.value)} />
          <button type="button" disabled={phase === 'playing' || busy} onClick={() => setAmount(String(Math.max(10, Math.round(Number(amount) / 2))))}>½</button><button type="button" disabled={phase === 'playing' || busy} onClick={() => setAmount(String(Math.min(20000, Math.round(Number(amount) * 2))))}>2×</button></div>
          <div className="tower-presets">{PRESETS.map(n => <button type="button" key={n} disabled={phase === 'playing' || busy} className={Number(amount) === n ? 'selected' : ''} onClick={() => setAmount(String(n))}>{n >= 1000 ? n / 1000 + 'k' : n}</button>)}</div>
        </div>
        <div className="tower-stats"><div><small>Row</small><b>{rows}/{ROWS}</b></div><div><small>Next</small><b>{next.toFixed(2)}×</b></div><div><small>Profit</small><b>+{money(Math.max(0, Number(amount) * current - Number(amount)))}</b></div></div>
        {error && <p className="tower-error" role="alert">{error}</p>}
        <button type="button" className={'tower-action ' + (phase === 'playing' && rows > 0 ? 'cashout' : '')} disabled={busy || (phase === 'playing' && rows === 0)} onClick={() => phase === 'playing' ? void cashout() : phase === 'idle' ? void start() : reset()}>
          {busy ? 'Processing…' : phase === 'playing' ? rows > 0 ? `Cash out PKR ${money(Number(amount) * current)}` : 'Pick a tile to climb' : phase === 'idle' ? `Bet PKR ${money(Number(amount) || 0)}` : 'New round'}
        </button>
      </aside>
    </main>
  </div>
}
