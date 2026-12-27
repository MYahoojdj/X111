import type { CatalogueGame } from '../lib/api/player'
import { GameArt } from './GameArt'

const configs: Record<string, { name: string; tagline: string; accent: string }> = {
  'dice-3d': { name: 'Dice 3D', tagline: 'Predict the roll. Win up to 9,900×.', accent: '#2b8cff' },
  dice: { name: 'Dice 3D', tagline: 'Predict the roll. Win up to 9,900×.', accent: '#2b8cff' },
  skyrise: { name: 'Aviator', tagline: 'Cash out before it crashes.', accent: '#e0302a' },
  blackjack: { name: 'Blackjack', tagline: 'Play to 21 against the dealer.', accent: '#d5ae6f' },
  coinflip: { name: 'Coin Flip', tagline: 'Heads or tails — pure chance.', accent: '#2b8cff' },
  'hi-lo': { name: 'Hi-Lo', tagline: 'Higher or lower — read the deck.', accent: '#2dd4bf' },
  mines: { name: 'Mines', tagline: 'One wrong step ends it all.', accent: '#5eead4' },
  limbo: { name: 'Limbo', tagline: 'Set a target. Let it fly.', accent: '#22d3ee' },
  'dragon-tower': { name: 'Dragon Tower', tagline: 'Climb high. Dodge the dragons.', accent: '#16aff9' },
  'tower-crash': { name: 'Tower Crash', tagline: 'Build higher. Collect safely.', accent: '#ffd23d' },
  'andar-bahar': { name: 'Andar Bahar', tagline: 'Pick a side. Andar or Bahar.', accent: '#10b981' },
  plinko: { name: 'Plinko', tagline: 'Drop the ball. Ride the multiplier.', accent: '#a78bfa' },
  keno: { name: 'Keno', tagline: 'Pick your numbers. Match the draw.', accent: '#8b5cf6' },
  'dragon-tiger': { name: 'Dragon vs Tiger', tagline: 'One card each. Higher wins.', accent: '#0a5df5' },
  'teen-patti': { name: 'Teen Patti', tagline: 'Two hands. Best three cards win.', accent: '#2c6ed4' },
  'lucky-seven': { name: 'Lucky Seven', tagline: 'Two dice. Under, over or seven.', accent: '#f43f5e' },
  'jhandi-munda': { name: 'Jhandi Munda', tagline: 'Six dice. Match your symbol.', accent: '#f6d27a' },
  'nex-slots': { name: 'Nex Slots', tagline: 'Five reels. Ten lines. Free spins.', accent: '#f6d27a' },
  'colour-prediction': { name: 'Colour Prediction', tagline: 'One shared round. Pick your result.', accent: '#8b5cf6' },
  'lucky-wheel': { name: 'Lucky Wheel', tagline: 'Red, black or green. Spin it.', accent: '#38bdf8' },
  'neon-vault': { name: 'Neon Vault', tagline: 'Five chambers. One reward core.', accent: '#22d3ee' },
  'rift-runner': { name: 'Rift Runner', tagline: 'Choose your risk. Break through.', accent: '#a78bfa' },
  starfall: { name: 'Starfall', tagline: 'Choose three. Match the stars.', accent: '#fbbf24' },
}

function ProgressRing({ progress, accent }: { progress: number; accent: string }) {
  const radius = 38
  const circumference = 2 * Math.PI * radius
  const value = Math.max(0, Math.min(100, progress))
  return <div className="x111-game-ring" aria-hidden="true">
    <svg viewBox="0 0 92 92"><circle cx="46" cy="46" r={radius} className="x111-game-ring-track" /><circle cx="46" cy="46" r={radius} className="x111-game-ring-value" style={{ stroke: accent, strokeDasharray: circumference, strokeDashoffset: circumference * (1 - value / 100), filter: `drop-shadow(0 0 6px ${accent})` }} /></svg>
    <svg viewBox="0 0 24 24" className="x111-game-play"><path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5Z" /></svg>
  </div>
}

export function X111GameLoader({ game, poster, progress }: { game: CatalogueGame; poster: string | null; progress: number }) {
  const id = game.slug === 'coin-flip' ? 'coinflip' : game.slug === 'dice' ? 'dice-3d' : game.slug
  const config = configs[id] ?? { name: game.title, tagline: game.subtitle || 'Good luck. Play responsibly.', accent: '#2b8cff' }

  if (game.slug === 'aviator') return <div className="x111-flight-loader" role="status" aria-label="Loading X111 Flight Deck">
    <img src="/games/nex11/flight-deck-entry.png" alt="" />
    <span aria-hidden="true">{[0, 120, 240].map(delay => <i key={delay} style={{ animationDelay: `${delay}ms` }} />)}</span>
  </div>

  return <div className="x111-game-loader" role="status" aria-label={`Loading ${config.name}`}>
    {poster ? <img className="x111-game-loader-blur" src={poster} alt="" /> : <div className="x111-game-loader-backdrop"><GameArt game={game} poster /></div>}
    <div className="x111-game-loader-shade" style={{ background: `radial-gradient(ellipse 70% 45% at 50% 42%, ${config.accent}33, transparent 70%),linear-gradient(180deg,rgba(5,11,26,.7),rgba(5,11,26,.95))` }} />
    <span className="x111-game-loader-brand">X111</span>
    <div className="x111-game-loader-poster" style={{ aspectRatio: game.slug === 'aviator' ? '3 / 4' : '941 / 1672', boxShadow: `0 30px 80px #0009,0 0 60px ${config.accent}40` }}>
      <div className="x111-game-loader-art">{poster ? <img src={poster} alt="" draggable={false} /> : <GameArt game={game} poster />}</div>
      <div className="x111-game-loader-poster-shade" />
      <span><ProgressRing progress={progress} accent={config.accent} /></span>
    </div>
    <div className="x111-game-loader-copy"><h1>{config.name}</h1><p>{config.tagline}</p><span>{progress < 100 ? `${progress}%` : 'Ready'} · Provably Fair</span></div>
  </div>
}
