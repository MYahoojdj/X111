import { useEffect, useState } from 'react'
import { BookOpen, ChevronLeft, CircleHelp, History, Maximize2, MoreHorizontal, Plus, Volume2, VolumeX, X } from 'lucide-react'
import { getMyGameHistory, type GameHistoryRecord } from '../lib/api/game-history'
import { soundLevels } from '../lib/game-audio'
import type { CatalogueGame } from '../lib/api/player'
import { GameHeaderBar, type GameHeaderTheme } from '../legacy/game-scenes/_shared/game-header'

const themes: Record<string, GameHeaderTheme> = {
  skyrise: 'arcade-sky', 'dragon-tiger': 'dragon-red', dice: 'royal-dice', coinflip: 'royal-coin',
  mines: 'gem-vault', 'hi-lo': 'high-roller-hilo', limbo: 'high-roller', 'dragon-tower': 'ember-tower',
  'tower-crash': 'arcade-industrial', 'andar-bahar': 'card-room-bahar', plinko: 'pachinko-neon',
  keno: 'lotto-teal', 'teen-patti': 'card-room', 'lucky-seven': 'royal-seven',
  'jhandi-munda': 'festival-saffron', 'nex-slots': 'casino-gold', 'colour-prediction': 'neon-spectrum',
  'lucky-wheel': 'carnival-wheel', 'neon-vault': 'arcade-vault', 'rift-runner': 'arcade-rift', starfall: 'arcade-star',
}

const instructions: Record<string, string> = {
  blackjack: 'Deal a hand, then hit, stand or double on your first two cards. The dealer stands on 17. Blackjack pays 3 to 2 and a push returns the stake.',
  dice: 'Choose Over or Under and set the target. Place a bet to roll.',
  coinflip: 'Choose Heads or Tails, enter a stake and flip the coin.',
  mines: 'Choose the number of mines and start a round. Reveal tiles and cash out after a safe reveal.',
  'hi-lo': 'Choose Higher or Lower for the next card. Cash out to collect the current return.',
  'dragon-tower': 'Choose a difficulty and reveal a tile on the next row. Cash out after clearing a row.',
  'tower-crash': 'Start a round, build floors and collect after a successful build.',
  limbo: 'Set a target multiplier and place a bet.',
  'andar-bahar': 'Choose Andar or Bahar before placing your bet.',
  plinko: 'Choose the number of rows and risk, then drop the ball.',
  keno: 'Select up to ten numbers and place a bet to reveal the draw.',
  'dragon-tiger': 'Choose a betting zone for the next card result.',
  'teen-patti': 'Enter stakes for Player A, Player B or the Pair Plus zones.',
  'lucky-seven': 'Choose Under, Seven or Over for the total of two dice.',
  'jhandi-munda': 'Choose a symbol and place a bet to roll the dice.',
  'nex-slots': 'Choose a stake and spin the reels.',
  'lucky-wheel': 'Choose a colour and spin the wheel.',
  'neon-vault': 'Choose one of five vaults.',
  'rift-runner': 'Choose Safe, Boost or Hyper before placing a bet.',
  starfall: 'Select three stars and place a bet.',
  skyrise: 'Set your stake and target multiplier for the round.',
}

export function GameToolbar({ game, token, muted, toggleSound, onBack, wide = false, compact = false, compactSky = false, balance, currency, onDeposit }: {
  game: CatalogueGame; token: string; muted: boolean; toggleSound: () => void; onBack: () => void
  wide?: boolean; compact?: boolean; compactSky?: boolean; balance?: string; currency?: string; onDeposit?: () => void
}) {
  const [modal, setModal] = useState<'rules' | 'records' | 'sound' | null>(null)
  const [records, setRecords] = useState<GameHistoryRecord[]>([])
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [levels, setLevels] = useState(soundLevels)
  const [menuOpen, setMenuOpen] = useState(false)
  useEffect(() => {
    if (modal !== 'records') return
    let active = true
    setLoading(true); setError('')
    void getMyGameHistory(token, game.gameType).then(data => { if (active) setRecords(data) })
      .catch(e => { if (active) setError(e instanceof Error ? e.message : 'Unable to load records.') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [modal, token, game.gameType])
  useEffect(() => {
    if (!modal) return
    const close = (e: KeyboardEvent) => { if (e.key === 'Escape') setModal(null) }
    window.addEventListener('keydown', close)
    return () => window.removeEventListener('keydown', close)
  }, [modal])
  function volume(kind: 'music' | 'effects', value: number) {
    setLevels(old => ({ ...old, [kind]: value }))
    localStorage.setItem('X111-' + (kind === 'music' ? 'music' : 'effects') + '-volume', String(value))
    window.dispatchEvent(new Event('nex11-sound-settings'))
  }
  async function fullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    } catch { /* Fullscreen may be unavailable on this device. */ }
  }
  return <>
    {compactSky ? <div className="sky-compact-toolbar">
      <button onClick={onBack} aria-label="Back to lobby"><ChevronLeft size={19} /></button>
      <img src="/games/nex11/aviator-wordmark.svg" alt="Aviator" />
      <button className="sky-help" aria-label="How to play" onClick={() => setModal('rules')}><CircleHelp size={15} /></button>
      <button className="sky-wallet" onClick={onDeposit} aria-label="Wallet and deposit"><span><small>Wallet · {currency ?? 'PKR'}</small><strong>{balance ?? '—'}</strong></span><Plus size={17} /></button>
      <div className="sky-menu-wrap"><button aria-label="Game menu" aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)}><MoreHorizontal size={19} /></button>
        {menuOpen && <div className="live-menu">
          {(['rules','records','sound'] as const).map(item => <button key={item} onClick={() => { setMenuOpen(false); setModal(item) }}>{item === 'rules' ? 'How to play' : item === 'records' ? 'Game records' : 'Sound settings'}</button>)}
          <button onClick={() => { setMenuOpen(false); void fullscreen() }}>Fullscreen</button>
        </div>}
      </div>
    </div> : compact ? <div className="dragon-overlay-toolbar">
      <button className="dragon-overlay-back" onClick={onBack}><ChevronLeft size={16} /> Back</button>
      <div className="dragon-overlay-actions">
        <button className="dragon-overlay-wallet" onClick={onDeposit} aria-label="Wallet and deposit">
          <small>{currency ?? 'PKR'}</small><strong>{balance ?? '—'}</strong><Plus size={15} />
        </button>
        <button className="dragon-overlay-more" aria-label="Game menu" aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)}><MoreHorizontal size={18} /></button>
        {menuOpen && <div className="live-menu">
          {(['rules','records','sound'] as const).map(item => <button key={item} onClick={() => { setMenuOpen(false); setModal(item) }}>{item === 'rules' ? 'How to play' : item === 'records' ? 'Game records' : 'Sound settings'}</button>)}
          <button onClick={() => { setMenuOpen(false); void fullscreen() }}>Fullscreen</button>
        </div>}
      </div>
    </div> : wide ? <div className="reference-header-wrap">
      <GameHeaderBar name={game.title} subtitle={game.gameType === 'skyrise' ? 'Crash · Plane' : game.subtitle}
        balance={Number((balance ?? '0').replaceAll(',', '')) || 0} locked={false} moreOpen={menuOpen}
        onBack={onBack} onDeposit={onDeposit ?? (() => {})} onToggleMore={() => setMenuOpen(!menuOpen)}
        headerTheme={game.slug === 'nexflight' ? 'arcade-nexflight' : themes[game.gameType] ?? 'casino-gold'} />
      {currency && currency !== 'PKR' && <span className="sr-only">Balance in {currency}</span>}
      {menuOpen && <div className="live-menu">
            {(['rules','records','sound'] as const).map(item => <button key={item} onClick={() => { setMenuOpen(false); setModal(item) }}>{item === 'rules' ? 'How to play' : item === 'records' ? 'Game records' : 'Sound settings'}</button>)}
            <button onClick={() => { setMenuOpen(false); void fullscreen() }}>Fullscreen</button>
          </div>}
    </div> : <div className="game-room-top">
      <button className="back-link" onClick={onBack}>← Back to lobby</button>
      <div className="game-room-tools">
        <button className="header-icon" aria-label="Game rules" onClick={() => setModal('rules')}><BookOpen size={17} /></button>
        <button className="header-icon" aria-label="Game records" onClick={() => setModal('records')}><History size={17} /></button>
        <button className="header-icon" aria-label="Fullscreen" onClick={() => void fullscreen()}><Maximize2 size={17} /></button>
        <button className="header-icon" aria-label="Sound settings" onClick={() => setModal('sound')}>{muted ? <VolumeX size={17} /> : <Volume2 size={17} />}</button>
      </div>
    </div>}
    {modal && <div className="game-modal-backdrop" onMouseDown={() => setModal(null)}>
      <section className="game-modal-card" role="dialog" aria-modal="true" aria-label={modal + ' for ' + game.title} onMouseDown={e => e.stopPropagation()}>
        <div className="game-modal-heading"><h2>{modal === 'rules' ? 'How to play' : modal === 'records' ? 'Game records' : 'Sound settings'}</h2>
          <button className="header-icon" aria-label="Close" onClick={() => setModal(null)}><X size={18} /></button></div>
        {modal === 'rules' && <><h3>{game.title}</h3><p>{instructions[game.gameType] ?? game.subtitle}</p></>}
        {modal === 'records' && (loading ? <p>Loading records…</p> : error ? <p role="alert">{error}</p> : records.length ?
          <div className="game-record-list">{records.map(r => <div className="list-row" key={r.id}>
            <span>{new Date(r.createdAt).toLocaleString()}</span><strong>{r.profit}</strong>
          </div>)}</div> : <p>No records yet.</p>)}
        {modal === 'sound' && <div className="stack-form">
          <button className="secondary" onClick={toggleSound}>{muted ? 'Enable sound' : 'Mute sound'}</button>
          <label>Music volume<input type="range" min="0" max="1" step="0.05" value={levels.music} onChange={e => volume('music', Number(e.target.value))} /></label>
          <label>Effects volume<input type="range" min="0" max="1" step="0.05" value={levels.effects} onChange={e => volume('effects', Number(e.target.value))} /></label>
        </div>}
      </section>
    </div>}
  </>
}
