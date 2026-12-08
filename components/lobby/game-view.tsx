"use client";

import dynamic from "next/dynamic";
import { FLIGHT_DECK, gameTitle, X111_FLY, type GameSlug } from "@/lib/games-catalogue";
import { FlightDeckEntryLoader, GameLoadingScreen, useGameLoader } from "@/components/games/game-loading-screen";
import { DragonTigerEntry, DRAGON_TIGER_ENTRY_IMAGES, loadDragonTigerGame } from "@/components/games/dragon-tiger/dragon-tiger-entry";
import { preloadAudio } from "@/lib/audio-manager";

// The per-game `app/protected/games/*/loading.tsx` files are route-level Suspense
// boundaries — they only render when Next NAVIGATES to those routes. Games opened
// from the lobby (`/?game=<slug>`) never navigate: they mount as a client overlay,
// so the usual loading UI is next/dynamic's `loading` option below. It used
// to be a bare spinner, which is why every game showed the generic "LOADING GAME…"
// instead of its own art. This renders the same branded screen the routes use.
function GameLoading({ slug }: { slug: GameSlug }) {
  // `ready` stays false — the loader climbs to 85% and holds there until the
  // chunk resolves and this component unmounts (same as the route loading.tsx).
  const progress = useGameLoader(false);
  return <GameLoadingScreen gameId={slug} progress={progress} />;
}

const loaderFor = (slug: GameSlug) => {
  const Loader = () => <GameLoading slug={slug} />;
  Loader.displayName = `GameLoading(${slug})`;
  return Loader;
};

// Lazy-load each heavy game client component only when selected — keeps the
// lobby (`/`) bundle light (Three.js etc. stay out of the initial load).
const loadDice3D = () => import("@/components/games/dice-3d/dice-3d-game").then((m) => m.Dice3DGame);
const loadSkyRise = () => import("@/components/games/skyrise/sky-rise-game").then((m) => m.SkyRiseGame);
const loadX111Fly = () => import("@/components/games/nexflight/nexflight-game").then((m) => m.X111FlyGame);
const loadFlightDeck = () => import("@/components/games/flight-deck/flight-deck-game").then((m) => m.FlightDeckGame);
const loadCoinflip = () => import("@/components/games/coin-flip/coinflip-game").then((m) => m.CoinflipGame);
const loadHiLo = () => import("@/components/games/hi-lo/hi-lo-game").then((m) => m.HiLoGame);
const loadMines = () => import("@/components/games/mines/mines-game");
const loadLimbo = () => import("@/components/games/limbo/limbo-game").then((m) => m.LimboGame);
const loadDragonTower = () => import("@/components/games/dragon-tower/dragon-tower-game").then((m) => m.DragonTowerGame);
const loadTowerCrash = () => import("@/components/games/tower-crash/tower-crash-game").then((m) => m.TowerCrashGame);
const loadAndarBahar = () => import("@/components/games/andar-bahar/andar-bahar-game").then((m) => m.AndarBaharGame);
const loadPlinko = () => import("@/components/games/plinko/plinko-game").then((m) => m.PlinkoGame);
const loadKeno = () => import("@/components/games/keno/keno-game").then((m) => m.KenoGame);
const loadTeenPatti = () => import("@/components/games/teen-patti/teen-patti-game").then((m) => m.TeenPattiGame);
const loadLuckySeven = () => import("@/components/games/lucky-seven/lucky-seven-game").then((m) => m.LuckySevenGame);
const loadJhandiMunda = () => import("@/components/games/jhandi-munda/jhandi-munda-game").then((m) => m.JhandiMundaGame);
const loadNexSlots = () => import("@/components/games/nex-slots/nex-slots-game").then((m) => m.NexSlotsGame);
const loadBlackjack = () => import("@/components/games/blackjack/blackjack-game").then((m) => m.BlackjackGame);
const loadColourPrediction = () => import("@/components/games/colour-prediction/colour-prediction-game").then((m) => m.ColourPredictionGame);
const loadLuckyWheel = () => import("@/components/games/lucky-wheel/lucky-wheel-game").then((m) => m.LuckyWheelGame);
const loadNeonVault = () => import("@/components/games/nex11/next-gen-games").then((m) => m.NeonVaultGame);
const loadRiftRunner = () => import("@/components/games/nex11/next-gen-games").then((m) => m.RiftRunnerGame);
const loadStarfall = () => import("@/components/games/nex11/next-gen-games").then((m) => m.StarfallGame);

const Dice3DGame = dynamic(
  loadDice3D,
  { ssr: false, loading: loaderFor("dice-3d") },
);
const SkyRiseGame = dynamic(
  loadSkyRise,
  { ssr: false, loading: loaderFor("skyrise") },
);
const X111FlyGame = dynamic(loadX111Fly, { ssr: false, loading: loaderFor(X111_FLY.slug) });
const FlightDeckGame = dynamic(loadFlightDeck, { ssr: false, loading: FlightDeckEntryLoader });
const BlackjackGame = dynamic(loadBlackjack, { ssr: false, loading: loaderFor("blackjack") });
const CoinflipGame = dynamic(
  loadCoinflip,
  { ssr: false, loading: loaderFor("coinflip") },
);
const HiLoGame = dynamic(
  loadHiLo,
  { ssr: false, loading: loaderFor("hi-lo") },
);
const MinesGame = dynamic(loadMines, {
  ssr: false,
  loading: loaderFor("mines"),
});
const LimboGame = dynamic(
  loadLimbo,
  { ssr: false, loading: loaderFor("limbo") },
);
const DragonTowerGame = dynamic(
  loadDragonTower,
  { ssr: false, loading: loaderFor("dragon-tower") },
);
const TowerCrashGame = dynamic(loadTowerCrash, { ssr: false, loading: loaderFor("tower-crash") });
const AndarBaharGame = dynamic(
  loadAndarBahar,
  { ssr: false, loading: loaderFor("andar-bahar") },
);
const PlinkoGame = dynamic(
  loadPlinko,
  { ssr: false, loading: loaderFor("plinko") },
);
const KenoGame = dynamic(
  loadKeno,
  { ssr: false, loading: loaderFor("keno") },
);
const TeenPattiGame = dynamic(
  loadTeenPatti,
  { ssr: false, loading: loaderFor("teen-patti") },
);

const LuckySevenGame = dynamic(
  loadLuckySeven,
  { ssr: false, loading: loaderFor("lucky-seven") },
);
const JhandiMundaGame = dynamic(
  loadJhandiMunda,
  { ssr: false, loading: loaderFor("jhandi-munda") },
);
const NexSlotsGame = dynamic(
  loadNexSlots,
  { ssr: false, loading: loaderFor("nex-slots") },
);
const ColourPredictionGame = dynamic(
  loadColourPrediction,
  { ssr: false, loading: loaderFor("colour-prediction") },
);
const LuckyWheelGame = dynamic(
  loadLuckyWheel,
  { ssr: false, loading: loaderFor("lucky-wheel") },
);
const NeonVaultGame = dynamic(loadNeonVault, { ssr: false, loading: loaderFor("neon-vault") });
const RiftRunnerGame = dynamic(loadRiftRunner, { ssr: false, loading: loaderFor("rift-runner") });
const StarfallGame = dynamic(loadStarfall, { ssr: false, loading: loaderFor("starfall") });

const PRELOADERS: Partial<Record<GameSlug, () => Promise<unknown>>> = {
  "dice-3d": loadDice3D,
  skyrise: loadSkyRise,
  nexflight: loadX111Fly,
  [FLIGHT_DECK.slug]: loadFlightDeck,
  coinflip: loadCoinflip,
  "hi-lo": loadHiLo,
  mines: loadMines,
  limbo: loadLimbo,
  "dragon-tower": loadDragonTower,
  "tower-crash": loadTowerCrash,
  "andar-bahar": loadAndarBahar,
  plinko: loadPlinko,
  keno: loadKeno,
  "jhandi-munda": loadJhandiMunda,
  "nex-slots": loadNexSlots,
  blackjack: loadBlackjack,
  "colour-prediction": loadColourPrediction,
  "dragon-tiger": loadDragonTigerGame,
  "teen-patti": loadTeenPatti,
  "lucky-seven": loadLuckySeven,
  "lucky-wheel": loadLuckyWheel,
  "neon-vault": loadNeonVault,
  "rift-runner": loadRiftRunner,
  starfall: loadStarfall,
};

const PRELOAD_ASSETS: Partial<Record<GameSlug, { images: string[]; audio: string[] }>> = {
  "dragon-tiger": {
    images: Object.values(DRAGON_TIGER_ENTRY_IMAGES),
    audio: [],
  },
  blackjack: { images: ["/games/blackjack/lounge.webp"], audio: [] },
  skyrise: {
    images: ["/brand/loading/sky-rise.webp"],
    audio: ["/sounds/skyrise/bg-sound.mp3", "/sounds/button-click.mp3"],
  },
  nexflight: {
    images: [X111_FLY.coverUrl],
    audio: ["/sounds/skyrise/bg-sound.mp3", "/sounds/button-click.mp3"],
  },
  [FLIGHT_DECK.slug]: {
    images: [FLIGHT_DECK.entryImageUrl, FLIGHT_DECK.headerImageUrl, FLIGHT_DECK.roundAircraftUrl, FLIGHT_DECK.roundWordmarkUrl],
    audio: ["/sounds/skyrise/bg-sound.mp3", "/sounds/win.mp3"],
  },
  "lucky-seven": {
    images: ["/brand/loading/lucky-seven.webp"],
    audio: ["/sounds/dice-roll/dice-roll.mp3", "/sounds/dice-roll/bg-sound.mp3", "/sounds/win.mp3", "/sounds/loss.mp3"],
  },
  "jhandi-munda": {
    images: [],
    audio: ["/sounds/dice-roll/dice-roll.mp3", "/sounds/win.mp3", "/sounds/loss.mp3", "/sounds/button-click.mp3"],
  },
  "nex-slots": {
    images: [],
    audio: ["/sounds/dice-roll/dice-roll.mp3", "/sounds/win.mp3", "/sounds/loss.mp3", "/sounds/button-click.mp3"],
  },
  "colour-prediction": {
    images: [],
    audio: ["/sounds/button-click.mp3", "/sounds/win.mp3", "/sounds/loss.mp3"],
  },
  "lucky-wheel": {
    images: ["/brand/loading/lucky-wheel.webp"],
    audio: ["/sounds/button-click.mp3", "/sounds/win.mp3", "/sounds/loss.mp3"],
  },
  "neon-vault": {
    images: ["/brand/loading/neon-vault.webp", "/games/nex11/neon-vault.webp"],
    audio: [],
  },
  "rift-runner": {
    images: ["/brand/loading/rift-runner.webp", "/games/nex11/rift-runner.webp"],
    audio: [],
  },
  starfall: {
    images: ["/brand/loading/starfall.webp", "/games/nex11/starfall.webp"],
    audio: [],
  },
  "tower-crash": {
    images: ["/brand/loading/tower-crash.webp", "/games/tower-crash/cover.webp", "/games/tower-crash/clouds.webp", "/games/tower-crash/city.webp", "/games/tower-crash/hills.webp", "/games/tower-crash/yard.webp"],
    audio: ["/sounds/tower-crash/music.wav", "/sounds/tower-crash/release.wav", "/sounds/tower-crash/land-1.wav", "/sounds/tower-crash/collect.wav", "/sounds/tower-crash/crash.wav"],
  },
};

export function preloadGame(slug: GameSlug) {
  void PRELOADERS[slug]?.().catch(() => {});
  if (typeof window === "undefined") return;
  const assets = PRELOAD_ASSETS[slug];
  for (const src of assets?.images ?? []) {
    const image = new Image();
    image.decoding = "async";
    image.src = src;
  }
  preloadAudio(assets?.audio ?? []);
}

function renderGame(slug: GameSlug, initialBalance: number, userName?: string, avatarUrl?: string) {
  switch (slug) {
    case "dice-3d":
      return <Dice3DGame initialBalance={initialBalance} />;
    case "skyrise":
      return <SkyRiseGame initialBalance={initialBalance} userName={userName} />;
    case "nexflight":
      return <X111FlyGame initialBalance={initialBalance} userName={userName} />;
    case FLIGHT_DECK.slug:
      return <FlightDeckGame userName={userName} avatarUrl={avatarUrl} walletBalance={initialBalance} />;
    case "coinflip":
      return <CoinflipGame initialBalance={initialBalance} />;
    case "hi-lo":
      return <HiLoGame initialBalance={initialBalance} />;
    case "mines":
      return <MinesGame initialBalance={initialBalance} />;
    case "limbo":
      return <LimboGame initialBalance={initialBalance} />;
    case "dragon-tower":
      return <DragonTowerGame initialBalance={initialBalance} />;
    case "tower-crash":
      return <TowerCrashGame initialBalance={initialBalance} />;
    case "andar-bahar":
      return <AndarBaharGame initialBalance={initialBalance} />;
    case "plinko":
      return <PlinkoGame initialBalance={initialBalance} />;
    case "keno":
      return <KenoGame initialBalance={initialBalance} />;
    case "jhandi-munda":
      return <JhandiMundaGame initialBalance={initialBalance} />;
    case "nex-slots":
      return <NexSlotsGame initialBalance={initialBalance} />;
    case "blackjack":
      return <BlackjackGame initialBalance={initialBalance} />;
    case "colour-prediction":
      return <ColourPredictionGame initialBalance={initialBalance} />;
    case "dragon-tiger":
      return <DragonTigerEntry initialBalance={initialBalance} userName={userName} avatarUrl={avatarUrl} />;
    case "teen-patti":
      return <TeenPattiGame initialBalance={initialBalance} userName={userName} avatarUrl={avatarUrl} />;
    case "lucky-seven":
      return <LuckySevenGame initialBalance={initialBalance} />;
    case "lucky-wheel":
      return <LuckyWheelGame initialBalance={initialBalance} />;
    case "neon-vault":
      return <NeonVaultGame initialBalance={initialBalance} />;
    case "rift-runner":
      return <RiftRunnerGame initialBalance={initialBalance} />;
    case "starfall":
      return <StarfallGame initialBalance={initialBalance} />;
    default:
      return null;
  }
}

export function GameView({
  slug,
  initialBalance,
  userName,
  avatarUrl,
}: {
  slug: GameSlug;
  initialBalance: number;
  userName?: string;
  avatarUrl?: string;
}) {
  // The game's own wrapper provides the back-to-lobby control (with a confirm
  // prompt); browser/Android back also closes the overlay via popstate.
  return (
    <div className="relative min-h-full">
      {renderGame(slug, initialBalance, userName, avatarUrl)}
      <span className="sr-only">{gameTitle(slug)}</span>
    </div>
  );
}
