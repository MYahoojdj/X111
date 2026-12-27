import { useEffect, useState, type ReactNode } from 'react'
import type { CatalogueGame } from '../lib/api/player'
import { X111GameLoader } from './X111GameLoader'

const posters: Record<string, string> = {
  skyrise: 'sky-rise', dice: 'dice-roll', 'dice-3d': 'dice-roll', coinflip: 'coin-flip',
  'hi-lo': 'cards', mines: 'mines', limbo: 'limbo', 'dragon-tower': 'dragon-tower',
  'tower-crash': 'tower-crash', 'andar-bahar': 'andar-bahar', plinko: 'plinko', keno: 'keno',
  'dragon-tiger': 'dragon-tiger', 'teen-patti': 'teen-patti', 'lucky-seven': 'lucky-seven',
  'lucky-wheel': 'lucky-wheel', 'neon-vault': 'neon-vault', 'rift-runner': 'rift-runner', starfall: 'starfall',
}

function posterFor(game: CatalogueGame) {
  if (game.loadingImageUrl) return game.loadingImageUrl
  const poster = posters[game.slug] ?? posters[game.gameType]
  return poster ? `/brand/loading/${poster}.webp` : null
}

export function GameEntry({ game, children }: { game: CatalogueGame; children: ReactNode }) {
  const [progress, setProgress] = useState(0)
  const [ready, setReady] = useState(false)
  const dragon = game.gameType === 'dragon-tiger'
  const sky = game.slug === 'skyrise'
  const aviator = game.slug === 'aviator'
  const poster = posterFor(game)

  useEffect(() => {
    const start = performance.now()
    let active = true
    let loaded = false
    const images = [poster, ...(aviator ? ['/games/nex11/flight-deck-entry.png', '/games/nex11/partners-logo.svg', '/games/nex11/official.svg', '/games/nex11/aviator-wordmark.svg', '/planes/plane-1.svg'] : []), ...(sky ? ['/games/nex11/skyrise-night.webp', '/games/nex11/aviator-wordmark.svg', '/games/nex11/aviator-cover.avif', ...[1, 2, 3, 4].map(n => '/planes/plane-' + n + '.svg')] : []), ...(dragon ? ['bg-table.webp', 'dragon-hero.webp', 'tiger-hero.webp', 'card-back.webp', 'vs-emblem.webp']
      .map(file => '/games/dragon-tiger/' + file) : [])].filter((src): src is string => Boolean(src))
    const requests = images.map(src => new Promise<void>(resolve => {
      const image = new Image()
      image.onload = image.onerror = () => resolve()
      image.src = src
    }))
    function update() {
      if (!active) return
      const elapsed = performance.now() - start
      const minimum = sky || aviator ? 700 : 5000
      const timeout = sky || aviator ? 5000 : 10000
      if ((elapsed >= minimum && loaded) || elapsed >= timeout) {
        active = false; clearInterval(timer); setProgress(100); setReady(true)
      } else {
        setProgress(Math.min(99, Math.floor(elapsed < minimum ? elapsed / minimum * 90 : 90 + (elapsed - minimum) / (timeout - minimum) * 9)))
      }
    }
    const timer = window.setInterval(update, 80)
    void Promise.all(requests).then(() => { loaded = true; update() })
    return () => { active = false; clearInterval(timer) }
  }, [poster, dragon, sky, aviator])

  return <div className="game-entry">
    {ready ? children : <X111GameLoader game={game} poster={poster} progress={progress} />}
  </div>
}
