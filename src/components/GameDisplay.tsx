import type { ReactNode } from 'react'
import { LockKeyhole, Star, Sparkles } from 'lucide-react'

const symbols: Record<string, string> = { crown: '♛', anchor: '⚓', heart: '♥', diamond: '♦', spade: '♠', club: '♣' }
const slotImages = ['j','q','k','a','gem','bell','seven']
const wheelColors = Array.from({ length: 20 }, (_, i) => i === 0 ? '#18966b' : i % 2 ? '#24212b' : '#b92843')
const wheelPaint = 'conic-gradient(' + wheelColors.map((c, i) => c + ' ' + i * 18 + 'deg ' + (i + 1) * 18 + 'deg').join(',') + ')'

export function GameDisplay({ type, outcome, result, choice, setChoice, picks, togglePick, busy, won }: {
  type: string; outcome: Record<string, unknown>; result: Record<string, unknown> | null
  choice: string; setChoice: (v: string) => void; picks: number[]; togglePick: (n: number, max: number) => void; busy: boolean; won: boolean
}): ReactNode {
  if (type === 'keno' || type === 'starfall') {
    if (type === 'starfall') {
      const draw = Array.isArray(outcome.draw) ? outcome.draw.map(Number) : []
      return <div className={'starfall-room ' + (busy ? 'is-drawing' : '')}>
        <div aria-hidden="true" className="starfall-sky" />
        <header className="starfall-heading"><div><span><Sparkles size={14} /> Starfall draw</span><strong>Choose three stars</strong><small>Match two for 2.40× or all three for 12×.</small></div><b><small>Selected</small>{picks.length} / 3</b></header>
        <div className="starfall-board">
          {Array.from({length:9},(_,index)=>{const picked=picks.includes(index),revealed=draw.includes(index),matched=picked&&revealed;return <button type="button" key={index} disabled={busy} aria-label={`Star ${index+1}`} aria-pressed={picked} className={`starfall-cell ${picked?'picked':''} ${revealed?'revealed':''} ${matched?'matched':''}`} onClick={()=>togglePick(index,3)}>
            {picked||revealed?<img src="/games/nex11/starfall-v2.webp" alt="" className={matched?'matched':''}/>:<Star aria-hidden="true" strokeWidth={1.6}/>}<small>{index+1}</small>
          </button>})}
        </div>
        <div className="starfall-payouts"><span><span className="gem-icon">◆</span> Match 2 · 2.40×</span><span><Star size={14}/> Match 3 · 12×</span></div>
      </div>
    }
    const keno = type === 'keno'
    const drawn = Array.isArray(outcome.draw) ? outcome.draw.map(Number) : []
    return <div className={'stage-number-grid ' + (keno ? 'keno' : 'stars')} aria-label={keno ? 'Select numbers' : 'Select stars'}>
      {Array.from({ length: keno ? 40 : 9 }, (_, i) => i + (keno ? 1 : 0)).map(n =>
        <button type="button" key={n} aria-pressed={picks.includes(n)} disabled={busy}
          className={(picks.includes(n) ? 'picked ' : '') + (drawn.includes(n) ? 'drawn' : '')}
          onClick={() => togglePick(n, keno ? 10 : 3)}>{keno ? n : '✦'}</button>)}
    </div>
  }
  if (type === 'nex-slots') {
    const reels = Array.isArray(outcome.reels) ? outcome.reels.map(Number) : [0, 4, 6, 5, 3]
    return <div className={'slot-reels ' + (busy ? 'spinning' : '')}>{reels.map((n, i) =>
      <div key={i}><img src={'/games/nex-slots/symbols/' + (slotImages[n] ?? 'j') + '.svg'} alt={slotImages[n] ?? 'symbol'} /></div>)}</div>
  }
  if (type === 'lucky-wheel') return <div className="wheel-display">
    <div className="wheel-pointer">▼</div><div className="wheel-disc" style={{ background: wheelPaint,
      transform: 'rotate(' + (result ? -(Number(outcome.slot) * 18 + 9) : 0) + 'deg)' }}><i /></div>
    <strong>{result ? String(outcome.color).toUpperCase() : 'Lucky Wheel'}</strong>
  </div>
  if (type === 'neon-vault') {
    const opened = Number.isInteger(Number(outcome.opened)) ? Number(outcome.opened) : -1
    return <div className={'vault-room ' + (busy ? 'is-opening' : '')}>
      <img className="vault-backdrop" src="/games/nex11/neon-vault-v2.webp" alt="" />
      <header><span>◆ Five chambers · one core</span><strong>Choose a vault</strong><small>Pick one chamber. A successful find pays 4.90×.</small></header>
      <div className="vault-grid">
        {Array.from({ length: 5 }, (_, i) => {
          const selected = Number(choice || 0) === i
          const isOpen = result !== null && opened === i
          return <button type="button" key={i} disabled={busy} aria-pressed={selected}
            className={(selected ? 'selected ' : '') + (isOpen ? won ? 'opened' : 'missed' : '')}
            onClick={() => setChoice(String(i))}>
            <span>{isOpen ? won ? '✦' : '×' : <LockKeyhole aria-hidden="true" strokeWidth={1.7} />}</span><small>Vault 0{i + 1}</small>
          </button>
        })}
      </div>
      <p className={'vault-status ' + (result ? won ? 'won' : 'lost' : '')}>
        {busy ? 'Scanning chamber…' : result ? won ? 'Core recovered' : 'Vault sealed' : `Selected chamber · Vault 0${Number(choice || 0) + 1}`}
      </p>
      {busy && <i className="vault-scan" aria-hidden="true" />}
    </div>
  }
  if (type === 'jhandi-munda') return <div className="symbol-display">
    {((Array.isArray(outcome.dice) ? outcome.dice.map(String) : Object.keys(symbols))).map((s, i) =>
      <span key={i} title={s}>{symbols[s] ?? s}</span>)}
  </div>
  if (type === 'dragon-tiger') return <div className="table-cards">
    {(['dragon','tiger'] as const).map(s => <div key={s}><small>{s}</small><b>{result ? String(outcome[s]) : '♠'}</b></div>)}
  </div>
  if (type === 'teen-patti') return <div className="table-cards">
    {['Player A','Player B'].map(s => <div key={s}><small>{s}</small><b>♠</b></div>)}
  </div>
  if (type === 'andar-bahar') return <div className="table-cards">
    {(['andar','bahar'] as const).map(s => <div key={s}><small>{s}</small><b>{result && outcome.matchSide === s ? '♥' : '♠'}</b></div>)}
  </div>
  if (type === 'rift-runner') return <div className="progress-display"><strong>{result ? String(outcome.progress) + '%' : 'Rift Runner'}</strong>
    <div><i style={{ width: (result ? Number(outcome.progress) : 0) + '%' }} /></div></div>
  return <strong className="stage-caption">{result ? String(outcome.result ?? outcome.winner ?? '') : type.replaceAll('-', ' ')}</strong>
}
