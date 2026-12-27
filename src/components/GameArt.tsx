import { CARD_ART, CARD_ART_POSTER } from '../legacy/game-card-art'
import type { CatalogueGame } from '../lib/api/player'

export function GameArt({ game, poster = false }: { game: CatalogueGame; poster?: boolean }) {
  if (game.slug === 'blackjack') return <img src="/games/blackjack/lounge.webp" alt="" draggable={false} className="absolute inset-0 h-full w-full object-cover" />
  if (game.slug === 'aviator') return <img src="/games/nex11/flight-deck-cover.avif" alt="" draggable={false} className="absolute inset-0 h-full w-full object-cover" />
  if (game.slug === 'skyrise') return <img src="/brand/x111/aviator.webp" alt="" draggable={false} className="absolute inset-0 h-full w-full object-cover" />
  if (game.slug === 'limbo' || game.slug === 'plinko') return <img src={`/brand/x111/${game.slug}.webp`} alt="" draggable={false} className="absolute inset-0 h-full w-full object-cover" />
  if (['neon-vault','rift-runner','starfall'].includes(game.slug)) {
    const label = game.slug === 'neon-vault' ? 'FIVE CHAMBERS' : game.slug.toUpperCase().replace('-', ' ')
    return <div className="absolute inset-0 overflow-hidden bg-[radial-gradient(ellipse_at_50%_40%,#303151,#11131d_70%)]">
      <img src={'/games/nex11/' + game.slug + '-v2.webp'} alt="" className="absolute inset-x-[8%] top-[14%] h-[60%] w-[84%] object-contain drop-shadow-2xl" />
      <span className="absolute inset-x-0 top-[10%] text-center font-mono text-[8px] tracking-[.24em] text-amber-200">{label}</span>
    </div>
  }
  if (game.cardImageUrl) return <img src={game.cardImageUrl} alt="" draggable={false} className="absolute inset-0 h-full w-full object-cover" />
  const Art = (poster ? CARD_ART_POSTER[game.slug] : undefined) ?? CARD_ART[game.slug]
  return Art ? <Art /> : <span className="absolute inset-0 grid place-items-center text-5xl">{game.emoji}</span>
}
