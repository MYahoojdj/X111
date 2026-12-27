import { Component, lazy, Suspense, useEffect, useState, type ReactNode } from 'react'
import { apiRequest } from '../lib/api/client'
import type { CatalogueGame } from '../lib/api/player'
import { GameArt } from './GameArt'
import { GameDisplay } from './GameDisplay'
import type { ScenePlacement } from '../legacy/game-scenes/tower-crash/tower-scene'

const Coin = lazy(() => import('../legacy/game-scenes/coin-flip/coin-canvas').then(m => ({ default: m.CoinThreeCanvas })))
const Dice = lazy(() => import('../legacy/game-scenes/dice-3d/three-canvas').then(m => ({ default: m.ThreeCanvas })))
const Tower = lazy(() => import('../legacy/game-scenes/dragon-tower/tower-scene').then(m => ({ default: m.TowerScene })))
const Andar = lazy(() => import('../legacy/game-scenes/andar-bahar/ab-scene').then(m => ({ default: m.ABScene })))
const Keno = lazy(() => import('../legacy/game-scenes/keno/keno-scene').then(m => ({ default: m.KenoScene })))
const Warp = lazy(() => import('../legacy/game-scenes/limbo/limbo-warp').then(m => ({ default: m.LimboWarp })))
const Plinko = lazy(() => import('../legacy/game-scenes/plinko/plinko-board').then(m => ({ default: m.PlinkoBoard })))
const Sky = lazy(() => import('../legacy/game-scenes/skyrise/scene').then(m => ({ default: m.StarGridScene })))
const FlightCurve = lazy(() => import('../legacy/game-scenes/skyrise/scene').then(m => ({ default: m.FlightCurve })))
const FlightReadout = lazy(() => import('../legacy/game-scenes/skyrise/scene').then(m => ({ default: m.MultiplierReadout })))
const TowerCrash = lazy(() => import('../legacy/game-scenes/tower-crash/tower-scene').then(m => ({ default: m.TowerCrashScene })))

type StageProps = {
  game: CatalogueGame
  result: Record<string, unknown> | null
  active: boolean
  progress: number
  busy: boolean
  token: string
  rows: number
  risk: string
  target: string
  plinkoDropToken: number
  plinkoRecents: number[]
  plinkoLastMultiplier: number | null
  onPlinkoLanded: () => void
  placements?: ScenePlacement[]
  version?: number
  choice: string
  setChoice: (v: string) => void
  picks: number[]
  togglePick: (n: number, max: number) => void
  children?: ReactNode
}

class SceneBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() { return this.state.failed ? this.props.fallback : this.props.children }
}

export function GameStage({ game, result, active, progress, busy, token, rows, risk, target, plinkoDropToken, plinkoRecents, plinkoLastMultiplier, onPlinkoLanded, placements = [], version = 0, choice, setChoice, picks, togglePick, children }: StageProps) {
  const type = game.gameType
  const outcome = result?.outcome && typeof result.outcome === 'object' ? result.outcome as Record<string, unknown> : result ?? {}
  const won = result?.won === true || result?.win === true || result?.result === 'won' || result?.result === 'cashed' || result?.event === 'collected' || Number(result?.payout) > 0
  const [tables, setTables] = useState<Record<string, Record<string, number[]>>>({})
  const [tableError, setTableError] = useState('')
  const [rollingFace, setRollingFace] = useState(1)
  const [rollingNumber, setRollingNumber] = useState<number | null>(null)
  useEffect(() => {
    if (type !== 'plinko') return
    let mounted = true
    void apiRequest<{ paytables: Record<string, Record<string, number[]>> }>('/games/plinko/config', { sessionToken: token })
      .then(config => {
        if (mounted) {
          setTables(config.paytables)
          setTableError('')
        }
      })
      .catch(error => {
        if (mounted) setTableError(error instanceof Error ? error.message : 'Unable to load Plinko paytables.')
      })
    return () => { mounted = false }
  }, [type, token])
  useEffect(() => {
    if (type !== 'dice' || !busy) return
    const timer = window.setInterval(() => {
      setRollingFace(1 + Math.floor(Math.random() * 6))
      setRollingNumber(Number((Math.random() * 99.99).toFixed(2)))
    }, 40)
    return () => window.clearInterval(timer)
  }, [type, busy])
  const pathValue = result?.path ?? outcome.path
  const path = Array.isArray(pathValue) ? pathValue as ('L' | 'R')[] : null
  const dice = Array.isArray(outcome.dice) ? outcome.dice.map(Number) : []
  const roll = Number(outcome.roll ?? 0)
  const threshold = Number(target)
  const winDistance = choice === 'over' ? roll - threshold : threshold - roll
  const loseDistance = choice === 'over' ? threshold - roll : roll - threshold
  const winZone = choice === 'over' ? 99.99 - threshold : threshold
  const loseZone = choice === 'over' ? threshold : 99.99 - threshold
  const rollProgress = Math.min(1, Math.max(0, (won ? winDistance / winZone : loseDistance / loseZone)))
  const face = busy ? rollingFace : result ? won ? 4 + Math.min(2, Math.floor(rollProgress * 3)) : 3 - Math.min(2, Math.floor(rollProgress * 3)) : 1
  const towerFxRow = result
    ? Number(result.row ?? result.hitRow ?? Number(result.rowsCleared ?? progress) - 1)
    : progress - 1
  let scene: ReactNode = null
  if (type === 'coinflip') scene = <div className="stage-coin"><Coin result={result?.result === 'heads' || result?.result === 'tails' ? result.result : null} flipping={busy} /></div>
  else if (type === 'dice') scene = <div className="stage-dice"><Dice face={face >= 1 && face <= 6 ? face : 1} rolling={busy} /></div>
  else if (type === 'dragon-tower') scene = <Tower phase={result ? won ? 'cashed' : 'lost' : active ? 'playing' : 'idle'}
    fx={result ? { kind: won ? 'win' : 'lose', row: Math.max(0, Math.min(8, towerFxRow)), seq: 100 + Number(result.row ?? result.hitRow ?? result.rowsCleared ?? progress) }
      : progress ? { kind: 'pick', row: progress - 1, seq: progress } : null} />
  else if (type === 'andar-bahar') scene = <Andar phase={result ? won ? 'won' : 'lost' : busy ? 'dealing' : 'idle'} fx={result ? { kind: won ? 'win' : 'lose', seq: 1 } : null} />
  else if (type === 'keno') scene = <Keno phase={result ? 'done' : busy ? 'playing' : 'idle'} fx={result ? { kind: won ? 'win' : 'lose', seq: 1 } : null} />
  else if (type === 'limbo') scene = <Warp phase={result ? won ? 'won' : 'lost' : busy ? 'rolling' : 'idle'} multiplier={Number(outcome.result ?? 1)} />
  else if (type === 'skyrise') {
    const variant = game.slug === 'nexflight' ? 'nexflight' : 'aviator'
    const multiplier = Number(result && Number(result.payout) > 0 ? result.target : result?.crashAt ?? 1)
    const phase = result ? Number(result.payout) > 0 ? 'flight' : 'crash' : 'betting'
    scene = <><Sky phase={phase} multiplier={multiplier} variant={variant} />
      {result && <FlightCurve phase={phase} multiplier={multiplier} crashAt={Number(result.crashAt)}
        width={500} height={340} variant={variant} />}</>
  }
  else if (type === 'tower-crash') scene = <TowerCrash placements={placements} hangingX={0}
    action={version > 1 ? { id: String(version), kind: 'drop', floor: placements.length + 1, x: 0, palette: 'green', safe: true } : null}
    paused={false} crashed={result?.event === 'crashed'} resetKey={0} freeSway hookEmpty={Boolean(result)}
    reducedMotion={false} quality="low" onReady={() => {}} onContact={() => {}} onComplete={() => {}} />
  else if (type === 'plinko') scene = <div className="stage-plinko">
    <Plinko rows={rows} mults={tables[risk]?.[String(rows)] ?? Array.from({ length: rows + 1 }, () => 0)}
      path={path} dropToken={plinkoDropToken} landedBucket={typeof result?.bucket === 'number' ? result.bucket : null}
      onLanded={onPlinkoLanded} />
  </div>
  else if (!['mines','hi-lo','nex-slots','lucky-wheel','neon-vault','jhandi-munda','dragon-tiger','teen-patti','keno','starfall'].includes(type))
    scene = <div className="stage-art"><GameArt game={game} poster /></div>
  return <section className={'game-stage-room stage-' + type}>
    <div className="stage-scene" aria-hidden="true"><SceneBoundary fallback={<div className="stage-art"><GameArt game={game} poster /></div>}>
      <Suspense fallback={null}>{scene}</Suspense></SceneBoundary></div>
    <div className="stage-content">
      {children || (type === 'limbo' ? <strong className="stage-readout">{result ? String(outcome.result) + '×' : '1.00×'}</strong>
        : type === 'skyrise' ? result ? <strong className="stage-readout">{String(Number(result.payout) > 0 ? result.target : result.crashAt)}×</strong>
          : <FlightReadout phase="betting" multiplier={1} crashAt={1} countdown={5} variant={game.slug === 'nexflight' ? 'nexflight' : 'aviator'} />
        : type === 'coinflip' ? <div className="coin-stage-label">
          <strong>{result ? String(result.result).toUpperCase() : busy ? '—— ——' : 'READY'}</strong>
          <small>{busy ? 'Flipping…' : result ? result.won ? 'Winning round' : 'Round complete' : 'Bet on ' + choice}</small>
        </div>
        : type === 'dice' ? <div className={'dice-stage-readout ' + (result ? won ? 'won' : 'lost' : '')}>
          <strong>{(busy ? rollingNumber : result ? Number(outcome.roll) : null)?.toFixed(2) ?? '——.——'}</strong>
          <small>{busy ? 'Rolling…' : result ? won ? 'Winning roll' : 'Roll missed' : `Roll ${choice} ${target}`}</small>
        </div>
        : dice.length ? <div className="stage-dice-faces">{dice.map((n, i) => <span key={i}>{['⚀','⚁','⚂','⚃','⚄','⚅'][n - 1] ?? n}</span>)}</div>
        : type === 'plinko' ? <div className="plinko-stage-hud">
          <div className="plinko-recent-strip"><span>Recent</span>
            <div>{plinkoRecents.length ? plinkoRecents.map((multiplier, index) =>
              <b key={`${index}-${multiplier}`} className={multiplier > 1 ? 'positive' : multiplier < 1 ? 'negative' : ''}>{multiplier}×</b>)
              : <small>No drops yet</small>}</div>
          </div>
          <strong className={plinkoLastMultiplier === null ? '' : plinkoLastMultiplier > 1 ? 'positive' : 'negative'}>
            {plinkoLastMultiplier === null ? '—' : `${plinkoLastMultiplier}×`}
          </strong>
          <small>{busy ? 'Resolving drop…' : active ? 'Ball in play…' : 'Drop the ball'}</small>
        </div>
        : <GameDisplay type={type} outcome={outcome} result={result} choice={choice} setChoice={setChoice}
            picks={picks} togglePick={togglePick} busy={busy} won={won} />)}
      {tableError && type === 'plinko' && <p className="stage-config-error" role="alert">{tableError}</p>}
    </div>
  </section>
}
