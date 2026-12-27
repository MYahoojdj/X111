import type { CatalogueGame } from './api/player'

// The Flight Deck URL in X111 is `aviator`. This entry has its own game type.
export const aviatorEntry: CatalogueGame = {
  slug: 'aviator', gameType: 'aviator', title: 'Aviator',
  subtitle: 'Flight Deck · Cash out in flight', emoji: '✈️',
  gradient: 'from-[#252327] via-[#17191d] to-[#101116]',
  glow: null, payoutLabel: 'Cash out in flight', badge: 'PREVIEW',
  featured: true, sortOrder: 2, status: 'live',
  cardImageUrl: '/games/nex11/flight-deck-cover.avif',
  loadingImageUrl: '/games/nex11/flight-deck-entry.png', bannerImageUrl: null,
}

export function withAviatorEntry(games: CatalogueGame[]): CatalogueGame[] {
  return games.some(g => g.slug === 'aviator') ? games : [...games, aviatorEntry]
}
