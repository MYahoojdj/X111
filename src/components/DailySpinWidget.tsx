import { useEffect, useMemo, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { ChevronRight, Clock3, Trophy, X } from 'lucide-react'
import { newRequestKey, playerPost, type SpinStatus } from '../lib/api/player'
import { playerQueryKeys, usePlayerSpinStatus } from '../lib/player-queries'

type SpinResult = { amount: number; segmentIndex: number }
const formatPkr = (amount: number) => amount.toLocaleString('en-PK')
const polar = (radius: number, angle: number) => {
  const radians = (angle - 90) * Math.PI / 180
  return { x: 200 + radius * Math.cos(radians), y: 200 + radius * Math.sin(radians) }
}

function Wheel({ segments, rotation, spinning }: { segments: SpinStatus['segments']; rotation: number; spinning: boolean }) {
  const count = Math.max(segments.length, 1)
  const step = 360 / count
  const topPrize = Math.max(...segments.map(segment => segment.amount), 0)
  const amountSize = count <= 8 ? 24 : count <= 12 ? 18 : 13
  return <svg viewBox="0 0 400 400" className="daily-wheel-svg" role="img" aria-label="Daily prize wheel">
    <defs>
      <linearGradient id="daily-rim" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#f6dc94" /><stop offset=".35" stopColor="#b8862d" /><stop offset=".6" stopColor="#f3d27a" /><stop offset="1" stopColor="#7a5418" /></linearGradient>
      <radialGradient id="daily-depth"><stop offset=".25" stopColor="#000" stopOpacity=".45" /><stop offset=".7" stopColor="#000" stopOpacity=".05" /><stop offset="1" stopColor="#000" stopOpacity=".3" /></radialGradient>
      <linearGradient id="daily-gloss" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fff" stopOpacity=".16" /><stop offset=".5" stopColor="#fff" stopOpacity="0" /></linearGradient>
      <radialGradient id="daily-hub" cx=".35" cy=".3" r=".8"><stop offset="0" stopColor="#3b2a63" /><stop offset="1" stopColor="#120c1f" /></radialGradient>
      <linearGradient id="daily-logo"><stop stopColor="#a78bfa" /><stop offset="1" stopColor="#e879f9" /></linearGradient>
      <filter id="daily-shadow"><feDropShadow dx="0" dy="4" stdDeviation="4" floodColor="#000" floodOpacity=".6" /></filter>
    </defs>
    <circle cx="200" cy="200" r="196" fill="url(#daily-rim)" />
    <circle cx="200" cy="200" r="190" fill="#140d06" />
    <circle cx="200" cy="200" r="176" fill="url(#daily-rim)" />
    {Array.from({ length: 24 }, (_, i) => {
      const point = polar(183, i * 15)
      return <circle key={i} cx={point.x} cy={point.y} r="3.6" fill="#fff4cf"><animate attributeName="opacity" values={spinning ? '1;.25;1' : '1;.35;.35;1'} dur={spinning ? '.45s' : '2.4s'} begin={`${i % 4 * (spinning ? .11 : .6)}s`} repeatCount="indefinite" /></circle>
    })}
    <g className="daily-wheel-face" style={{ transform: `rotate(${rotation}deg)` }}>
      <circle cx="200" cy="200" r="170" fill="#0d0a14" />
      {segments.map((segment, index) => {
        const start = index * step
        const end = (index + 1) * step
        const a = polar(166, start)
        const b = polar(166, end)
        const peg = polar(159, start)
        const labelRotation = (index + .5) * step
        const isTop = segment.amount === topPrize
        return <g key={`${segment.amount}-${index}`}>
          <path d={`M 200 200 L ${a.x} ${a.y} A 166 166 0 ${end - start > 180 ? 1 : 0} 1 ${b.x} ${b.y} Z`} fill={segment.color} />
          <line x1="200" y1="200" x2={a.x} y2={a.y} stroke="#e9c46a" strokeOpacity=".55" strokeWidth="1.4" />
          <circle cx={peg.x} cy={peg.y} r="3.4" fill="#f6dc94" stroke="#6b4a14" strokeWidth="1" />
          <g transform={`rotate(${labelRotation} 200 200)`}>
            <text x="200" y="72" textAnchor="middle" fontSize={amountSize} fontWeight="800" fill={isTop ? '#fde68a' : '#fff'}>{formatPkr(segment.amount)}</text>
            <text x="200" y={72 + amountSize * .72} textAnchor="middle" fontSize="9" fontWeight="700" fill="#fff" fillOpacity=".6" letterSpacing="2">{isTop ? 'TOP PRIZE' : 'PKR'}</text>
          </g>
        </g>
      })}
      <circle cx="200" cy="200" r="166" fill="url(#daily-depth)" />
      <circle cx="200" cy="200" r="166" fill="url(#daily-gloss)" />
    </g>
    <g filter="url(#daily-shadow)"><circle cx="200" cy="200" r="44" fill="url(#daily-rim)" /><circle cx="200" cy="200" r="37" fill="url(#daily-hub)" /><text x="200" y="213" textAnchor="middle" fontSize="38" fontWeight="900" fill="url(#daily-logo)" fontStyle="italic">N</text></g>
    <g className="daily-wheel-pointer" filter="url(#daily-shadow)"><path d="M 200 52 L 184 14 A 16 16 0 0 1 216 14 Z" fill="url(#daily-rim)" stroke="#5c3d0e" strokeWidth="1.5" /><circle cx="200" cy="16" r="5" fill="#1a1208" /></g>
  </svg>
}

export function DailySpinWidget({ token, onBalance, onDeposit, hideTrigger = false }: { token: string; onBalance: () => Promise<void>; onDeposit: () => void; hideTrigger?: boolean }) {
  const queryClient = useQueryClient()
  const statusQuery = usePlayerSpinStatus(token)
  const status = statusQuery.data ?? null
  const [error, setError] = useState('')
  const visibleError = error || (statusQuery.error instanceof Error ? statusQuery.error.message : '')
  const [open, setOpen] = useState(false)
  const loading = statusQuery.isPending
  const [spinning, setSpinning] = useState(false)
  const [rotation, setRotation] = useState(0)
  const [result, setResult] = useState<SpinResult | null>(null)
  const [collecting, setCollecting] = useState(false)
  const spinTimer = useRef<number | null>(null)
  const segments = useMemo(() => status?.segments ?? [], [status?.segments])
  const prizes = useMemo(() => [...segments].sort((a, b) => a.amount - b.amount), [segments])
  const topPrize = prizes[prizes.length - 1]?.amount ?? 5000
  const lowPrize = prizes[0]?.amount ?? 25
  const [now, setNow] = useState(0)
  useEffect(() => {
    const update = () => setNow(Date.now())
    const first = window.setTimeout(update, 0)
    const timer = window.setInterval(update, 1000)
    return () => { window.clearTimeout(first); window.clearInterval(timer) }
  }, [])
  useEffect(() => () => { if (spinTimer.current) window.clearTimeout(spinTimer.current) }, [])
  useEffect(() => {
    const openFromMenu = () => setOpen(true)
    window.addEventListener('nex11:open-daily-spin', openFromMenu)
    return () => window.removeEventListener('nex11:open-daily-spin', openFromMenu)
  }, [])
  useEffect(() => {
    if (!open) return
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const key = (event: KeyboardEvent) => { if (event.key === 'Escape' && !spinning) setOpen(false) }
    window.addEventListener('keydown', key)
    return () => { document.body.style.overflow = previous; window.removeEventListener('keydown', key) }
  }, [open, spinning])

  const countdown = Math.max(0, Math.floor((new Date(status?.nextResetAt ?? now).getTime() - now) / 1000))
  const time = [Math.floor(countdown / 3600), Math.floor(countdown % 3600 / 60), countdown % 60].map(value => value.toString().padStart(2, '0'))

  async function spin() {
    if (spinning || !status?.available || !segments.length) return
    if (!status.hasDeposited) {
      setOpen(false)
      onDeposit()
      return
    }
    setError('')
    setResult(null)
    setSpinning(true)
    try {
      const response = await playerPost<{ amount: number | string; segmentIndex: number }>('/daily-spin/spin', token, undefined, newRequestKey())
      const won = { ...response, amount: Number(response.amount) }
      const step = 360 / segments.length
      setRotation(current => current + 6 * 360 + (360 - (won.segmentIndex + .5) * step))
      spinTimer.current = window.setTimeout(() => {
        setSpinning(false)
        setResult(won)
        queryClient.setQueryData<SpinStatus>(playerQueryKeys.spinStatus, previous =>
          previous ? { ...previous, available: false, lastPrize: String(won.amount) } : previous)
        void onBalance()
      }, 6200)
    } catch (e) {
      setSpinning(false)
      const message = e instanceof Error ? e.message : 'Spin failed. Please try again.'
      setError(message)
      if (/already been claimed/i.test(message)) {
        queryClient.setQueryData<SpinStatus>(playerQueryKeys.spinStatus, previous =>
          previous ? { ...previous, available: false } : previous)
      } else {
        const refreshed = await statusQuery.refetch()
        if (refreshed.error) setError(`${message} ${refreshed.error.message}`)
      }
    }
  }

  function collect() {
    setCollecting(true)
    window.setTimeout(() => { setCollecting(false); setResult(null); setOpen(false); void onBalance() }, 650)
  }

  if (status && !status.enabled && !loading) return null
  return <>
    {!hideTrigger && <button className="daily-spin-card" onClick={() => setOpen(true)}>
      <span className="daily-spin-icon"><i /></span>
      <span className="daily-spin-copy"><strong>Daily Free Spin {status?.available && <b>READY</b>}</strong>
        <small>{loading ? 'Checking your reward…' : status?.available ? `Win PKR ${formatPkr(lowPrize)} – ${formatPkr(topPrize)} every day` : `Next spin in ${time.join(':')}`}</small>
      </span><ChevronRight size={19} />
    </button>}
    {open && <div className="daily-spin-overlay" onMouseDown={event => {
      if (event.target === event.currentTarget && !spinning) setOpen(false)
    }}>
      <section className="daily-spin-dialog" role="dialog" aria-modal="true" aria-labelledby="daily-spin-title">
        <div className="daily-spin-glow" />
        <header><div><small>Daily reward</small><h2 id="daily-spin-title">Free Spin</h2><p>Every spin wins. Up to <strong>PKR {formatPkr(topPrize)}</strong></p></div>
          <button onClick={() => !spinning && setOpen(false)} disabled={spinning} aria-label="Close"><X size={16} /></button></header>
        <div className="daily-wheel-wrap"><Wheel segments={segments} rotation={rotation} spinning={spinning} /></div>
        <section className="daily-prizes"><div><small>Prizes</small><span>PKR {formatPkr(lowPrize)} – {formatPkr(topPrize)}</span></div>
          <div className="daily-prize-grid">{prizes.map((prize, index) => <span key={`${prize.amount}-${index}`} className={prize.amount === topPrize ? 'top-prize' : ''}><i style={{ background: prize.color }} /><small>{prize.amount === topPrize ? 'TOP' : 'PKR'}</small><b>{formatPkr(prize.amount)}</b></span>)}</div>
        </section>
        <footer>
          {visibleError && <p className="daily-spin-error" role="alert">{visibleError}</p>}
          {status?.available || spinning ? <button className="daily-spin-action" onClick={() => void spin()} disabled={spinning || loading}>{spinning ? 'Good luck…' : 'Spin for free'}</button>
            : status ? <div className="daily-spin-cooldown"><span><Clock3 size={15} /></span><div><strong>Next spin unlocks in</strong><small>{status.lastPrize ? `Last win: PKR ${formatPkr(Number(status.lastPrize))}` : 'Resets daily at midnight PKT'}</small></div><b>{time[0]}:{time[1]}:{time[2]}</b></div>
              : <button className="daily-spin-action" onClick={() => {
                setError('')
              void statusQuery.refetch()
              }} disabled={loading}>{loading ? 'Loading…' : 'Retry'}</button>}
          <small className="daily-spin-legal">One free spin per player per day · Prizes credited instantly</small>
        </footer>
        {result && <div className="daily-spin-result"><div><span><Trophy size={34} /></span><small>{result.amount === topPrize ? 'Top prize' : 'You won'}</small><strong>PKR {formatPkr(result.amount)}</strong><p>Added to your balance. Come back tomorrow for another spin.</p>
            <button onClick={collect} disabled={collecting}>{collecting ? 'Collecting…' : 'Collect'}</button></div></div>}
      </section>
    </div>}
  </>
}
