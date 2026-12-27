import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { newRequestKey, playerPost, type CatalogueGame } from '../lib/api/player'
import type { WalletSummary } from '../lib/api/profile-wallet'
import { playerQueryKeys } from '../lib/player-queries'
import { queryClient } from '../lib/query-client'
import { ColourGame } from './ColourGame'
import { GameStage } from './GameStage'
import { createGameAudio } from '../lib/game-audio'
import type { ScenePlacement } from '../legacy/game-scenes/tower-crash/tower-scene'
import { GameToolbar } from './GameToolbar'
import { CoinControls } from './CoinControls'
import { MinesBoard, MinesControls } from './MinesRoomUI'
import { HiLoBoard, HiLoControls } from './HiLoRoomUI'
import { LuckySevenRoom } from './LuckySevenRoom'
import { LimboRoom } from './LimboRoom'
import { NexSlotsRoom } from './NexSlotsRoom'
import { TowerCrashRoom } from './TowerCrashRoom'
import { AndarBaharRoom } from './AndarBaharRoom'
import { TeenPattiRoom, type TpBets } from './TeenPattiRoom'
import { BetAmountControl } from './BetAmountControl'
import { ActionButton } from '../legacy/game-scenes/_shared/panel-ui'
import { fireGameResultFx } from './game-result-fx'
import { Dice3DGame } from './Dice3DGame'
import { CoinflipGame } from './CoinflipGame'
import { DragonTowerGame } from './DragonTowerGame'
import { RiftRunnerGame } from './RiftRunnerGame'
import { KenoRoom } from './KenoRoom'
import { JhandiMundaRoom } from './JhandiMundaRoom'
import './plinko-room.css'

type Card = { rank: number; suit: number }
type HiLoAction = { direction: 'hi' | 'lo'; card: Card }
type Round = {
  id: string; tiles: number[]; multiplier: number; card?: Card; version?: number; floors?: number
  difficulty?: string; minesCount?: number; placements?: ScenePlacement[]
  simulation?: 'mines' | 'hi-lo' | 'dragon-tower' | 'tower-crash'; stake?: number
  mineSet?: number[]; initialCard?: Card; towerLayout?: number[][]; stakeAmount?: string
  actions?: HiLoAction[]; settlement?: { path: string; body: Record<string, unknown> }
}
type Result = Record<string, unknown>
const towerSettings: Record<string, { tiles: number; safe: number }> = {
  easy: { tiles: 4, safe: 3 }, medium: { tiles: 3, safe: 2 },
  hard: { tiles: 2, safe: 1 }, expert: { tiles: 3, safe: 1 }, master: { tiles: 4, safe: 1 },
}
const fixedTypes = ['dice','limbo','andar-bahar','keno','jhandi-munda','nex-slots','lucky-seven','lucky-wheel','neon-vault','rift-runner','starfall']
const options: Record<string, { label: string; values: string[]; key: string }> = {
  coinflip: { label: 'Choose a side', values: ['heads','tails'], key: 'pick' },
  dice: { label: 'Bet side', values: ['over','under'], key: 'side' },
  'andar-bahar': { label: 'Choose a side', values: ['andar','bahar'], key: 'side' },
  'lucky-seven': { label: 'Choose a side', values: ['under','seven','over'], key: 'side' },
  'lucky-wheel': { label: 'Choose a colour', values: ['red','black','green'], key: 'pick' },
  'jhandi-munda': { label: 'Choose a symbol', values: ['heart','spade','diamond','club','anchor','crown'], key: 'symbol' },
  'rift-runner': { label: 'Mode', values: ['safe','boost','hyper'], key: 'mode' },
}
const actionLabels: Record<string, string> = {
  dice: 'Roll Dice', limbo: 'Bet', 'andar-bahar': 'Place Bet', plinko: 'Drop Ball',
  keno: 'Bet', 'nex-slots': 'Spin', 'lucky-wheel': 'Spin', 'lucky-seven': 'Roll Dice',
  'jhandi-munda': 'Roll Dice', 'teen-patti': 'Place Bet', 'neon-vault': 'Open Vault', starfall: 'Draw Stars',
}
const rank = (n: number) => ({ 0: 'A', 10: 'J', 11: 'Q', 12: 'K' } as Record<number,string>)[n] ?? String(n + 1)
const suit = (n: number) => ['♠','♥','♦','♣'][n] ?? '♠'
function randomInt(max: number) {
  const value = new Uint32Array(1)
  crypto.getRandomValues(value)
  return (value[0] ?? 0) % max
}
function randomCard(): Card {
  return { rank: randomInt(13), suit: randomInt(4) }
}
function randomMineSet(count: number) {
  const tiles = Array.from({ length: 25 }, (_, index) => index)
  for (let index = tiles.length - 1; index > 0; index -= 1) {
    const swap = randomInt(index + 1)
    ;[tiles[index], tiles[swap]] = [tiles[swap], tiles[index]]
  }
  return tiles.slice(0, count)
}
function randomTowerLayout(difficulty: string) {
  const { tiles, safe } = towerSettings[difficulty] ?? towerSettings.easy
  return Array.from({ length: 9 }, () => {
    const row = Array.from({ length: tiles }, (_, index) => index)
    for (let index = row.length - 1; index > 0; index -= 1) {
      const swap = randomInt(index + 1)
      ;[row[index], row[swap]] = [row[swap], row[index]]
    }
    return row.slice(0, safe).sort((left, right) => left - right)
  })
}
function towerMultiplier(difficulty: string, rows: number) {
  const { tiles, safe } = towerSettings[difficulty] ?? towerSettings.easy
  return Number(Math.min(2000, ((tiles / safe) * 0.99) ** rows).toFixed(4))
}
function towerTerminal(difficulty: string, rows: number) {
  const { tiles, safe } = towerSettings[difficulty] ?? towerSettings.easy
  return rows >= 9 || ((tiles / safe) * 0.99) ** rows >= 2000
}
function towerCrashMultiplier(risk: string, floors: number) {
  const safePercent = BigInt(({ easy: 90, normal: 80, hard: 65, extreme: 50 }[risk] ?? 80))
  const calculated = (99n ** BigInt(floors) * 10000n) / safePercent ** BigInt(floors)
  return Number(calculated > 20000000n ? 20000000n : calculated) / 10000
}
function towerCrashTerminal(floors: number) {
  return floors >= 20
}
function minesMultiplier(minesCount: number, safeCount: number) {
  const combination = (n: number, k: number): number => {
    if (k < 0 || k > n) return 0
    const count = Math.min(k, n - k)
    let result = 1
    for (let index = 1; index <= count; index += 1) {
      result = (result * (n - count + index)) / index
    }
    return result
  }
  return safeCount === 0 ? 1
    : Number((0.95 * combination(25, safeCount) / combination(25 - minesCount, safeCount)).toFixed(4))
}
function hiLoMultiplier(probability: number) {
  return probability <= 0 ? 0 : Math.max(1.01, 0.99 / probability)
}
function CardFace({ card }: { card: Card }) {
  return <div className={'playing-card ' + ([1,2].includes(card.suit) ? 'red' : '')}><b>{rank(card.rank)}</b><span>{suit(card.suit)}</span></div>
}
function ResultPanel({ result }: { result: Result }) {
  const fields = ['result','winner','won','multiplier','payout','profit','bucket','rowsCleared','safeCount','roll','total','hits','matches','dragon','tiger']
  const outcome = result.outcome && typeof result.outcome === 'object' ? result.outcome as Result : {}
  const values = { ...outcome, ...result }
  const entries = fields.filter(k => values[k] !== undefined && values[k] !== null && typeof values[k] !== 'object')
  return <section className="result-panel" aria-live="polite"><span className="eyebrow">ROUND RESULT</span>
    <div className="result-items">{entries.map(k => <div key={k}><small>{k.replace(/([A-Z])/g,' $1')}</small><strong>{String(values[k])}</strong></div>)}</div>
  </section>
}
export function GameView({ game, token, currency, onBalance, onBack, userId, balance, onDeposit }: {
  game: CatalogueGame; token: string; currency: string; onBalance: () => Promise<void>; onBack: () => void; userId?: string
  balance?: string; onDeposit: () => void
}) {
  const type = game.gameType
  const storageKey = 'pulse-round:' + (userId || 'player') + ':' + game.slug
  const [round, setRoundState] = useState<Round | null>(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(storageKey) || 'null') as Round | null
      return type === 'dragon-tower' && saved?.simulation !== 'dragon-tower' ? null : saved
    } catch { return null }
  })
  function setRound(r: Round | null) {
    setRoundState(r)
    if (r) sessionStorage.setItem(storageKey, JSON.stringify(r))
    else sessionStorage.removeItem(storageKey)
  }
  const [amount, setAmount] = useState(() => String(round?.stake ?? (type === 'dragon-tower' ? 500 : ['dice','plinko','neon-vault','lucky-seven','limbo','keno','jhandi-munda','nex-slots','tower-crash','andar-bahar'].includes(type) ? 100 : 10)))
  const [choice, setChoice] = useState(options[type]?.values[0] ?? '')
  const [target, setTarget] = useState(type === 'skyrise' ? '2' : type === 'limbo' ? '2' : '50')
  const [mines, setMines] = useState('3')
  const [difficulty, setDifficulty] = useState('easy')
  const [rows, setRows] = useState(type === 'plinko' ? '12' : '8')
  const [risk, setRisk] = useState(type === 'tower-crash' ? 'normal' : type === 'plinko' ? 'medium' : 'low')
  const [picks, setPicks] = useState<number[]>(() => type === 'starfall' ? [0,4,8] : [])
  const [tp, setTp] = useState<Record<string,string>>({ 'player-a': '10', 'pp-a': '0', 'pp-b': '0', 'player-b': '0' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState<Result | null>(null)
  const [plinkoDropToken, setPlinkoDropToken] = useState(0)
  const [plinkoAnimating, setPlinkoAnimating] = useState(false)
  const [plinkoRecents, setPlinkoRecents] = useState<number[]>([])
  const [plinkoAuto, setPlinkoAuto] = useState(false)
  const [plinkoAutoRunning, setPlinkoAutoRunning] = useState(false)
  const [hiloSnapshot, setHiloSnapshot] = useState<{ card: Card; draws: HiLoAction[] } | null>(null)
  const [coinAuto, setCoinAuto] = useState(false)
  const [canvasScale, setCanvasScale] = useState(() => Math.min(1.42, window.innerWidth / 720))
  useEffect(() => {
    if (type !== 'mines' && type !== 'hi-lo' && type !== 'lucky-seven' && type !== 'limbo' && type !== 'plinko') return
    const resize = () => setCanvasScale(Math.min(type === 'plinko' ? 1 : 1.42, window.innerWidth / 720))
    window.addEventListener('resize', resize)
    return () => window.removeEventListener('resize', resize)
  }, [type])
  const [mineSnapshot, setMineSnapshot] = useState<{ tiles: number[]; hit: number | null; mines: number[]; multiplier: number } | null>(null)
  const [mineRecents, setMineRecents] = useState<number[]>([])
  function recordMineSnapshot(snapshot: { tiles: number[]; hit: number | null; mines: number[]; multiplier: number }) {
    setMineSnapshot(snapshot)
    setMineRecents(previous => [snapshot.hit === null ? snapshot.multiplier : 0, ...previous].slice(0, 12))
  }
  const coinForm = useRef<HTMLFormElement>(null)
  const plinkoForm = useRef<HTMLFormElement>(null)
  const plinkoAutoRef = useRef(false)
  const plinkoAutoTimer = useRef<number | null>(null)
  const pending = useRef(new Map<string,string>())
  const audio = useRef<ReturnType<typeof createGameAudio> | null>(null)
  const [muted, setMuted] = useState(() => localStorage.getItem('nex11-muted') === 'true')
  useEffect(() => {
    audio.current = createGameAudio(type)
    return () => { audio.current?.dispose(); audio.current = null }
  }, [type])
  useEffect(() => () => {
    plinkoAutoRef.current = false
    if (plinkoAutoTimer.current !== null) window.clearTimeout(plinkoAutoTimer.current)
  }, [])
  useEffect(() => {
    if (!result || type === 'andar-bahar' || type === 'plinko') return
    const won = result.won === true || result.win === true || result.result === 'won' || result.result === 'cashed' || result.event === 'collected' || Number(result.payout) > 0 || Number(result.terminalPayout) > 0
    audio.current?.result(won)
    if (type === 'dice' || type === 'neon-vault' || type === 'dragon-tower' || type === 'starfall') fireGameResultFx(type, won)
  }, [result, type])
  useEffect(() => {
    if (!coinAuto || busy || !result) return
    const timer = window.setTimeout(() => coinForm.current?.requestSubmit(), 1000)
    return () => clearTimeout(timer)
  }, [coinAuto, busy, result])
  function toggleSound() {
    const next = !muted
    setMuted(next); localStorage.setItem('nex11-muted', String(next))
    window.dispatchEvent(new Event('nex11-sound-settings'))
    if (!next) audio.current?.activate()
  }
  const header = <GameToolbar game={game} token={token} muted={muted} toggleSound={toggleSound} onBack={onBack}
    wide balance={balance} currency={currency} onDeposit={onDeposit} />
  if (type === 'colour-prediction') return <>{header}<div className="colour-room-content"><ColourGame key={userId} token={token} currency={currency} userId={userId} onBack={onBack}
    balance={balance}
    onSettledBalance={newBalance => queryClient.setQueryData<WalletSummary>(playerQueryKeys.wallet, previous => previous ? { ...previous, balance: newBalance } : previous)}
    onResult={won => { audio.current?.result(won); fireGameResultFx('colour-prediction', won) }} /></div></>
  if (game.slug === 'dice-3d') return <>{header}<div className="classic-room-frame dice-3d-frame">
    <Dice3DGame initialBalance={Number((balance ?? '0').replaceAll(',', '')) || 0} token={token} onBalance={onBalance}
      onAction={() => { audio.current?.activate(); audio.current?.action() }}
      onResult={won => { audio.current?.result(won); fireGameResultFx('dice', won) }} />
  </div></>
  if (type === 'coinflip') return <>{header}<div className="classic-room-frame coinflip-frame-host">
    <CoinflipGame token={token} onBalance={onBalance}
      onAction={() => { audio.current?.activate(); audio.current?.action() }}
      onResult={won => { audio.current?.result(won) }} />
  </div></>
  if (type === 'dragon-tower') return <>{header}<div className="classic-room-frame dragon-tower-room-host">
    <DragonTowerGame token={token} onBalance={onBalance}
      onAction={() => { audio.current?.activate(); audio.current?.action() }}
      onResult={won => { audio.current?.result(won); fireGameResultFx('dragon-tower', won) }} />
  </div></>
  if (type === 'rift-runner') return <>{header}<div className="classic-room-frame rift-room-host">
    <RiftRunnerGame initialBalance={Number((balance ?? '0').replaceAll(',', '')) || 0} token={token} onBalance={onBalance}
      onAction={() => { audio.current?.activate(); audio.current?.action() }}
      onResult={won => { audio.current?.result(won) }} />
  </div></>
  if (type === 'keno') return <>{header}<div className="classic-room-frame keno-room-host">
    <KenoRoom amount={amount} setAmount={setAmount} currency={currency} picks={picks} togglePick={togglePick}
      result={result} busy={busy} error={error} onSubmit={e => void play(e)} />
  </div></>
  if (type === 'jhandi-munda') return <>{header}<div className="classic-room-frame jm-room-host">
    <JhandiMundaRoom amount={amount} setAmount={setAmount} currency={currency} choice={choice} setChoice={setChoice}
      result={result} busy={busy} error={error} onSubmit={e => void play(e)} />
  </div></>
  const base = '/games/' + type
  async function post<T>(path: string, body?: object, keyed = true): Promise<T> {
    const signature = path + JSON.stringify(body ?? {})
    const key = pending.current.get(signature) ?? newRequestKey()
    if (keyed) pending.current.set(signature, key)
    const response = await playerPost<T>(path, token, body, keyed ? key : undefined)
    pending.current.delete(signature)
    return response
  }
  async function run(action: () => Promise<void>) {
    if (busy || (type === 'plinko' && plinkoAnimating)) return
    audio.current?.activate()
    audio.current?.action()
    setBusy(true); setError('')
    try { await action() } catch (e) {
      setError(e instanceof Error ? e.message : 'Request failed.')
      setCoinAuto(false)
      if (type === 'plinko') {
        plinkoAutoRef.current = false
        setPlinkoAuto(false)
        setPlinkoAutoRunning(false)
        if (plinkoAutoTimer.current !== null) window.clearTimeout(plinkoAutoTimer.current)
        plinkoAutoTimer.current = null
      }
    }
    finally { setBusy(false) }
  }
async function refreshBalance() {
    try { await onBalance() } catch { /* The round result remains visible if balance refresh fails. */ }
  }
function applySettledBalance(receipt: Result) {
  const newBalance = receipt.newBalance
  if (typeof newBalance !== 'string') return
  queryClient.setQueryData<WalletSummary>(playerQueryKeys.wallet, previous =>
    previous ? { ...previous, balance: newBalance } : previous)
}
async function settleSimulation(activeRound: Round, path: string, body: Record<string, unknown>) {
  const pendingRound = { ...activeRound, settlement: { path, body } }
  setRound(pendingRound)
  const receipt = type === 'tower-crash'
    ? await playerPost<Result>(path, token, body, activeRound.id)
    : await post<Result>(path, body, false)
  if (type === 'mines') {
    const mineSet = Array.isArray(receipt.mineSet) ? receipt.mineSet.map(Number) : activeRound.mineSet ?? []
    const revealed = Array.isArray(receipt.revealedTiles) ? receipt.revealedTiles.map(Number) : activeRound.tiles
    const hit = Number.isInteger(receipt.hit) ? Number(receipt.hit) : null
    recordMineSnapshot({
      tiles: hit === null ? revealed : revealed.filter(tile => tile !== hit),
      hit,
      mines: mineSet,
      multiplier: Number(receipt.multiplier ?? activeRound.multiplier),
    })
  }
  setResult(type === 'tower-crash'
    ? { ...receipt, placements: activeRound.placements ?? [] }
    : receipt)
  setRound(null)
  applySettledBalance(receipt)
}
async function retrySettlement() {
  if (!round?.settlement) return
  await run(() => settleSimulation(round, round.settlement!.path, round.settlement!.body))
}
  function togglePick(n: number, max: number) {
    setPicks(old => old.includes(n) ? old.filter(x => x !== n) : old.length < max ? [...old,n] : type === 'starfall' ? [...old.slice(1),n] : old)
  }
  async function placeTeenPattiBets(bets: TpBets): Promise<Result | null> {
    let receipt: Result | null = null
    await run(async () => {
      receipt = await post<Result>(base, { bets })
      await refreshBalance()
    })
    return receipt
  }
  async function play(e: FormEvent) {
    e.preventDefault()
    await run(async () => {
      setResult(null)
      if (type === 'mines') setMineSnapshot(null)
      const stake = Number(amount)
      if (type === 'mines') {
        const minesCount = Number(mines)
        setRound({
          id: newRequestKey(), tiles: [], multiplier: 1, simulation: 'mines',
          stake, minesCount, mineSet: randomMineSet(minesCount),
        })
        return
      } else if (type === 'hi-lo') {
        setHiloSnapshot(null)
        const initialCard = randomCard()
        setRound({
          id: newRequestKey(), tiles: [], multiplier: 1, simulation: 'hi-lo',
          stake, initialCard, card: initialCard, actions: [],
        })
        return
      } else if (type === 'dragon-tower') {
        setRound({
          id: newRequestKey(), tiles: [], multiplier: 1, simulation: 'dragon-tower',
          stake, stakeAmount: amount, difficulty, towerLayout: randomTowerLayout(difficulty),
        })
        return
      } else if (type === 'coinflip') {
        setResult(await post<Result>(base, { amount: stake, pick: choice }))
      } else if (type === 'plinko') {
        const receipt = await post<Result>(base, { amount: stake, rows: Number(rows), risk })
        setResult(receipt)
        setPlinkoAnimating(true)
        setPlinkoDropToken(value => value + 1)
      } else if (type === 'teen-patti') {
        setResult(await post<Result>(base, { bets: Object.fromEntries(Object.entries(tp).map(([k,v]) => [k, Number(v)])) }))
      } else if (type === 'dragon-tiger') {
        setResult(await post<Result>(base + '/settle', { roundNumber: Math.floor(Date.now() / 1000), bets: { [choice || 'dragon']: stake } }, false))
      } else if (type === 'skyrise') {
        const r = await post<{ roundId: string; crashAt: number }>(base, { bets: [{ amount: stake, autoCashoutAt: Number(target) }] }, false)
        const settled = await post<Result>(base + '/settle', { roundId: r.roundId }, false)
        setResult({ ...settled, crashAt: r.crashAt, target: Number(target) })
      } else if (type === 'tower-crash') {
        setRound({
          id: newRequestKey(), tiles: [], multiplier: 1, floors: 0, placements: [],
          stake, stakeAmount: amount, difficulty: risk, simulation: 'tower-crash',
        })
        return
      } else if (fixedTypes.includes(type)) {
        let selection: Record<string,unknown> = {}
        if (options[type]) selection = { [options[type].key]: choice }
        if (type === 'dice') selection.target = Number(target)
        if (type === 'limbo') selection = { target: Number(target) }
        if (type === 'keno' || type === 'starfall') selection = { picks }
        if (type === 'neon-vault') selection = { vault: Number(choice || 0) }
        const receipt = await post<Result>('/games/bet', { gameType: type, amount: stake, choice: selection })
        setResult(receipt)
        applySettledBalance(receipt)
      } else throw new Error('This game is currently unavailable.')
      if (!fixedTypes.includes(type)) await refreshBalance()
    })
  }
  async function reveal(index: number) {
    if (!round) return
    await run(async () => {
      if (type === 'hi-lo') {
        if (round.simulation === 'hi-lo' && round.card) {
          const direction = index === 0 ? 'hi' : 'lo'
          const nextCard = randomCard()
          const actions: HiLoAction[] = [...(round.actions ?? []), { direction, card: nextCard }]
          const win = direction === 'hi' ? nextCard.rank > round.card.rank : nextCard.rank < round.card.rank
          if (!win) {
            setHiloSnapshot({ card: nextCard, draws: actions })
            await settleSimulation(round, base + '/settle', {
              roundId: round.id, amount: round.stake, initialCard: round.initialCard ?? round.card,
              actions, cashout: false,
            })
            fireGameResultFx('hi-lo', false)
            return
          }
          const favorable = direction === 'hi' ? 12 - round.card.rank : round.card.rank
          const multiplier = Number((round.multiplier * hiLoMultiplier(favorable / 13)).toFixed(4))
          setRound({ ...round, card: nextCard, actions, multiplier })
          fireGameResultFx('hi-lo', true)
          return
        }
        const r = await post<{ nextCard: Card; win: boolean; settled: boolean; multiplier?: number }>(base + '/draw', { roundId: round.id, direction: index === 0 ? 'hi' : 'lo' })
        fireGameResultFx('hi-lo', r.win)
        if (r.settled) {
          setHiloSnapshot({ card: r.nextCard, draws: [...(round.actions ?? []), { direction: index === 0 ? 'hi' : 'lo', card: r.nextCard }] })
          setResult(r); setRound(null)
        }
        else setRound({ ...round, card: r.nextCard, multiplier: r.multiplier ?? 1 })
      } else if (type === 'tower-crash' && round.simulation === 'tower-crash') {
        const nextFloor = (round.floors ?? 0) + 1
        const chance = ({ easy: 90, normal: 80, hard: 65, extreme: 50 }[round.difficulty ?? 'normal'] ?? 80)
        if (Math.random() * 100 >= chance) {
          await settleSimulation(round, base + '/settle', {
            simulation: true, roundId: round.id, amount: round.stakeAmount ?? String(round.stake),
            risk: round.difficulty, floorsPlayed: nextFloor, result: 'lose',
          })
          return
        }
        const placements = [...(round.placements ?? []), {
          floor: nextFloor,
          x: Math.random() * 0.16 - 0.08,
          palette: (['green', 'charcoal', 'yellow', 'red'] as const)[(nextFloor - 1) % 4],
          perfect: Math.random() < 0.2,
        }]
        const updated = {
          ...round, floors: nextFloor, placements,
          multiplier: towerCrashMultiplier(round.difficulty ?? 'normal', nextFloor),
        }
        setRound(updated)
        if (towerCrashTerminal(nextFloor)) {
          await settleSimulation(updated, base + '/settle', {
            simulation: true, roundId: round.id, amount: round.stakeAmount ?? String(round.stake),
            risk: round.difficulty, floorsPlayed: nextFloor, result: 'collect',
          })
        }
        return
      } else if (type === 'tower-crash') {
        const r = await post<Result>(base + '/build', { roundId: round.id, expectedVersion: round.version })
        if (r.phase === 'completed') { setResult(r); setRound(null) }
        else setRound({ ...round, version: Number(r.version), multiplier: Number(r.multiplier), floors: Number(r.floorsCleared), placements: r.placements as ScenePlacement[] })
      } else {
        if (type === 'dragon-tower') {
          if (round.simulation !== 'dragon-tower') throw new Error('Dragon Tower round is invalid. Start a new round.')
          const actions = [...round.tiles, index]
          const layout = round.towerLayout ?? []
          const safe = layout[round.tiles.length]?.includes(index) ?? false
          const rowsCleared = safe ? actions.length : round.tiles.length
          if (!safe || towerTerminal(round.difficulty ?? 'easy', rowsCleared)) {
            await settleSimulation(round, base + '/settle', {
              roundId: round.id, amount: round.stakeAmount ?? round.stake, difficulty: round.difficulty,
              layout, actions,
            })
            return
          }
          setRound({ ...round, tiles: actions, multiplier: towerMultiplier(round.difficulty ?? 'easy', rowsCleared) })
          return
        }
        else if (type === 'mines' && round.simulation === 'mines') {
          const revealedTiles = [...round.tiles, index]
          const mineSet = round.mineSet ?? []
          const minesCount = round.minesCount ?? Number(mines)
          if (mineSet.includes(index)) {
            await settleSimulation(round, base + '/settle', {
              roundId: round.id, amount: round.stake, minesCount, mineSet, revealedTiles,
            })
            return
          }
          const multiplier = minesMultiplier(minesCount, revealedTiles.length)
          if (revealedTiles.length === 25 - minesCount) {
            await settleSimulation(round, base + '/settle', {
              roundId: round.id, amount: round.stake, minesCount, mineSet, revealedTiles,
            })
            return
          }
          setRound({ ...round, tiles: revealedTiles, multiplier })
          return
        }
        else {
          const r = await post<{ result: string; multiplier?: number; mineSet?: number[] }>(base + '/reveal', { roundId: round.id, tileIndex: index }, type !== 'mines')
          if (r.result === 'safe') setRound({ ...round, tiles: [...round.tiles,index], multiplier: r.multiplier ?? 1 })
          else {
            if (type === 'mines') recordMineSnapshot(r.result === 'won'
              ? { tiles: [...round.tiles, index], hit: null, mines: r.mineSet ?? [], multiplier: r.multiplier ?? 1 }
              : { tiles: round.tiles, hit: index, mines: r.mineSet ?? [], multiplier: 0 })
            setResult(r as Result); setRound(null)
          }
        }
      }
      await refreshBalance()
    })
  }
  async function cashout() {
    if (!round) return
    await run(async () => {
      if (type === 'mines' && round.simulation === 'mines') {
        await settleSimulation(round, base + '/settle', {
          roundId: round.id, amount: round.stake, minesCount: round.minesCount,
          mineSet: round.mineSet ?? [], revealedTiles: round.tiles,
        })
        return
      }
      if (type === 'hi-lo' && round.simulation === 'hi-lo') {
        fireGameResultFx('hi-lo', true)
        if (round.card) setHiloSnapshot({ card: round.card, draws: round.actions ?? [] })
        await settleSimulation(round, base + '/settle', {
          roundId: round.id, amount: round.stake, initialCard: round.initialCard ?? round.card,
          actions: round.actions ?? [], cashout: true,
        })
        return
      }
      if (type === 'dragon-tower') {
        if (round.simulation !== 'dragon-tower') throw new Error('Dragon Tower round is invalid. Start a new round.')
        await settleSimulation(round, base + '/settle', {
          roundId: round.id, amount: round.stakeAmount ?? round.stake, difficulty: round.difficulty,
          layout: round.towerLayout ?? [], actions: round.tiles,
        })
        return
      }
      if (type === 'tower-crash' && round.simulation === 'tower-crash') {
        await settleSimulation(round, base + '/settle', {
          simulation: true, roundId: round.id, amount: round.stakeAmount ?? String(round.stake),
          risk: round.difficulty, floorsPlayed: round.floors, result: 'collect',
        })
        return
      }
      const body = type === 'tower-crash' ? { roundId: round.id, expectedVersion: round.version } : { roundId: round.id }
      const r = await post<Result>(base + (type === 'tower-crash' ? '/collect' : '/cashout'), body, false)
      if (type === 'hi-lo' && round.card) setHiloSnapshot({ card: round.card, draws: round.actions ?? [] })
      if (type === 'mines') recordMineSnapshot({ tiles: round.tiles, hit: null,
        mines: Array.isArray(r.mineSet) ? r.mineSet.map(Number) : [], multiplier: round.multiplier })
      setResult(r)
      setRound(null)
      await refreshBalance()
    })
  }
  function finishPlinkoDrop() {
    setPlinkoAnimating(false)
    if (!result || type !== 'plinko') return
    const won = result.won === true || Number(result.profit) > 0
    const multiplier = Number(result.multiplier)
    if (Number.isFinite(multiplier)) setPlinkoRecents(previous => [multiplier, ...previous].slice(0, 14))
    audio.current?.result(won)
    fireGameResultFx('plinko', won)
    if (plinkoAutoRef.current) {
      const currentBalance = Number(result.newBalance ?? balance ?? '0')
      if (currentBalance >= Number(amount) && Number(amount) >= 10) {
        setPlinkoAutoRunning(true)
        plinkoAutoTimer.current = window.setTimeout(() => {
          plinkoAutoTimer.current = null
          setPlinkoAutoRunning(false)
          if (plinkoAutoRef.current) plinkoForm.current?.requestSubmit()
        }, 800)
      } else {
        plinkoAutoRef.current = false
        setPlinkoAuto(false)
        setPlinkoAutoRunning(false)
      }
    }
  }
  function togglePlinkoAuto() {
    if (plinkoAutoRef.current) {
      plinkoAutoRef.current = false
      setPlinkoAuto(false)
      setPlinkoAutoRunning(false)
      if (plinkoAutoTimer.current !== null) window.clearTimeout(plinkoAutoTimer.current)
      plinkoAutoTimer.current = null
      return
    }
    if (busy || plinkoAnimating || plinkoAutoRunning) return
    plinkoAutoRef.current = true
    setPlinkoAuto(true)
  }
  const isRound = ['mines','hi-lo','dragon-tower','tower-crash'].includes(type)
  const choices = options[type]
  const towerTiles = ({ easy: 4, medium: 3, hard: 2, expert: 3, master: 4 } as Record<string,number>)[round?.difficulty ?? difficulty] ?? 4
  const towerLayout = Array.isArray(result?.layout) ? result.layout as number[][] : null
  const towerHitRow = Number(result?.row ?? result?.hitRow)
  const towerHitTile = Number(result?.tileIndex ?? result?.hitTile)
  const diceWinChance = Math.min(choice === 'over' ? 99 - Number(target) : Number(target), 95)
  const diceMultiplier = diceWinChance > 0 ? (0.99 / (diceWinChance / 100)).toFixed(2) : '—'
  const hiloCard = round?.card ?? hiloSnapshot?.card
  const hiloDraws = round?.actions ?? hiloSnapshot?.draws ?? []
  let controls: ReactNode = null
  if (round && isRound) {
    if (type === 'mines') controls = <div className="mine-grid">{Array.from({ length: 25 }, (_,i) => <button key={i} disabled={busy || round.tiles.includes(i)} onClick={() => void reveal(i)}>{round.tiles.includes(i) ? '◆' : '?'}</button>)}</div>
    if (type === 'hi-lo') controls = <div className="round-center">{round.card && <CardFace card={round.card} />}<div className="inline-row"><button className="secondary" disabled={busy || Boolean(round.settlement)} onClick={() => void reveal(0)}>Higher ↑</button><button className="secondary" disabled={busy || Boolean(round.settlement)} onClick={() => void reveal(1)}>Lower ↓</button></div></div>
    if (type === 'dragon-tower') controls = null
    if (type === 'tower-crash') controls = <div className="round-center"><div className="tower-display">▰<br />▰<br />▰</div><strong>{round.floors ?? 0} floors cleared</strong><button className="secondary" disabled={busy} onClick={() => void reveal(0)}>Build next floor</button></div>
  } else if (result && type === 'teen-patti' && Array.isArray(result.handA) && Array.isArray(result.handB)) {
    controls = <div className="round-center">
      {(['handA','handB'] as const).map((hand, index) => <div className="hand" key={hand}>
        <small>Player {index === 0 ? 'A' : 'B'}</small>
        <div className="inline-row">{(result[hand] as Card[]).map((card,i) => <CardFace card={card} key={i} />)}</div>
      </div>)}
    </div>
  } else if (result && type === 'plinko' && Array.isArray(result.path)) {
    controls = <div className="round-center"><span className="multiplier">{String(result.multiplier)}×</span>
      <div className="inline-row">{result.path.map((direction,i) => <span className="number-ball" key={i}>{direction === 'L' ? '↙' : '↘'}</span>)}</div>
      <p className="subtle">Bucket {String(result.bucket)}</p>
    </div>
  }
  if (type === 'mines') controls = <MinesBoard mines={round?.minesCount ?? Number(mines)}
    tiles={round?.tiles ?? mineSnapshot?.tiles ?? []} hit={mineSnapshot?.hit ?? null}
    shownMines={mineSnapshot?.mines ?? []} active={Boolean(round)} busy={busy}
    pendingSettlement={Boolean(round?.settlement)}
    multiplier={round?.multiplier ?? mineSnapshot?.multiplier ?? 1} recents={mineRecents} onReveal={i => void reveal(i)} />
  if (type === 'hi-lo') controls = <HiLoBoard card={hiloCard} draws={hiloDraws}
    multiplier={round?.multiplier ?? 1} active={Boolean(round)} />
  if (type === 'dragon-tower') controls = <div className="tower-climb-board">
    {Array.from({ length: 9 }, (_, index) => 8 - index).map(row => {
      const activeRow = Boolean(round) && row === round!.tiles.length
      const cleared = Boolean(round) && row < round!.tiles.length
      const picked = round?.tiles[row]
      return <div key={row} className={'tower-climb-row ' + (activeRow ? 'active' : '') + (cleared ? ' cleared' : '')}>
        <small>{towerMultiplier(round?.difficulty ?? difficulty, row + 1).toFixed(2)}×</small>
        <div>{Array.from({ length: towerTiles }, (_, tile) => {
          const revealed = towerLayout !== null
          const safe = towerLayout?.[row]?.includes(tile) ?? false
          const hit = towerHitRow === row && towerHitTile === tile
          const chosen = picked === tile
          const symbol = revealed ? hit ? '🐉' : safe ? '✦' : '·' : chosen ? '✦' : activeRow ? '◆' : '·'
          return <button key={tile} type="button" disabled={!activeRow || busy}
            className={(revealed ? safe ? 'safe ' : hit ? 'hit ' : 'revealed ' : chosen ? 'picked ' : '') + (activeRow ? 'selectable' : '')}
            aria-label={`Row ${row + 1}, tile ${tile + 1}`}
            onClick={() => void reveal(tile)}>{symbol}</button>
        })}</div>
      </div>
    })}
  </div>
  const layout = <div className="game-layout"><section className="game-board">
      <GameStage game={game} result={result} active={Boolean(round) || plinkoAnimating}
        progress={round?.tiles.length ?? 0} busy={busy} token={token} rows={Number(rows)} risk={risk}
        target={target} plinkoDropToken={plinkoDropToken} plinkoRecents={plinkoRecents}
        plinkoLastMultiplier={plinkoRecents[0] ?? null} onPlinkoLanded={finishPlinkoDrop}
        choice={choice} setChoice={value => { setChoice(value); if (type === 'neon-vault') audio.current?.action() }} picks={picks} togglePick={(n,max) => { togglePick(n,max); if (type === 'starfall') audio.current?.action() }}
        placements={round?.placements ?? (result?.placements as ScenePlacement[] | undefined)} version={round?.version}>{controls}</GameStage>
      </section>
      <aside className="panel game-controls">
        {type === 'hi-lo' ? <HiLoControls amount={amount} setAmount={setAmount} currency={currency}
          card={round?.card} multiplier={round?.multiplier ?? 1} draws={round?.actions ?? []}
          active={Boolean(round)} busy={busy} pending={Boolean(round?.settlement)} onSubmit={e => void play(e)}
          onGuess={i => void reveal(i)} cashout={() => void cashout()} retry={() => void retrySettlement()} />
        : type === 'mines' ? <MinesControls amount={amount} setAmount={setAmount}
          mines={round?.minesCount ?? Number(mines)} setMines={n => setMines(String(n))}
          active={Boolean(round)} busy={busy} pendingSettlement={Boolean(round?.settlement)}
          count={round?.tiles.length ?? 0} onSubmit={e => void play(e)}
          cashout={() => void cashout()} retrySettlement={() => void retrySettlement()} />
        : round && isRound ? <><span className="eyebrow">ACTIVE ROUND</span><h2>Multiplier</h2><strong className="multiplier">{round.multiplier}×</strong>
          {round.settlement
            ? <button className="primary" disabled={busy} onClick={() => void retrySettlement()}>Retry settlement</button>
            : <button className="primary" disabled={busy || (type === 'hi-lo' && round.simulation === 'hi-lo' && !round.actions?.length) || (type !== 'hi-lo' && type !== 'tower-crash' && !round.tiles.length) || (type === 'tower-crash' && !round.floors)} onClick={() => void cashout()}>Cash out</button>}
        </>         : type === 'coinflip' ? <CoinControls amount={amount} setAmount={setAmount} pick={choice} setPick={setChoice}
          busy={busy} auto={coinAuto} formRef={coinForm} onSubmit={e => void play(e)}
          toggleAuto={() => {
            if (coinAuto) setCoinAuto(false)
            else { setCoinAuto(true); coinForm.current?.requestSubmit() }
          }} /> : type === 'plinko' ? <form ref={plinkoForm} className="stack-form plinko-controls" onSubmit={e => void play(e)}>
          <section className="plinko-choice"><span>Risk</span><div>{['low','medium','high'].map(v => <button type="button" key={v} disabled={busy || plinkoAnimating || plinkoAuto} className={risk === v ? 'selected' : ''} onClick={() => setRisk(v)}>{v}</button>)}</div></section>
          <section className="plinko-choice"><span>Rows <b>{rows}</b></span><div>{['8','12','16'].map(v => <button type="button" key={v} disabled={busy || plinkoAnimating || plinkoAuto} className={rows === v ? 'selected' : ''} onClick={() => setRows(v)}>{v}</button>)}</div></section>
          <BetAmountControl amount={amount} setAmount={setAmount} disabled={busy || plinkoAnimating || plinkoAuto} currency={currency} />
          <div className="plinko-actions"><ActionButton type="submit" disabled={busy || plinkoAnimating || plinkoAutoRunning}>{busy ? 'Resolving…' : plinkoAnimating ? 'Ball in play…' : plinkoAutoRunning ? 'Next drop…' : `Drop ${currency} ${Number(amount).toFixed(2)}`}</ActionButton>
            <button type="button" className={plinkoAuto ? 'active' : ''} disabled={!plinkoAuto && (busy || plinkoAnimating || plinkoAutoRunning || Number(amount) < 10)} onClick={togglePlinkoAuto}>{plinkoAuto ? 'Stop' : 'Auto'}</button>
          </div>
        </form> : <form className="stack-form" onSubmit={e => void play(e)}>
          {type === 'neon-vault' && <div className="vault-control-summary"><span><small>Selected chamber</small><b>Vault 0{Number(choice || 0) + 1}</b></span><strong>4.90×</strong><p>One pick per round. The vault result is revealed after opening.</p></div>}
          {type === 'starfall' && <div className="starfall-control-summary"><div><span>Your selection</span><b>{picks.length} / 3</b></div><div>{picks.map(pick=><span key={pick}>{pick+1}</span>)}{Array.from({length:3-picks.length},(_,index)=><i key={`empty-${index}`}>{picks.length+index+1}</i>)}</div></div>}
          {type === 'starfall' && <p className="starfall-control-help">Select three stars on the board. Your draw is compared against those picks.</p>}
          {type !== 'teen-patti' && <BetAmountControl amount={amount} setAmount={setAmount} disabled={busy || (type === 'plinko' && (plinkoAuto || plinkoAnimating))} currency={currency} />}
          {choices && <div className="choice-group"><span>{choices.label}</span><div>{choices.values.map(v =>
            <button type="button" key={v} aria-pressed={choice === v} className={choice === v ? 'selected' : ''} onClick={() => setChoice(v)}>{v}</button>)}</div></div>}
          {type === 'dice'
            ? <><label className="dice-target-control">Target · {choice === 'over' ? '>' : '<'} {target}
                <input type="range" min="2" max="97" step="1" value={target} onChange={e => setTarget(e.target.value)} disabled={busy} />
              </label><div className="dice-bet-stats"><span>Win chance <b>{diceWinChance}%</b></span><span>Multiplier <b>{diceMultiplier}×</b></span></div></>
            : ['limbo','skyrise'].includes(type) && <label>Target multiplier<input type="number" min="1.05" max="1000" step="0.01" value={target} onChange={e => setTarget(e.target.value)} required /></label>}
          {type === 'mines' && <label>Mines<select value={mines} onChange={e => setMines(e.target.value)}>{Array.from({ length: 24 }, (_,i) => <option key={i+1}>{i+1}</option>)}</select></label>}
          {type === 'dragon-tower' && <label>Difficulty<select value={difficulty} onChange={e => setDifficulty(e.target.value)}>{['easy','medium','hard','expert','master'].map(v => <option key={v}>{v}</option>)}</select></label>}
          {type === 'tower-crash' && <label>Risk<select value={risk} onChange={e => setRisk(e.target.value)} disabled={busy}>{['easy','normal','hard','extreme'].map(v => <option key={v}>{v}</option>)}</select></label>}
          {type === 'tower-crash' && risk === 'low' && <button type="button" className="secondary" onClick={() => setRisk('easy')}>Select easy risk</button>}
          {(type === 'keno' || type === 'starfall') && <p className="subtle">Choose {type === 'keno' ? '1–10 numbers' : '3 stars'} on the board.</p>}
          {type === 'dragon-tiger' && <label>Bet zone<select value={choice || 'dragon'} onChange={e => setChoice(e.target.value)}>{['dragon','tiger','tie','dragon-odd','dragon-even','tiger-odd','tiger-even'].map(v => <option key={v}>{v}</option>)}</select></label>}
          {type === 'teen-patti' && Object.keys(tp).map(k => <label key={k}>{k}<input type="number" min="0" step="0.01" value={tp[k]} onChange={e => setTp(old => ({ ...old, [k]: e.target.value }))} /></label>)}
          <ActionButton type="submit" disabled={busy}>{busy ? 'Processing…' : isRound ? 'Bet' : actionLabels[type] ?? 'Place bet'}</ActionButton>
        </form>}
        {error && <p className="notice" role="alert">{error}</p>}
        {result && (type !== 'mines' || Boolean(result.result)) && <ResultPanel result={result} />}
      </aside>
    </div>
  return <>
    {header}
    {type === 'teen-patti'
      ? <div className="classic-room-frame"><TeenPattiRoom balance={balance} currency={currency} onBet={placeTeenPattiBets} error={error} /></div>
      : type === 'andar-bahar'
      ? <div className="classic-room-frame"><AndarBaharRoom amount={amount} setAmount={setAmount} side={choice} setSide={setChoice}
          currency={currency} busy={busy} result={result} error={error} onSubmit={e => void play(e)} onReset={() => { setResult(null); setError('') }} /></div>
      : type === 'tower-crash'
      ? <div className="classic-room-frame"><TowerCrashRoom amount={amount} setAmount={setAmount} currency={currency}
          risk={risk} setRisk={setRisk} round={round} result={result} busy={busy} error={error}
          onStart={() => void play({ preventDefault() {} } as FormEvent)}
          onBuild={() => void reveal(0)} onCollect={() => void cashout()} onRetry={() => void retrySettlement()}
          pendingSettlement={Boolean(round?.settlement)} onReset={() => { setResult(null); setError('') }} /></div>
      : type === 'nex-slots'
      ? <div className="classic-room-frame"><NexSlotsRoom amount={amount} setAmount={setAmount} currency={currency}
          busy={busy} result={result} error={error} onSubmit={e => void play(e)} /></div>
      : type === 'limbo'
      ? <div className="classic-room-frame" style={{ '--canvas-scale': canvasScale } as React.CSSProperties}>
          <LimboRoom amount={amount} setAmount={setAmount} target={target} setTarget={setTarget} currency={currency}
            busy={busy} result={result} error={error} onSubmit={e => void play(e)} />
        </div>
      : type === 'lucky-seven'
      ? <div className="classic-room-frame" style={{ '--canvas-scale': canvasScale } as React.CSSProperties}>
          <LuckySevenRoom amount={amount} setAmount={setAmount} side={choice} setSide={setChoice}
            currency={currency} busy={busy} result={result} error={error} onSubmit={e => void play(e)} />
        </div>
      : type === 'plinko'
      ? <div className="classic-room-frame plinko-room-host" style={{ '--plinko-scale': canvasScale, '--canvas-scale': canvasScale } as React.CSSProperties}>
          <div className="plinko-room-frame">{layout}</div>
        </div>
      : type === 'mines' || type === 'hi-lo'
      ? <div className="classic-room-frame" style={{ '--canvas-scale': canvasScale } as React.CSSProperties}>{layout}</div>
      : layout}
  </>
}

