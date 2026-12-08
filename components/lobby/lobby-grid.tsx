"use client";

import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import Image from "next/image";
import Link from "next/link";
import { ArrowDownToLine, ArrowLeft, ArrowRight, ArrowUpFromLine, Bomb, ChevronLeft, ChevronRight, Flame, Gamepad2, LayoutGrid, Search, Spade, Zap, X } from "lucide-react";
import { FinanceDrawerTrigger } from "@/components/protected/finance-drawer-trigger";
import { BannerSlider } from "@/components/promotions/banner-slider";
import { LobbyPromotionToasts } from "@/components/promotions/lobby-promotion-toasts";
import { LobbyPromotionModals } from "@/components/promotions/promotion-modal-client";
import { DailyReward } from "@/components/promotions/daily-reward";
import { CARD_ART, CARD_ART_POSTER } from "@/components/protected/game-card-art";
import { type GameSlug, type RegistryGame } from "@/lib/games-catalogue";
import { DailySpinWheel } from "@/components/daily-spin/daily-spin-wheel";
import { BRAND_ASSETS, BRAND_LOGO, BRAND_NAME } from "@/lib/brand";
import { LobbyShowcase } from "./lobby-showcase";

type BannerPromos = React.ComponentProps<typeof BannerSlider>["promos"];
type ToastPromos = React.ComponentProps<typeof LobbyPromotionToasts>["toasts"];
type ModalPromos = React.ComponentProps<typeof LobbyPromotionModals>["modals"];

const covers: Partial<Record<GameSlug, string>> = {
  limbo: "limbo",
  plinko: "plinko",
};

const artworkOnlyCards = new Set<GameSlug>(["skyrise", "flight-deck","limbo","plinko"]);

const crashSlugs: GameSlug[] = ["skyrise", "nexflight", "tower-crash", "flight-deck"];
const cardSlugs: GameSlug[] = ["hi-lo", "andar-bahar", "blackjack", "dragon-tiger", "teen-patti","nex-slots"];
const gamesPerPage = 9;
const alwaysHotSlugs = new Set<GameSlug>(["dragon-tiger", "limbo", "plinko"]);

const allGamesCategory = { key: "all", label: "All games", shortLabel: "All", icon: LayoutGrid, image: undefined };

const categories = [
  { key: "hot", label: "Hot games", shortLabel: "Hot", image: "category-hot.webp", icon: Flame, matches: (game: RegistryGame) => game.featured || alwaysHotSlugs.has(game.slug) },
  { key: "slots", label: "Slots", shortLabel: "Slot", image: "category-slots.webp", icon: Gamepad2, matches: (game: RegistryGame) => game.slug === "nex-slots" },
  { key: "instant", label: "Instant games", shortLabel: "Mini Games", image: "category-mini.webp", icon: Zap, matches: (game: RegistryGame) => !crashSlugs.includes(game.slug) && !cardSlugs.includes(game.slug) && game.slug !== "nex-slots" },
  { key: "cards", label: "Card games", shortLabel: "Cards", image: "category-cards.webp", icon: Spade, matches: (game: RegistryGame) => cardSlugs.includes(game.slug) },
  { key: "crash", label: "Crash games", shortLabel: "Crash", icon: Bomb, matches: (game: RegistryGame) => crashSlugs.includes(game.slug) },
];

function GameArt({ game, poster = false }: { game: RegistryGame; poster?: boolean }) {
  if (game.slug === "nex-slots") return <Image src="/games/nex-slots/midnight-harbor.webp" alt="" fill sizes="(min-width: 486px) 142px, 32vw" className="object-cover" />;
  const cover = covers[game.slug];
  if (cover) return <Image src={`${BRAND_ASSETS}/${cover}.webp`} alt="" fill sizes="(min-width: 486px) 142px, 32vw" className="object-cover" />;
  if (game.slug === "neon-vault") return <GameSymbolArt theme="vault" src="/games/nex11/neon-vault-v2.webp" accent="#e9b957" label="FIVE CHAMBERS" />;
  if (game.slug === "rift-runner") return <GameSymbolArt theme="runner" src="/games/nex11/rift-runner-v2.webp" accent="#27d9ee" label="RIFT RUNNER" />;
  if (game.slug === "starfall") return <GameSymbolArt theme="starfall" src="/games/nex11/starfall-v2.webp" accent="#8ca7ff" label="STARFALL" />;
  if (game.cardImageUrl) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={game.cardImageUrl} alt="" className="absolute inset-0 h-full w-full object-cover" draggable={false} />;
  }
  const Art = (poster ? CARD_ART_POSTER[game.slug] : undefined) ?? CARD_ART[game.slug];
  return Art ? <Art /> : null;
}

function GameSymbolArt({ src, accent, label, theme }: { src: string; accent: string; label: string; theme: "vault" | "runner" | "starfall" }) {
  const backdrops = {
    vault: "radial-gradient(ellipse at 50% 47%,rgba(237,174,72,.24),transparent 40%),linear-gradient(145deg,#302313,#18130e 58%,#101116)",
    runner: "radial-gradient(ellipse at 50% 48%,rgba(22,190,220,.24),transparent 38%),linear-gradient(145deg,#092c3b,#101825 62%,#101116)",
    starfall: "radial-gradient(ellipse at 48% 42%,rgba(97,108,231,.28),transparent 42%),radial-gradient(ellipse at 78% 20%,rgba(230,82,171,.15),transparent 38%),linear-gradient(145deg,#111b3b,#121326 62%,#101116)",
  };
  const imageFilter = theme === "runner" ? "hue-rotate(-35deg) saturate(1.35)" : theme === "starfall" ? "hue-rotate(-55deg) saturate(1.2)" : "none";
  return (
    <div className="relative h-full w-full overflow-hidden bg-[#121319]">
      <div className="absolute inset-0" style={{ background: backdrops[theme] }} />
      {theme === "vault" && <div className="absolute left-1/2 top-[45%] h-[78%] w-[78%] -translate-x-1/2 -translate-y-1/2 rounded-full border border-amber-200/20 shadow-[inset_0_0_30px_rgba(236,177,72,.08),0_0_38px_rgba(236,177,72,.12)]" />}
      {theme === "runner" && <div className="absolute -inset-x-12 top-[42%] h-20 -rotate-[22deg] bg-[repeating-linear-gradient(90deg,transparent_0,transparent_18px,rgba(55,220,241,.13)_19px,transparent_21px)] blur-[1px]" />}
      {theme === "starfall" && <><div className="absolute inset-0 opacity-50 [background-image:radial-gradient(circle,rgba(210,221,255,.9)_1px,transparent_1.5px)] [background-size:23px_27px] [mask-image:radial-gradient(ellipse_at_center,black,transparent_80%)]" /><div className="absolute left-1/2 top-[45%] h-[96%] w-[58%] -translate-x-1/2 -translate-y-1/2 rotate-[28deg] rounded-[50%] border border-indigo-200/20" /></>}
      <div className="absolute inset-x-[8%] top-[14%] bottom-[26%] transition duration-500 group-hover:scale-110">
        <Image src={src} alt="" fill sizes="(min-width: 640px) 220px, 45vw" className="object-contain drop-shadow-[0_12px_22px_rgba(0,0,0,.5)]" style={{ filter: imageFilter }} />
      </div>
      <div className="absolute bottom-[30%] left-1/2 h-px w-1/2 -translate-x-1/2" style={{ background: `linear-gradient(90deg,transparent,${accent}88,transparent)` }} />
      <span className="absolute left-1/2 top-[14%] -translate-x-1/2 font-bp-mono text-[8px] font-semibold uppercase tracking-[.24em]" style={{ color: accent }}>{label}</span>
    </div>
  );
}


type LobbyCategory = (typeof categories)[number] | typeof allGamesCategory;
type GameSection = { category: LobbyCategory; games: RegistryGame[] };
type GameHandlers = {
  onSelectGame: (slug: GameSlug) => void;
  onPreloadGame: (slug: GameSlug) => void;
};

function gameSectionId(key: string) {
  return `lobby-games-${key}`;
}

function LobbyGameSection({
  section,
  pageSize,
  tools,
  onSelectGame,
  onPreloadGame,
}: GameHandlers & {
  section: GameSection;
  pageSize: number;
  tools?: React.ReactNode;
}) {
  const [page, setPage] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const { category, games } = section;
  const lastPage = Math.max(0, Math.ceil(games.length / pageSize) - 1);
  const currentPage = Math.min(page, lastPage);
  const visibleGames = expanded ? games : games.slice(currentPage * pageSize, (currentPage + 1) * pageSize);
  const sectionId = gameSectionId(category.key);
  const title = category.key === "all" ? category.label : category.shortLabel;

  return (
    <section id={sectionId} aria-labelledby={`${sectionId}-title`} className="scroll-mt-32 [&:focus-visible]:outline-sky-300" tabIndex={-1}>
      <div className="mb-3 flex min-h-8 items-center justify-between gap-2">
        <h2 id={`${sectionId}-title`} className="flex min-w-0 items-center gap-1.5 text-base font-semibold min-[420px]:text-lg">
          {category.image
            ? <Image src={`${BRAND_ASSETS}/${category.image}`} alt="" width={26} height={22} unoptimized className="h-[22px] w-[26px] shrink-0 object-contain" />
            : <category.icon size={18} aria-hidden className="shrink-0 text-sky-400" />}
          {title}
        </h2>
        <div className="flex shrink-0 items-center gap-1.5">
          {tools}
          {games.length > 0 && (
            <div role="group" aria-label={`Browse ${title}`} className="flex h-8 items-stretch divide-x divide-[#344760] overflow-hidden rounded-full border border-[#344760] text-sm">
              <button type="button" aria-label={`Previous ${title}`} disabled={expanded || currentPage === 0} onClick={() => setPage(currentPage - 1)} className="grid w-8 place-items-center hover:bg-white/10 disabled:text-slate-500 disabled:hover:bg-transparent min-[420px]:w-10">
                <ArrowLeft size={14} />
              </button>
              <button type="button" aria-label={expanded ? `Show fewer ${title}` : `Show all ${title}`} aria-expanded={expanded} aria-controls={`${sectionId}-cards`} disabled={lastPage === 0} onClick={() => setExpanded(!expanded)} className="min-w-11 px-2 enabled:hover:bg-white/10 disabled:text-slate-500 min-[420px]:min-w-[3.5rem]">
                {expanded ? "Less" : "All"}
              </button>
              <button type="button" aria-label={`Next ${title}`} disabled={expanded || currentPage >= lastPage} onClick={() => setPage(currentPage + 1)} className="grid w-8 place-items-center hover:bg-white/10 disabled:text-slate-500 disabled:hover:bg-transparent min-[420px]:w-10">
                <ArrowRight size={14} />
              </button>
            </div>
          )}
        </div>
      </div>

      {games.length === 0 ? (
        <p className="rounded-xl border border-dashed border-[#35465d] bg-bp-mid px-4 py-8 text-center text-sm font-semibold text-slate-300">
          No matching games
        </p>
      ) : (
        <div id={`${sectionId}-cards`} className="grid grid-cols-3 gap-x-2.5 gap-y-4 min-[420px]:gap-x-5 min-[420px]:px-1.5">
          {visibleGames.map((game, index) => (
            <button
              key={game.slug}
              type="button"
              aria-label={`Play ${game.title}`}
              onMouseEnter={() => onPreloadGame(game.slug)}
              onFocus={() => onPreloadGame(game.slug)}
              onTouchStart={() => onPreloadGame(game.slug)}
              onClick={() => onSelectGame(game.slug)}
              className="group relative isolate flex aspect-[3/4] min-w-0 items-end overflow-hidden rounded-xl border border-[#36536f] bg-bp-mid text-left transition-colors hover:border-sky-400"
            >
              <div className={`absolute inset-0 -z-10 bg-gradient-to-br ${game.gradient}`} />
              <div aria-hidden className="absolute inset-0 -z-10 transition-transform duration-300 group-hover:scale-[1.04] motion-reduce:transition-none"><GameArt game={game} poster={index === 0} /></div>
              {!artworkOnlyCards.has(game.slug) && (
                <>
                  <div className="absolute inset-x-0 bottom-0 -z-10 h-[44%] bg-gradient-to-t from-[#08101d] via-[#08101d]/65 to-transparent" />
                  <span className="w-full px-1.5 pb-2 text-center text-xs font-bold leading-tight text-white sm:px-2 sm:pb-3 sm:text-sm">
                    <span className="line-clamp-2">{game.title}</span>
                    {game.payoutLabel && <span className="mt-0.5 block truncate text-[10px] font-medium tabular-nums text-sky-200 sm:text-xs">{game.payoutLabel}</span>}
                  </span>
                </>
              )}
            </button>
          ))}
        </div>
      )}
    </section>
  );
}

export function LobbyGrid({
  isLoggedIn,
  playerId,
  gameOpen,
  games,
  banner,
  toast,
  modal,
  onSelectGame,
  onPreloadGame,
}: {
  isLoggedIn: boolean;
  playerId?: string;
  gameOpen: boolean;
  games: RegistryGame[];
  banner: BannerPromos;
  toast: ToastPromos;
  modal: ModalPromos;
  onSelectGame: (slug: GameSlug) => void;
  onPreloadGame: (slug: GameSlug) => void;
}) {
  const [showAll, setShowAll] = useState(false);
  const [search, setSearch] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [atCategoryEnd, setAtCategoryEnd] = useState(false);
  const categoryRail = useRef<HTMLDivElement>(null);
  const orderedGames = [...games].sort((a, b) => a.sortOrder - b.sortOrder);
  const liveGames = orderedGames.filter((game) => game.status === "live");
  const unavailableGames = orderedGames.filter((game) => game.status === "coming_soon" || game.status === "maintenance");
  const sections = categories
    .map((category) => ({ category, games: liveGames.filter(category.matches) }))
    .filter((section) => section.games.length > 0);
  const railCategories = [...sections.map(({ category }) => category), allGamesCategory];
  const query = search.trim().toLowerCase();
  const useFlatList = showAll || query.length > 0 || sections.length === 0;
  const visibleSections = useFlatList
    ? [{ category: allGamesCategory, games: liveGames.filter((game) => `${game.title} ${game.subtitle}`.toLowerCase().includes(query)) }]
    : sections;
  const moreCategories = railCategories.length > 5;

  function scrollToSection(key: string) {
    const section = document.getElementById(gameSectionId(key));
    section?.focus({ preventScroll: true });
    section?.scrollIntoView({ block: "start", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
  }

  function selectCategory(key: string) {
    if ((key === "all") !== showAll || query) {
      flushSync(() => {
        setShowAll(key === "all");
        setSearch("");
        setSearchOpen(false);
      });
    }
    scrollToSection(key);
  }

  const searchButton = (
    <button
      type="button"
      aria-label={searchOpen ? "Close game search" : "Search games"}
      aria-expanded={searchOpen}
      aria-controls={searchOpen ? "lobby-game-search" : undefined}
      onClick={() => {
        setSearchOpen(!searchOpen);
        if (searchOpen) setSearch("");
      }}
      className="grid size-8 place-items-center rounded-lg border border-[#344760] text-slate-300 hover:text-white"
    >
      {searchOpen ? <X size={16} /> : <Search size={16} />}
    </button>
  );

  return (
    <>
      <main className="x111-lobby space-y-3 px-3 pb-6 pt-3">
        <h1 className="sr-only">{BRAND_NAME} game lobby</h1>
        <LobbyShowcase />
        <DailyReward />

        {toast.length > 0 && <LobbyPromotionToasts toasts={toast} />}
        {modal.length > 0 && <LobbyPromotionModals modals={modal} />}

        <section id="games" aria-label="Browse lobby games" className="scroll-mt-32">
          <div className={`relative -mx-3 border-b border-[#263448] pl-3 ${moreCategories ? "pr-8" : "pr-3"}`}>
            <div
              id="lobby-categories"
              ref={categoryRail}
              className="grid grid-flow-col auto-cols-[20%] snap-x overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
              role="group"
              aria-label="Game categories"
              onScroll={(event) => {
                const rail = event.currentTarget;
                setAtCategoryEnd(rail.scrollLeft + rail.clientWidth >= rail.scrollWidth - 1);
              }}
            >
              {railCategories.map(({ key, label, shortLabel, image, icon: Icon }) => (
                <button
                  key={key}
                  type="button"
                  aria-label={label}
                  aria-pressed={key === "all" ? showAll : undefined}
                  onClick={() => selectCategory(key)}
                  className={`flex min-h-[78px] min-w-0 snap-start flex-col items-center justify-center gap-1.5 rounded-md px-0.5 py-2 text-center text-[13px] leading-tight transition-colors min-[420px]:text-sm ${(key === "all" && showAll) ? "text-sky-200" : "text-slate-400 hover:bg-white/5 hover:text-white"}`}
                >
                  {image
                    ? <Image src={BRAND_ASSETS + "/" + image} alt="" width={42} height={33} unoptimized className="h-8 w-10 object-contain" />
                    : <Icon size={24} strokeWidth={1.8} className="text-sky-400" />}
                  {shortLabel}
                </button>
              ))}
            </div>
            {moreCategories && (
              <button
                type="button"
                aria-label={atCategoryEnd ? "Previous categories" : "More categories"}
                aria-controls="lobby-categories"
                onClick={() => {
                  const rail = categoryRail.current;
                  rail?.scrollTo({
                    left: atCategoryEnd ? 0 : rail.scrollWidth - rail.clientWidth,
                    behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
                  });
                }}
                className="absolute right-1.5 top-1/2 grid size-6 -translate-y-1/2 place-items-center rounded-full border border-[#344760] text-slate-300 hover:text-white"
              >
                {atCategoryEnd ? <ChevronLeft size={14} /> : <ChevronRight size={14} />}
              </button>
            )}
          </div>

          {searchOpen && (
            <label id="lobby-game-search" className="relative mt-3 block">
              <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input type="search" autoFocus value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search games" aria-label="Search games" className="x111-search pr-8 [&::-webkit-search-cancel-button]:hidden" />
              {search && <button type="button" onClick={() => setSearch("")} aria-label="Clear game search" className="absolute right-1 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center text-slate-300"><X size={15} /></button>}
            </label>
          )}

          <div className="mt-3 space-y-7">
            {visibleSections.map((section, index) => (
              <LobbyGameSection
                key={`${section.category.key}-${query}`}
                section={section}
                pageSize={section.category.key === "hot" || useFlatList ? gamesPerPage : 6}
                tools={index === 0 ? searchButton : undefined}
                onSelectGame={onSelectGame}
                onPreloadGame={onPreloadGame}
              />
            ))}
          </div>
        </section>

        {unavailableGames.length > 0 && (
          <section aria-labelledby="unavailable-games-title">
            <h2 id="unavailable-games-title" className="mb-2 text-base font-semibold">Coming later</h2>
            <ul className="flex gap-2 overflow-x-auto pb-1">
              {unavailableGames.map((game) => (
                <li key={game.slug} className="flex shrink-0 items-center gap-2 rounded-lg border border-[#2a3b52] bg-bp-mid px-3 py-2">
                  <span aria-hidden>{game.emoji}</span>
                  <span className="text-sm">{game.title}<span className="block text-xs text-slate-400">{game.status === "maintenance" ? "Maintenance" : "Coming soon"}</span></span>
                </li>
              ))}
            </ul>
          </section>
        )}

        <DailySpinWheel isLoggedIn={isLoggedIn} playerId={playerId} gameOpen={gameOpen} />

        <div className="grid grid-cols-2 gap-2">
          <FinanceDrawerTrigger action="deposit" className="x111-primary flex min-h-10 items-center justify-center gap-2 px-2 text-sm font-semibold">
            <ArrowDownToLine size={16} /> Deposit
          </FinanceDrawerTrigger>
          <FinanceDrawerTrigger action="withdraw" className="x111-secondary flex min-h-10 items-center justify-center gap-2 px-2 text-sm font-semibold">
            <ArrowUpFromLine size={16} /> Withdraw
          </FinanceDrawerTrigger>
        </div>

        {banner.length > 0 && <BannerSlider promos={banner} />}
      </main>

      <footer className="space-y-4 border-t border-[#2a3b52] bg-bp-mid px-4 py-5">
        <Image src={BRAND_LOGO} alt={BRAND_NAME} width={330} height={100} className="h-7 w-auto" unoptimized />
        <nav aria-label="Help and policies" className="flex flex-wrap gap-x-4 gap-y-2 text-sm text-slate-300">
          <Link href="/protected/support">Help center</Link>
          <Link href="/legal/terms">Terms</Link>
          <Link href="/legal/privacy">Privacy</Link>
          <Link href="/legal/responsible">Responsible gaming</Link>
        </nav>
        <p className="border-t border-white/10 pt-3 text-xs text-slate-400"><strong className="mr-2 text-amber-300">18+</strong> Play responsibly.</p>
      </footer>
    </>
  );
}
