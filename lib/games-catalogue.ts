// Shared game catalogue for the public lobby + single-page game switching.
// `id` keys the card art. `slug` is the stable registry and game-view key.

export type GameSlug = "dice-3d" | "skyrise" | "nexflight" | "flight-deck" | "coinflip" | "hi-lo" | "mines" | "limbo" | "dragon-tower" | "tower-crash" | "andar-bahar" | "plinko" | "keno" | "jhandi-munda" | "nex-slots" | "blackjack" | "dragon-tiger" | "teen-patti" | "lucky-seven" | "lucky-wheel" | "neon-vault" | "rift-runner" | "starfall" | "colour-prediction";

export const X111_FLY = {
  slug: "nexflight",
  urlSlug: "x111-fly",
  title: "X111 Fly",
  subtitle: "Cash out before the plane flies away",
  badge: "X111",
  accent: "#60aaff",
  gradient: "from-[#142d51] via-[#101d30] to-[#080f1c]",
  glow: "rgba(43,140,255,0.32)",
  coverUrl: "/games/nex11/x111-fly-cover.webp",
} as const;

export const AVIATOR_COVER_URL = "/games/nex11/aviator-cover.avif";

export const FLIGHT_DECK = {
  slug: "flight-deck",
  urlSlug: "aviator",
  title: "X111 Flight Deck",
  subtitle: "Place two bets and time your cash-out",
  payoutLabel: "Cash out in flight",
  badge: "LIVE",
  coverUrl: "/games/nex11/flight-deck-cover.avif",
  entryImageUrl: "/games/nex11/flight-deck-entry.png",
  headerImageUrl: "/games/nex11/aviator-wordmark.svg",
  roundAircraftUrl: "/games/nex11/partners-logo.svg",
  // roundWordmarkUrl: "/games/nex11/flight-deck-round-wordmark.svg",
  // roundAircraftUrl: "/games/nex11/flight-deck-round-aircraft.svg",
  roundWordmarkUrl: "/games/nex11/official.svg",
  accent: "#ff526d",
} as const;

export interface LobbyGame {
  id: string;
  slug: GameSlug;
  title: string;
  subtitle: string;
  emoji: string;
  gradient: string;
  glow?: string;
  badge?: string;
  payout?: string;
  featured?: boolean;
  cardImageUrl?: string;
  loadingImageUrl?: string;
  /** Code-shipped games not yet in the DB registry are inserted right after this slug. */
  afterSlug?: GameSlug;
}

export interface ComingSoonGame {
  id: string;
  title: string;
  subtitle: string;
  emoji: string;
  gradient: string;
}

export const LIVE_GAMES: LobbyGame[] = [
  {
    id: "blackjack",
    slug: "blackjack",
    title: "Blackjack",
    subtitle: "Play to 21 against the dealer",
    emoji: "♠",
    gradient: "from-[#29483e] via-[#18312b] to-[#091915]",
    glow: "rgba(210,163,88,0.3)",
    payout: "Blackjack pays 3:2",
    badge: "NEW",
    featured: true,
    cardImageUrl: "/games/blackjack/lounge.webp",
    loadingImageUrl: "/games/blackjack/lounge.webp",
    afterSlug: "nex-slots",
  },
  {
    id: "dice-3d",
    slug: "dice-3d",
    title: "Dice 3D",
    subtitle: "Predict high or low — 3D rendered",
    badge: "LIVE",
    payout: "Up to 9900×",
    emoji: "🎯",
    gradient: "from-purple-600 via-violet-700 to-indigo-900",
    glow: "rgba(139,92,246,0.35)",
    featured: false,
  },
  {
    id: "skyrise",
    slug: "skyrise",
    title: "Aviator",
    subtitle: "Cash out before it crashes",
    badge: "LIVE",
    payout: "Up to 9900×",
    emoji: "✈️",
    gradient: "from-[#07173b] via-[#0a101e] to-[#050913]",
    glow: "rgba(92,18,178,0.35)",
    featured: true,
    cardImageUrl: AVIATOR_COVER_URL,
  },
  {
    id: X111_FLY.slug, slug: X111_FLY.slug, title: X111_FLY.title, subtitle: X111_FLY.subtitle,
    badge: X111_FLY.badge, payout: "Up to 9900×", emoji: "✦", gradient: X111_FLY.gradient,
    glow: X111_FLY.glow, featured: true, afterSlug: "skyrise", cardImageUrl: X111_FLY.coverUrl,
    loadingImageUrl: X111_FLY.coverUrl,
  },
  {
    id: FLIGHT_DECK.slug, slug: FLIGHT_DECK.slug, title: FLIGHT_DECK.title, subtitle: FLIGHT_DECK.subtitle,
    badge: FLIGHT_DECK.badge, payout: FLIGHT_DECK.payoutLabel, emoji: "✈️", gradient: "from-[#382532] via-[#1b1b26] to-[#101116]",
    glow: "rgba(255,82,109,0.28)", featured: true, afterSlug: X111_FLY.slug,
    cardImageUrl: FLIGHT_DECK.coverUrl, loadingImageUrl: FLIGHT_DECK.coverUrl,
  },
  {
    id: "coinflip",
    slug: "coinflip",
    title: "Coin Flip",
    subtitle: "Heads or tails",
    badge: "LIVE",
    payout: "1.96×",
    emoji: "🪙",
    gradient: "from-blue-500 via-indigo-600 to-blue-900",
    glow: "rgba(11,118,245,0.3)",
    featured: false,
  },
  {
    id: "limbo",
    slug: "limbo",
    title: "Limbo",
    subtitle: "Set a target multiplier and let it fly",
    badge: "NEW",
    payout: "Up to 1000×",
    emoji: "📈",
    gradient: "from-[#031324] via-[#0c1019] to-[#040810]",
    glow: "rgba(43,140,255,0.32)",
    featured: false,
  },
  {
    id: "cards",
    slug: "hi-lo",
    title: "Hi-Lo",
    subtitle: "Higher or lower — read the deck",
    emoji: "🃏",
    gradient: "from-emerald-600 via-teal-700 to-emerald-950",
  },
  {
    id: "mines",
    slug: "mines",
    title: "Mines",
    subtitle: "Avoid the mines and cash out before it explodes",
    emoji: "💣",
    gradient: "from-rose-600 via-pink-700 to-rose-950",
  },
  {
    id: "dragon-tower",
    slug: "dragon-tower",
    title: "Dragon Tower",
    subtitle: "Climb the tower, dodge the dragons",
    badge: "NEW",
    payout: "Up to 2000×",
    emoji: "🐉",
    gradient: "from-[#2a0f10] via-[#070c18] to-[#040811]",
    glow: "rgba(22,175,249,0.32)",
  },
  {
    id: "tower-crash", slug: "tower-crash", title: "Tower Crash",
    subtitle: "Build higher or collect — plus no-money practice", badge: "PREVIEW",
    payout: "Up to 2000×", emoji: "🏗️", gradient: "from-[#4b92df] via-[#2677b9] to-[#17344c]",
    glow: "rgba(255,210,61,0.38)", cardImageUrl: "/games/tower-crash/cover.webp",
    loadingImageUrl: "/brand/loading/tower-crash.webp",
  },
  {
    id: "andar-bahar",
    slug: "andar-bahar",
    title: "Andar Bahar",
    subtitle: "Pick a side — inside or outside",
    badge: "NEW",
    payout: "1.96×",
    emoji: "🎴",
    gradient: "from-emerald-600 via-green-700 to-teal-950",
    glow: "rgba(16,185,129,0.32)",
  },
  {
    id: "plinko",
    slug: "plinko",
    title: "Plinko",
    subtitle: "Drop the ball, ride the multiplier",
    badge: "NEW",
    payout: "Up to 1000×",
    emoji: "🎳",
    gradient: "from-violet-600 via-purple-700 to-violet-950",
    glow: "rgba(139,92,246,0.35)",
  },
  {
    id: "keno",
    slug: "keno",
    title: "Keno",
    subtitle: "Pick your numbers, watch them drop",
    badge: "NEW",
    payout: "Up to 1000×",
    emoji: "🔢",
    gradient: "from-indigo-600 via-blue-700 to-indigo-950",
    glow: "rgba(99,102,241,0.35)",
  },
  {
    id: "dragon-tiger",
    slug: "dragon-tiger",
    title: "Dragon vs Tiger",
    subtitle: "Pick a side — one card decides",
    badge: "NEW",
    payout: "Up to 9×",
    emoji: "🐯",
    gradient: "from-[#091d4a] via-[#08132d] to-[#063e5b]",
    glow: "rgba(10,93,245,0.32)",
  },
  {
    id: "teen-patti",
    slug: "teen-patti",
    title: "Teen Patti",
    subtitle: "Two hands, one winner — back a side",
    badge: "NEW",
    payout: "Up to 3.70×",
    emoji: "🂡",
    gradient: "from-[#0d3b2e] via-[#123a2c] to-[#07241c]",
    glow: "rgba(44,110,212,0.32)",
  },
  {
    id: "lucky-seven",
    slug: "lucky-seven",
    title: "Lucky Seven",
    subtitle: "Two dice — under, over or exactly seven",
    badge: "NEW",
    payout: "Up to 5.88×",
    emoji: "🎲",
    gradient: "from-[#2a0c12] via-[#12081a] to-[#0a0612]",
    glow: "rgba(244,63,94,0.32)",
    featured: true,
    afterSlug: "skyrise",
  },
  {
    id: "jhandi-munda",
    slug: "jhandi-munda",
    title: "Jhandi Munda",
    subtitle: "Six dice — match your symbol",
    badge: "NEW",
    payout: "Up to 50×",
    emoji: "🎲",
    gradient: "from-[#173f2b] via-[#11271d] to-[#090c0a]",
    glow: "rgba(246,210,122,0.34)",
    featured: true,
    afterSlug: "lucky-seven",
  },
  {
    id: "nex-slots",
    slug: "nex-slots",
    title: "Nex Slots",
    subtitle: "Five reels, ten lines, free spins",
    badge: "NEW",
    payout: "Up to 1000×",
    emoji: "🎰",
    gradient: "from-[#321257] via-[#171020] to-[#09090d]",
    glow: "rgba(139,92,246,0.36)",
    featured: true,
    afterSlug: "jhandi-munda",
  },
  {
    id: "colour-prediction",
    slug: "colour-prediction",
    title: "Colour Prediction",
    subtitle: "Pick a colour, number or size",
    badge: "NEW",
    payout: "Up to 9×",
    emoji: "🎨",
    gradient: "from-[#31115f] via-[#171020] to-[#09090d]",
    glow: "rgba(139,92,246,0.34)",
    featured: true,
    afterSlug: "jhandi-munda",
  },
  {
    id: "lucky-wheel",
    slug: "lucky-wheel",
    title: "Lucky Wheel",
    subtitle: "Spin it — red, black or green",
    badge: "NEW",
    payout: "Up to 11.76×",
    emoji: "🎡",
    gradient: "from-[#0c1b3a] via-[#0a1226] to-[#060914]",
    glow: "rgba(56,189,248,0.32)",
    featured: true,
    afterSlug: "lucky-seven",
  },
  {
    id: "neon-vault",
    slug: "neon-vault",
    title: "Neon Vault",
    subtitle: "Crack one of five encrypted chambers",
    badge: "NEX11",
    payout: "4.90×",
    emoji: "🔐",
    gradient: "from-[#071b2b] via-[#21104a] to-[#090712]",
    glow: "rgba(34,211,238,0.38)",
    featured: true,
    afterSlug: "lucky-wheel",
    cardImageUrl: "/games/nex11/neon-vault.webp",
    loadingImageUrl: "/brand/loading/neon-vault.webp",
  },
  {
    id: "rift-runner",
    slug: "rift-runner",
    title: "Rift Runner",
    subtitle: "Choose risk and break through the rift",
    badge: "NEX11",
    payout: "Up to 7.84×",
    emoji: "🚀",
    gradient: "from-[#051f35] via-[#35105f] to-[#090615]",
    glow: "rgba(167,139,250,0.42)",
    featured: true,
    afterSlug: "neon-vault",
    cardImageUrl: "/games/nex11/rift-runner.webp",
    loadingImageUrl: "/brand/loading/rift-runner.webp",
  },
  {
    id: "starfall",
    slug: "starfall",
    title: "Starfall",
    subtitle: "Choose three stars and match the draw",
    badge: "NEX11",
    payout: "Up to 12×",
    emoji: "✨",
    gradient: "from-[#101341] via-[#2b1457] to-[#120918]",
    glow: "rgba(251,191,36,0.35)",
    featured: true,
    afterSlug: "rift-runner",
    cardImageUrl: "/games/nex11/starfall.webp",
    loadingImageUrl: "/brand/loading/starfall.webp",
  },
];

// All roadmap games are now live — see lib/docs/new-games/games-roadmap.md.
export const SOON_GAMES: ComingSoonGame[] = [];

export const GAME_SLUGS = LIVE_GAMES.map((g) => g.slug);
export const LAUNCH_GAME_SLUGS: GameSlug[] = ["skyrise", "nexflight", "lucky-seven", "jhandi-munda", "colour-prediction", "nex-slots", "blackjack", "lucky-wheel", "neon-vault", "rift-runner", "starfall", FLIGHT_DECK.slug];

export function isGameSlug(value: string | null | undefined): value is GameSlug {
  return !!value && (GAME_SLUGS as string[]).includes(value);
}

export function parseGameParam(value: string | null | undefined): GameSlug | null {
  if (value === X111_FLY.urlSlug) return X111_FLY.slug;
  if (value === FLIGHT_DECK.urlSlug) return FLIGHT_DECK.slug;
  return isGameSlug(value) ? value : null;
}

export function gameLobbyHref(slug: GameSlug): string {
  if (slug === FLIGHT_DECK.slug) return `/?game=${FLIGHT_DECK.urlSlug}`;
  return `/?game=${slug === X111_FLY.slug ? X111_FLY.urlSlug : slug}`;
}

export function gameTitle(slug: GameSlug): string {
  return LIVE_GAMES.find((g) => g.slug === slug)?.title ?? "Game";
}

// ─── DB-backed registry (admin-controlled presentation + availability) ──────────
// The lobby now reads games from the `games` table via lib/games-registry.ts.
// These shared, client-safe types + the static fallback below let the lobby keep
// working before the table is seeded.

export type GameStatus = "live" | "coming_soon" | "maintenance" | "hidden";

export interface RegistryGame {
  slug: GameSlug;
  gameType: string;       // = game_rounds.game_type (differs from slug only for dice)
  title: string;
  subtitle: string;
  emoji: string;
  gradient: string;
  glow: string | null;
  payoutLabel: string | null;
  badge: string | null;
  featured: boolean;
  sortOrder: number;
  status: GameStatus;
  cardImageUrl: string | null;     // optional override of the coded SVG card art
  loadingImageUrl: string | null;
  bannerImageUrl: string | null;
}

// slug → the gameType string used in game_rounds / the server actions.
export const SLUG_TO_GAME_TYPE: Record<GameSlug, string> = {
  "dice-3d": "dice",
  skyrise: "skyrise",
  nexflight: "skyrise",
  "flight-deck": "flight-deck",
  coinflip: "coinflip",
  "hi-lo": "hi-lo",
  mines: "mines",
  limbo: "limbo",
  "dragon-tower": "dragon-tower",
  "tower-crash": "tower-crash",
  "andar-bahar": "andar-bahar",
  plinko: "plinko",
  keno: "keno",
  "jhandi-munda": "jhandi-munda",
  "nex-slots": "nex-slots",
  blackjack: "blackjack",
  "dragon-tiger": "dragon-tiger",
  "teen-patti": "teen-patti",
  "lucky-seven": "lucky-seven",
  "lucky-wheel": "lucky-wheel",
  "neon-vault": "neon-vault",
  "rift-runner": "rift-runner",
  starfall: "starfall",
  "colour-prediction": "colour-prediction",
};

export function coerceGameStatus(s: string): GameStatus {
  return s === "live" || s === "coming_soon" || s === "maintenance" || s === "hidden"
    ? s
    : "hidden";
}

// Lobby fallback derived from the static arrays — used when the `games` table is
// empty or unreachable, so the lobby (and seeding) always has a known-good baseline.
export function catalogueFallbackGames(): RegistryGame[] {
  const launchGames = new Set<GameSlug>(LAUNCH_GAME_SLUGS);
  const live: RegistryGame[] = LIVE_GAMES.map((g, i) => ({
    slug: g.slug,
    gameType: SLUG_TO_GAME_TYPE[g.slug],
    title: g.title,
    subtitle: g.subtitle,
    emoji: g.emoji,
    gradient: g.gradient,
    glow: g.glow ?? null,
    payoutLabel: g.payout ?? null,
    badge: g.badge ?? null,
    featured: g.featured ?? false,
    sortOrder: i,
    status: launchGames.has(g.slug) ? "live" : "hidden",
    cardImageUrl: g.cardImageUrl ?? null,
    loadingImageUrl: g.loadingImageUrl ?? null,
    bannerImageUrl: null,
  }));
  return live;
}
