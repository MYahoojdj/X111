import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { ChevronDown, Settings2, Volume2, VolumeX } from 'lucide-react'

export function TowerCrashControls({ amount, setAmount, currency, risk, setRisk, locked, busy, next, mode, setMode, quality, setQuality, onClose, score, best, combo, resetPractice }: {
  amount: string; setAmount: (v: string) => void; currency: string; risk: string; setRisk: (v: string) => void
  locked: boolean; busy: boolean; next: number; mode: 'money' | 'practice'; setMode: (v: 'money' | 'practice') => void
  quality: 'high' | 'low'; setQuality: (v: 'high' | 'low') => void; onClose: () => void
  score: number; best: number; combo: number; resetPractice: () => void
}) {
  const [muted, setMuted] = useState(() => localStorage.getItem('nex11-muted') === 'true')
  const [rules, setRules] = useState<number | null>(null)
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); if (rules !== null) setRules(null); else onClose() } }
    window.addEventListener('keydown', key, true)
    return () => window.removeEventListener('keydown', key, true)
  }, [onClose, rules])
  const toggleSound = () => {
    const value = !muted
    setMuted(value); localStorage.setItem('nex11-muted', String(value))
    window.dispatchEvent(new Event('nex11-sound-settings'))
  }
  const shortcut = (value: number) => { if (Number.isFinite(value)) setAmount(Math.min(20000, Math.max(10, value)).toFixed(2)) }
  const pages = ['PKR play', 'Practice', 'Keys', 'Fairness']
  const copy = [
    'Choose a stake and risk. Start round places one stake. After a safe landing, collect the return or risk the next build. A crash loses the stake. Later builds add no new stake.',
    'Tap the scene or Drop block to release the swinging block. Centre your landing for a perfect combo. Practice has no stake or cash payout.',
    'B builds or drops a block. C collects a money round. M toggles sound. Escape closes controls.',
    'Money rounds use a server commitment. Timing does not change the outcome. The selected risk determines the chance of each safe landing.'
  ]
  return createPortal(<div className="tower-modal-backdrop" onMouseDown={onClose}>
    <section className="tower-modal" role="dialog" aria-modal="true" aria-label={rules === null ? 'Tower controls' : 'How to play Tower Crash'} onMouseDown={e => e.stopPropagation()}>
      <header className="tower-modal-header"><span>N11</span><strong>{rules === null ? 'Tower controls' : 'How to play Tower Crash'}</strong><button onClick={rules === null ? onClose : () => setRules(null)} aria-label="Close dialog">×</button></header>
      <div className="tower-modal-body">{rules !== null ? <>
        <div className="tower-mode-tabs">{pages.map((p, i) => <button key={p} aria-selected={rules === i} onClick={() => setRules(i)}>{p}</button>)}</div>
        <p className="tower-rule-copy">{copy[rules]}</p>
      </> : <>
        <div className="tower-mode-tabs" role="tablist" aria-label="Game mode">
          <button role="tab" aria-selected={mode === 'money'} disabled={locked || busy} onClick={() => setMode('money')}>Build / Collect</button>
          <button role="tab" aria-selected={mode === 'practice'} disabled={locked || busy} onClick={() => setMode('practice')}>Practice</button>
        </div>
        {mode === 'money' ? <div className="tower-modal-grid">
          <div><label className="tower-field-label" htmlFor="tower-stake">Stake <small>{currency} 10–20,000</small></label>
            <div className="tower-stake-field"><span>{currency}</span><input id="tower-stake" inputMode="decimal" value={amount} disabled={locked || busy} onChange={e => setAmount(e.target.value)}/></div>
            <div className="tower-modal-shortcuts">{[['Min', 10], ['½', Number(amount) / 2], ['2×', Number(amount) * 2], ['Max', 20000]].map(([label, value]) => <button key={label} disabled={locked || busy} onClick={() => shortcut(Number(value))}>{label}</button>)}</div>
          </div>
          <div><div className="tower-field-label">Risk <small>Higher risk, bigger steps</small></div>
            <div className="tower-modal-risks">{['easy','normal','hard','extreme'].map(r => <button key={r} aria-pressed={risk === r} disabled={locked || busy} onClick={() => setRisk(r)}>{r[0].toUpperCase() + r.slice(1)}</button>)}</div>
            <p className="tower-tip">{locked ? 'Stake and risk are locked for this tower.' : `Next safe landing: ${next.toFixed(4)}×. One stake starts your tower.`}</p>
          </div>
        </div> : <div className="tower-practice-info">
          <div className="tower-practice-stats">{[['Score', score], ['Personal best', best], ['Perfect combo', `${combo}×`]].map(([label, value]) => <div key={label}><small>{label}</small><strong>{value}</strong></div>)}</div>
          <p className="tower-tip">Tap the scene or Drop block to release the swinging block. Centre your landing for bonus points.</p>
          <button className="tower-mini-button" onClick={resetPractice}>Start fresh</button>
          <p className="tower-tip">Free practice. No stake, no cash payout.</p>
        </div>}
        <div className="tower-modal-footer-tools"><button className="tower-mini-button" aria-label={muted ? 'Unmute sound' : 'Mute sound'} onClick={toggleSound}>{muted ? <VolumeX size={18}/> : <Volume2 size={18}/>}</button>
          <label><Settings2 size={15}/><select aria-label="Visual quality" value={quality} onChange={e => setQuality(e.target.value as 'high' | 'low')}><option value="high">High quality</option><option value="low">Low quality</option></select><ChevronDown size={13}/></label>
          <button className="tower-rules-link" onClick={() => setRules(0)}>Rules</button>
        </div>
      </>}</div>
      <footer><button className="tower-modal-close" onClick={rules === null ? onClose : () => setRules(null)}>{rules === null ? 'Close' : 'Back to controls'}</button></footer>
    </section>
  </div>, document.body)
}
