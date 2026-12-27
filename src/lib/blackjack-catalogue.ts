import type { CatalogueGame } from './api/player'

export const blackjackEntry: CatalogueGame = {
  slug: 'blackjack', gameType: 'blackjack', title: 'Blackjack',
  subtitle: 'Play to 21 against the dealer', emoji: '♠',
  gradient: 'from-[#29483e] via-[#18312b] to-[#091915]',
  glow: 'rgba(210,163,88,0.3)', payoutLabel: 'Blackjack pays 3:2',
  badge: 'PREVIEW', featured: true, sortOrder: 0, status: 'live',
  cardImageUrl: '/games/blackjack/lounge.webp',
  loadingImageUrl: '/games/blackjack/lounge.webp', bannerImageUrl: null,
}

export function withBlackjackEntry(games: CatalogueGame[]): CatalogueGame[] {
  return games.some(game => game.slug === 'blackjack') ? games : [blackjackEntry, ...games]
}
