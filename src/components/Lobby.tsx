import { useMemo, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, ChevronLeft, ChevronRight, Flame, Gamepad2, LayoutGrid, Search, Spade, X, Zap } from 'lucide-react'
import { GameArt } from './GameArt'
import { LobbyShowcase } from './LobbyShowcase'
import { DailyRewardButton } from './DailyReward'
import type { CatalogueGame } from '../lib/api/player'

const crashSlugs = ['skyrise', 'nexflight', 'tower-crash', 'flight-deck']
const cardSlugs = ['hi-lo', 'andar-bahar', 'blackjack', 'dragon-tiger', 'teen-patti', 'nex-slots']
const alwaysHotSlugs = ['dragon-tiger', 'limbo', 'plinko']

const categories = [
  { key: 'hot', label: 'Hot games', shortLabel: 'Hot', image: 'category-hot.webp', icon: Flame, matches: (g: CatalogueGame) => g.featured || alwaysHotSlugs.includes(g.slug) },
  { key: 'slots', label: 'Slots', shortLabel: 'Slot', image: 'category-slots.webp', icon: Gamepad2, matches: (g: CatalogueGame) => g.slug === 'nex-slots' },
  { key: 'instant', label: 'Instant games', shortLabel: 'Mini Games', image: 'category-mini.webp', icon: Zap, matches: (g: CatalogueGame) => !crashSlugs.includes(g.slug) && !cardSlugs.includes(g.slug) && g.slug !== 'nex-slots' },
  { key: 'cards', label: 'Card games', shortLabel: 'Cards', image: 'category-cards.webp', icon: Spade, matches: (g: CatalogueGame) => cardSlugs.includes(g.slug) },
  { key: 'crash', label: 'Crash games', shortLabel: 'Crash', image: undefined, icon: Zap, matches: (g: CatalogueGame) => crashSlugs.includes(g.slug) },
] as const

const allCategory = { key: 'all', label: 'All games', shortLabel: 'All', image: undefined, icon: LayoutGrid }
const bySortOrder = (a: CatalogueGame, b: CatalogueGame) => a.sortOrder - b.sortOrder

type LobbySection = { key: string; label: string; shortLabel: string; image?: string; icon: typeof Flame; games: CatalogueGame[] }

export function Lobby({ games, gamesLoading = false, onGame, onDeposit, onWithdraw, token, onLogin, onBalance }: {
  games: CatalogueGame[]; gamesLoading?: boolean; name?: string | null; token?: string; onBalance?: () => Promise<void>; onLogin: () => void; onGame: (g: CatalogueGame) => void; onDeposit: () => void; onWithdraw: () => void
}) {
  const [query, setQuery] = useState('')
  const [searchOpen, setSearchOpen] = useState(false)
  const [showAll, setShowAll] = useState(false)
  const [atCategoryEnd, setAtCategoryEnd] = useState(false)
  const rail = useRef<HTMLDivElement>(null)
  const live = useMemo(() => [...games].filter(g => g.status === 'live').sort(bySortOrder), [games])
  const sections = categories.map(category => ({ category, games: live.filter(category.matches).sort(bySortOrder) })).filter(section => section.games.length > 0)
  const railCategories = [...sections.map(({ category }) => category), allCategory]
  const normalizedQuery = query.trim().toLowerCase()
  const useFlatList = showAll || normalizedQuery.length > 0 || sections.length === 0
  const visibleSections: LobbySection[] = useFlatList
    ? [{ key: 'all', label: 'All games', shortLabel: 'All', icon: LayoutGrid, games: live.filter(g => `${g.title} ${g.subtitle}`.toLowerCase().includes(normalizedQuery)).sort(bySortOrder) }]
    : sections.map(({ category, games: sectionGames }) => ({ ...category, games: sectionGames }))

  function selectCategory(key: string) {
    setShowAll(key === 'all')
    setQuery('')
    setSearchOpen(false)
    window.setTimeout(() => document.getElementById(`lobby-games-${key}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 0)
  }

  return <main className="x111-lobby">
    <h1 className="sr-only">X111 game lobby</h1>
    <LobbyShowcase />
    <DailyRewardButton token={token} onLogin={onLogin} onDeposit={onDeposit} onBalance={onBalance} />

    <section id="games" className="lobby-games-section" aria-label="Browse lobby games">
      <div className="category-rail-wrap">
        <div
          ref={rail}
          id="lobby-categories"
          className="category-rail"
          role="group"
          aria-label="Game categories"
          onScroll={event => {
            const el = event.currentTarget
            setAtCategoryEnd(el.scrollLeft + el.clientWidth >= el.scrollWidth - 1)
          }}
        >
          {gamesLoading ? Array.from({ length: 5 }, (_, index) => <span key={`category-loading-${index}`} className="lobby-category-skeleton" aria-hidden="true" />) : railCategories.map(({ key, label, shortLabel, image, icon: Icon }) => (
            <button type="button" key={key} aria-label={label} aria-pressed={key === 'all' ? showAll : undefined} onClick={() => selectCategory(key)}>
              {image ? <img src={`/brand/x111/${image}`} alt="" /> : <Icon size={24} />}
              {shortLabel}
            </button>
          ))}
        </div>
        <button type="button" className="category-next" aria-label={atCategoryEnd ? 'Previous categories' : 'More categories'} onClick={() => {
          const el = rail.current
          el?.scrollTo({ left: atCategoryEnd ? 0 : el.scrollWidth - el.clientWidth, behavior: 'smooth' })
        }}>
          {atCategoryEnd ? <ChevronLeft size={14} /> : <ChevronRight size={14} />}
        </button>
      </div>

      {searchOpen && <label className="lobby-search"><Search size={16} /><input type="search" autoFocus value={query} onChange={e => setQuery(e.target.value)} placeholder="Search games" aria-label="Search games" />
        {query && <button type="button" onClick={() => setQuery('')} aria-label="Clear game search"><X size={15} /></button>}
      </label>}

      <div className="lobby-section-stack">
        {gamesLoading ? <LobbyLoadingSkeleton /> : visibleSections.map((section, index) => (
          <LobbyGameSection key={`${section.key}-${normalizedQuery}`} section={section} first={index === 0} searchOpen={searchOpen} onSearch={() => setSearchOpen(v => !v)} onGame={onGame} />
        ))}
      </div>
    </section>

    <div className="lobby-finance">
      <button type="button" onClick={onDeposit}>Deposit</button>
      <button type="button" onClick={onWithdraw}>Withdraw</button>
    </div>
  </main>
}

function LobbyLoadingSkeleton() {
  return <div className="lobby-loading-skeleton" aria-label="Loading games" aria-busy="true">
    {[9, 6].map((count, group) => <section key={group} aria-hidden="true">
      <div className="lobby-section-heading lobby-skeleton-heading">
        <h2><i /><i /></h2><div><i /><i /><i /></div>
      </div>
      <div className="lobby-game-grid game-card-skeleton-grid">
        {Array.from({ length: count }, (_, index) => <div key={index} className="lobby-game-card game-card-skeleton">
          <span className="game-card-skeleton-badge" /><span className="game-card-skeleton-title" /><span className="game-card-skeleton-subtitle" />
        </div>)}
      </div>
    </section>)}
  </div>
}

function LobbyGameSection({ section, first, searchOpen, onSearch, onGame }: { section: LobbySection; first: boolean; searchOpen: boolean; onSearch: () => void; onGame: (g: CatalogueGame) => void }) {
  const [page, setPage] = useState(0)
  const [expanded, setExpanded] = useState(false)
  const pageSize = section.key === 'hot' || section.key === 'all' ? 9 : 6
  const lastPage = Math.max(0, Math.ceil(section.games.length / pageSize) - 1)
  const currentPage = Math.min(page, lastPage)
  const visible = expanded ? section.games : section.games.slice(currentPage * pageSize, (currentPage + 1) * pageSize)
  const Icon = section.icon
  return <section id={`lobby-games-${section.key}`} className="lobby-game-section" tabIndex={-1}>
    <div className="lobby-section-heading">
      <h2>{section.image ? <img src={`/brand/x111/${section.image}`} alt="" /> : <Icon size={18} />}{section.shortLabel}</h2>
      <div>
        {first && <button type="button" className="lobby-search-toggle" aria-label={searchOpen ? 'Close game search' : 'Search games'} onClick={onSearch}>{searchOpen ? <X size={16} /> : <Search size={16} />}</button>}
        {section.games.length > 0 && <div className="lobby-page-controls">
          <button type="button" aria-label="Previous games" disabled={expanded || currentPage === 0} onClick={() => setPage(currentPage - 1)}><ArrowLeft size={14} /></button>
          <button type="button" aria-label={expanded ? 'Show fewer games' : 'Show all games'} disabled={lastPage === 0} onClick={() => setExpanded(v => !v)}>{expanded ? 'Less' : 'All'}</button>
          <button type="button" aria-label="Next games" disabled={expanded || currentPage >= lastPage} onClick={() => setPage(currentPage + 1)}><ArrowRight size={14} /></button>
        </div>}
      </div>
    </div>
    {visible.length === 0 ? <p className="lobby-empty">No matching games</p> : <div className="lobby-game-grid">
      {visible.map((game, index) => <button type="button" key={game.slug} aria-label={`Play ${game.title}`} onClick={() => onGame(game)} className="lobby-game-card">
        <span className={`absolute inset-0 bg-gradient-to-br ${game.gradient}`} />
        <span className="absolute inset-0"><GameArt game={game} poster={index === 0} /></span>
        {!['skyrise', 'flight-deck', 'limbo', 'plinko'].includes(game.slug) && <span className="lobby-game-label"><strong>{game.title}</strong>{game.payoutLabel && <small>{game.payoutLabel}</small>}</span>}
      </button>)}
    </div>}
  </section>
}
