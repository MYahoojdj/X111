"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { ColourPredictionArt, JhandiMundaArt } from "@/components/protected/game-card-art";
import { BRAND_NAME } from "@/lib/brand";
import { FLIGHT_DECK, X111_FLY } from "@/lib/games-catalogue";

function NexSlotsLoadingArt() {
  const balls = ["#10b981", "#e11d48", "#8b5cf6", "#f6d27a", "#e11d48"];
  return (
    <div className="relative h-full w-full overflow-hidden bg-[radial-gradient(circle_at_50%_38%,#4c1d78_0%,#1d102c_44%,#08070c_100%)]">
      <svg className="absolute inset-0 h-full w-full" viewBox="0 0 200 320" aria-hidden="true">
        <defs><radialGradient id="nsl-ball" cx="34%" cy="25%" r="75%"><stop stopColor="#fff" stopOpacity=".78" /><stop offset=".23" stopColor="#a78bfa" /><stop offset="1" stopColor="#4c1d95" /></radialGradient></defs>
        <g opacity=".16">{[-36, -18, 0, 18, 36].map((rotation) => <path key={rotation} d="M100 145 68 -80h64Z" fill="#ddd6fe" transform={`rotate(${rotation} 100 145)`} />)}</g>
        <rect x="17" y="82" width="166" height="122" rx="24" fill="#09090d" stroke="#f6d27a" strokeOpacity=".65" strokeWidth="2" />
        {balls.map((fill, reel) => [0, 1, 2].map((row) => <g key={`${reel}-${row}`} transform={`translate(${36 + reel * 32} ${105 + row * 38})`}><circle r="13" fill={reel === 2 && row === 1 ? "url(#nsl-ball)" : fill} stroke="#fff" strokeOpacity=".3" /><ellipse cx="-4" cy="-5" rx="5" ry="3" fill="#fff" opacity=".25" />{reel === 2 && row === 1 && <text y="7" textAnchor="middle" fill="#fff" stroke="#f6d27a" strokeWidth="1" paintOrder="stroke" fontSize="20" fontWeight="900">7</text>}</g>))}
        <text x="100" y="238" textAnchor="middle" fill="#f6d27a" fontSize="16" fontWeight="900" letterSpacing="4">NEX SLOTS</text>
      </svg>
    </div>
  );
}

// ─── Per-game config ──────────────────────────────────────────────────────────

// Every game has its own dedicated loader art. The five newest games used to
// borrow another game's image (Plinko showed the Aviator plane, Keno and Limbo
// showed dice, Dragon Tower showed Mines) — that's resolved. Games use either
// dedicated portrait art or a code-native cover when no image asset exists.
const GAME_CONFIG: Record<string, {
  bgImage?: string;         // portrait WebP from /brand/loading/
  art?: typeof JhandiMundaArt;
  accent: string;           // progress bar + glow colour
  name: string;
  tagline: string;
  backdrop?: string;
}> = {
  "dice-3d": {
    bgImage: "/brand/loading/dice-roll.webp",
    accent:  "#2b8cff",
    name:    "Dice 3D",
    tagline: "Predict the roll. Win up to 9,900×.",
  },
  "skyrise": {
    bgImage: "/brand/loading/sky-rise.webp",
    accent:  "#e0302a",
    name:    "Aviator",
    tagline: "Cash out before it crashes.",
  },
  [X111_FLY.slug]: {
    bgImage: X111_FLY.coverUrl,
    accent: X111_FLY.accent,
    name: X111_FLY.title,
    tagline: `${X111_FLY.subtitle}.`,
  },
  blackjack: {
    bgImage: "/games/blackjack/lounge.webp",
    accent: "#d5ae6f",
    name: "Blackjack",
    tagline: "Play to 21 against the dealer.",
  },
  "coinflip": {
    bgImage: "/brand/loading/coin-flip.webp",
    accent:  "#2b8cff",
    name:    "Coin Flip",
    tagline: "Heads or tails — pure chance.",
  },
  "hi-lo": {
    bgImage: "/brand/loading/cards.webp",
    accent:  "#2dd4bf",
    name:    "Hi-Lo",
    tagline: "Higher or lower — read the deck.",
  },
  "mines": {
    bgImage: "/brand/loading/mines.webp",
    accent:  "#5eead4",
    name:    "Mines",
    tagline: "One wrong step ends it all.",
  },
  "limbo": {
    bgImage: "/brand/loading/limbo.webp",
    accent:  "#22d3ee",
    name:    "Limbo",
    tagline: "Set a target. Let it fly.",
  },
  "dragon-tower": {
    bgImage: "/brand/loading/dragon-tower.webp",
    accent:  "#16aff9",
    name:    "Dragon Tower",
    tagline: "Climb high. Dodge the dragons.",
  },
  "tower-crash": {
    bgImage: "/brand/loading/tower-crash.webp",
    accent: "#ffd23d",
    name: "Tower Crash",
    tagline: "Build higher. Collect safely.",
  },
  "andar-bahar": {
    bgImage: "/brand/loading/andar-bahar.webp",
    accent:  "#10b981",
    name:    "Andar Bahar",
    tagline: "Pick a side. Andar or Bahar.",
  },
  "plinko": {
    bgImage: "/brand/loading/plinko.webp",
    accent:  "#a78bfa",
    name:    "Plinko",
    tagline: "Drop the ball. Ride the multiplier.",
  },
  "keno": {
    bgImage: "/brand/loading/keno.webp",
    // Art glow samples at #b279f4 (violet), so the old indigo #6366f1 clashed with
    // the title/progress drawn over it. violet-500 is the closest palette match.
    accent:  "#8b5cf6",
    name:    "Keno",
    tagline: "Pick your numbers. Match the draw.",
  },
  "dragon-tiger": {
    bgImage: "/brand/loading/dragon-tiger.webp",
    accent:  "#0a5df5",
    name:    "Dragon vs Tiger",
    tagline: "One card each. Higher wins.",
  },
  "teen-patti": {
    bgImage: "/brand/loading/teen-patti.webp",
    accent:  "#2c6ed4",
    name:    "Teen Patti",
    tagline: "Two hands. Best three cards win.",
  },
  "lucky-seven": {
    bgImage: "/brand/loading/lucky-seven.webp",
    accent:  "#f43f5e",
    name:    "Lucky Seven",
    tagline: "Two dice. Under, over or seven.",
  },
  "jhandi-munda": {
    art: JhandiMundaArt,
    accent: "#f6d27a",
    name: "Jhandi Munda",
    tagline: "Six dice. Match your symbol.",
  },
  "nex-slots": {
    art: NexSlotsLoadingArt,
    accent: "#f6d27a",
    name: "Nex Slots",
    tagline: "Five reels. Ten lines. Free spins.",
    backdrop: "radial-gradient(circle at 50% 38%,rgba(139,92,246,.38),transparent 36%),radial-gradient(circle at 38% 54%,rgba(16,185,129,.16),transparent 28%),radial-gradient(circle at 65% 54%,rgba(225,29,72,.16),transparent 28%),#08070c",
  },
  "colour-prediction": {
    art: ColourPredictionArt,
    accent: "#8b5cf6",
    name: "Colour Prediction",
    tagline: "One shared round. Pick your result.",
    backdrop: "radial-gradient(circle at 34% 35%,rgba(16,185,129,.24),transparent 32%),radial-gradient(circle at 68% 42%,rgba(225,29,72,.22),transparent 34%),radial-gradient(ellipse at 50% 48%,#321b58 0%,#160d22 50%,#07060b 100%)",
  },
  "lucky-wheel": {
    bgImage: "/brand/loading/lucky-wheel.webp",
    accent:  "#38bdf8",
    name:    "Lucky Wheel",
    tagline: "Red, black or green. Spin it.",
  },
  "neon-vault": {
    bgImage: "/brand/loading/neon-vault.webp",
    accent: "#22d3ee",
    name: "Neon Vault",
    tagline: "Five chambers. One reward core.",
  },
  "rift-runner": {
    bgImage: "/brand/loading/rift-runner.webp",
    accent: "#a78bfa",
    name: "Rift Runner",
    tagline: "Choose your risk. Break through.",
  },
  starfall: {
    bgImage: "/brand/loading/starfall.webp",
    accent: "#fbbf24",
    name: "Starfall",
    tagline: "Choose three. Match the stars.",
  },
};

// ─── Progress ring ────────────────────────────────────────────────────────────

function ProgressRing({ progress, accent }: { progress: number; accent: string }) {
  const R = 38;
  const C = 2 * Math.PI * R;
  const p = Math.max(0, Math.min(100, progress));
  return (
    <div className="relative flex h-[92px] w-[92px] items-center justify-center rounded-full border border-white/[0.12] bg-[#050b1a]/80 shadow-[0_14px_40px_rgba(0,0,0,0.6)] backdrop-blur-xl">
      <svg viewBox="0 0 92 92" className="absolute inset-0 -rotate-90">
        <circle cx="46" cy="46" r={R} fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth="4" />
        <circle
          cx="46"
          cy="46"
          r={R}
          fill="none"
          stroke={accent}
          strokeWidth="4"
          strokeLinecap="round"
          strokeDasharray={C}
          strokeDashoffset={C * (1 - p / 100)}
          style={{ transition: "stroke-dashoffset 300ms ease-out", filter: `drop-shadow(0 0 6px ${accent})` }}
        />
      </svg>
      <svg viewBox="0 0 24 24" className="relative ml-1 h-7 w-7 text-white" fill="currentColor">
        <path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5Z" />
      </svg>
    </div>
  );
}

// ─── GameLoadingScreen ────────────────────────────────────────────────────────
// Drop this anywhere above the Three.js game component.
// Pass `progress` 0–100 from useGameLoader(); screen fades out at 100.

export function FlightDeckEntryLoader() {
  return (
    <div data-app-width="wide" role="status" aria-label="Loading X111 Flight Deck" className="fixed inset-0 z-[100] grid place-items-center bg-bp-bg px-6">
      <div className="flex flex-col items-center gap-6">
        <Image src={FLIGHT_DECK.entryImageUrl} alt="Spribe" width={413} height={144} loading="eager" unoptimized className="h-auto w-[min(72vw,19rem)]" />
        <span aria-hidden="true" className="flex items-center gap-2.5">
          {[0, 120, 240].map((delay) => (
            <span key={delay} className="size-2.5 rounded-full bg-[#f72553] motion-safe:animate-bounce" style={{ animationDelay: `${delay}ms` }} />
          ))}
        </span>
      </div>
    </div>
  );
}

export function GameLoadingScreen({
  gameId,
  progress = 0,
}: {
  gameId: string;
  progress?: number;
}) {
  const [visible, setVisible] = useState(true);
  const cfg = GAME_CONFIG[gameId] ?? GAME_CONFIG["dice-3d"];
  const LoadingArt = cfg.art;

  // Fade out 200ms after reaching 100%
  useEffect(() => {
    if (progress >= 100) {
      const t = setTimeout(() => setVisible(false), 200);
      return () => clearTimeout(t);
    }
  }, [progress]);

  if (!visible) return null;

  return (
    <div
      data-app-width="wide"
      className="fixed inset-y-0 left-1/2 z-[100] flex w-full max-w-none -translate-x-1/2 flex-col items-center justify-center overflow-hidden bg-bp-bg"
      style={{
        opacity: progress >= 100 ? 0 : 1,
        transition: "opacity 350ms ease-out",
        pointerEvents: progress >= 100 ? "none" : "auto",
      }}
    >
      {/* Soft backdrop from image art or a CSS-only game cover. */}
      {cfg.bgImage ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={cfg.bgImage}
          alt=""
          className="absolute inset-0 h-full w-full scale-125 object-cover opacity-30 blur-3xl"
          draggable={false}
        />
      ) : (
        <div
          className="absolute inset-0"
          style={{ background: cfg.backdrop ?? "radial-gradient(circle at 50% 38%,rgba(246,210,122,.22),transparent 34%),radial-gradient(ellipse at 50% 48%,#174735 0%,#0b2118 48%,#050806 100%)" }}
        />
      )}
      <div
        className="absolute inset-0"
        style={{
          background: `radial-gradient(ellipse 70% 45% at 50% 42%, ${cfg.accent}33, transparent 70%), linear-gradient(180deg, rgba(5,11,26,0.7) 0%, rgba(5,11,26,0.95) 100%)`,
        }}
      />

      <span
        className="absolute top-0 pt-12 font-bp-mono text-[11px] font-bold uppercase tracking-[0.35em] text-white/40"
      >
        {BRAND_NAME}
      </span>

      {/* Poster */}
      <div className="relative">
        <div
          className={`relative h-[min(52dvh,440px)] max-w-[calc(100vw-2rem)] overflow-hidden rounded-[36px] border border-white/[0.14] ${gameId === X111_FLY.slug ? "aspect-[3/4]" : "aspect-[941/1672]"}`}
          style={{ boxShadow: `0 30px 80px rgba(0,0,0,0.6), 0 0 60px ${cfg.accent}40` }}
        >
          {cfg.bgImage ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={cfg.bgImage} alt="" className="h-full w-full object-cover" draggable={false} />
          ) : LoadingArt ? (
            <LoadingArt />
          ) : null}
          <div className="absolute inset-0 bg-gradient-to-t from-[#050b1a]/70 via-transparent to-transparent" />
        </div>
        <div className="absolute -bottom-12 left-1/2 -translate-x-1/2">
          <ProgressRing progress={progress} accent={cfg.accent} />
        </div>
      </div>

      {/* Title below */}
      <div className="relative mt-[72px] text-center">
        <p className="text-[26px] font-black leading-none tracking-tight text-white">{cfg.name}</p>
        <p className="mt-2 text-[12px] tracking-wide text-white/50">{cfg.tagline}</p>
        <span className="mt-3 inline-block rounded-full border border-white/[0.1] bg-white/[0.05] px-3 py-1 font-bp-mono text-[10px] font-bold uppercase tracking-[0.2em] text-white/50">
          {progress < 100 ? `${progress}%` : "Ready"} · Provably Fair
        </span>
      </div>
    </div>
  );
}

// ─── useGameLoader ────────────────────────────────────────────────────────────
// Simulates fast load to 85%, stalls until `ready` fires, then completes.
// Wire `ready` to your Three.js scene's onLoad/onReady callback.

export function useGameLoader(ready: boolean = false): number {
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    let current = 0;
    let raf: ReturnType<typeof setTimeout>;

    const tick = () => {
      const ceiling = ready ? 100 : 85;
      // Speed curve: fast early, slow near the ceiling
      const speed =
        current < 30 ? 5 :
        current < 60 ? 3 :
        current < 80 ? 1.5 :
        current < 85 ? 0.8 :
        ready ? 2 : 0;       // stall here until ready

      if (speed > 0) {
        current = Math.min(current + speed, ceiling);
        setProgress(Math.round(current));
      }

      if (current < ceiling) {
        raf = setTimeout(tick, 50);
      }
    };

    raf = setTimeout(tick, 80);
    return () => clearTimeout(raf);
  }, [ready]);

  return progress;
}
