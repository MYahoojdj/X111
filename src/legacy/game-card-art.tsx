/* oxlint-disable react/only-export-components */
// Coded cover art for each game card on the lobby page.
//
// Visual language — "neon-glass on deep navy": every cover is one large,
// glassy hero object with a rim light, a soft radial blue/cyan glow behind it,
// a faint fading grid + dust, and 2–3 floating accents.
//
// Composition rules (cards are 4/5 posters in the grid and a wide h-52 rail
// card; the SVG uses `slice`, and a gradient darkens the lower ~35% for the
// title): the viewBox is 200×160, the hero is centred on (100, ~66) and stays
// inside x 56–144 / y 30–104, so it survives both crops.
//
// All ids are prefixed by the cover slug so several covers can live on one
// page without gradient/filter collisions. Pure SVG, no images; the light
// float/twinkle animation is disabled under prefers-reduced-motion.
import Image from "./Image";
import type { FC, ReactNode } from "react";
import { SymbolArt } from "./symbol-art";

// Round trig output to 2dp: Math.cos/sin can differ by an ULP between the
// server's V8 and the browser's, which shows up as a hydration mismatch.
const r2 = (n: number) => Math.round(n * 100) / 100;
const url = (s: string, n: string) => `url(#${s}-${n})`;

const DUST: [number, number, number][] = [
  [22, 24, 0.9], [48, 118, 0.7], [170, 30, 1], [184, 96, 0.8], [34, 70, 0.6],
  [150, 128, 0.9], [78, 16, 0.7], [126, 20, 0.6], [12, 110, 0.8], [190, 62, 0.7],
  [60, 140, 0.6], [112, 146, 0.7], [96, 8, 0.8], [164, 60, 0.6], [176, 140, 0.7],
];
const DUST_COLORS = ["#ffffff", "#7ff3ff", "#9db8ff"];

const ANIM_CSS =
  "@keyframes pn-float{0%,100%{transform:translateY(0)}50%{transform:translateY(-3px)}}" +
  "@keyframes pn-tw{0%,100%{opacity:.3}50%{opacity:1}}" +
  "@media (prefers-reduced-motion:no-preference){" +
  ".pn-fa{animation:pn-float 5s ease-in-out infinite}" +
  ".pn-fb{animation:pn-float 6.5s ease-in-out -2s infinite}" +
  ".pn-tw{animation:pn-tw 3s ease-in-out infinite}}";

/** Four-point sparkle. */
function Spark({ x, y, r = 5, fill = "#ffffff", twinkle = true }: { x: number; y: number; r?: number; fill?: string; twinkle?: boolean }) {
  const k = r * 0.18;
  return (
    <path
      className={twinkle ? "pn-tw" : undefined}
      d={`M${x} ${y - r}Q${x + k} ${y - k} ${x + r} ${y}Q${x + k} ${y + k} ${x} ${y + r}Q${x - k} ${y + k} ${x - r} ${y}Q${x - k} ${y - k} ${x} ${y - r}Z`}
      fill={fill}
    />
  );
}

/** Shared stage: navy backdrop, radial glow, fading grid, dust, then the hero. */
function Cover({
  s, glow = ["#2b8cff", "#22d3ee"], defs, children,
}: {
  s: string;
  glow?: [string, string] | string[];
  defs?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div
      className="relative h-full w-full overflow-hidden"
      style={{ background: "radial-gradient(ellipse 90% 70% at 50% 40%, #0a1a3d 0%, #060e24 55%, #040913 100%)" }}
    >
      <svg
        className="absolute inset-0 h-full w-full"
        viewBox="0 0 200 160"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
      >
        <defs>
          <style>{ANIM_CSS}</style>
          <radialGradient id={`${s}-glow`} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={glow[0]} stopOpacity="0.55" />
            <stop offset="45%" stopColor={glow[1]} stopOpacity="0.16" />
            <stop offset="100%" stopColor={glow[1]} stopOpacity="0" />
          </radialGradient>
          <linearGradient id={`${s}-rim`} gradientUnits="userSpaceOnUse" x1="40" y1="20" x2="160" y2="110">
            <stop offset="0%" stopColor="#c8f6ff" />
            <stop offset="50%" stopColor="#4aa3ff" />
            <stop offset="100%" stopColor="#8b7cff" />
          </linearGradient>
          <pattern id={`${s}-grid`} width="12" height="12" patternUnits="userSpaceOnUse">
            <path d="M12 0H0V12" fill="none" stroke="rgba(130,180,255,0.1)" strokeWidth="0.5" />
          </pattern>
          <radialGradient id={`${s}-fade`} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#fff" stopOpacity="1" />
            <stop offset="100%" stopColor="#fff" stopOpacity="0" />
          </radialGradient>
          <mask id={`${s}-mask`}>
            <rect x="-100" y="-100" width="400" height="360" fill={url(s, "fade")} />
          </mask>
          <filter id={`${s}-bl`} x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="3" />
          </filter>
          {defs}
        </defs>

        <rect x="-100" y="-100" width="400" height="360" fill={url(s, "grid")} mask={url(s, "mask")} />
        <ellipse cx="100" cy="68" rx="96" ry="76" fill={url(s, "glow")} />

        {DUST.map(([x, y, r], i) => (
          <circle key={i} cx={x} cy={y} r={r} fill={DUST_COLORS[i % 3]} opacity={0.35 + (i % 3) * 0.15}
            className={i % 3 === 0 ? "pn-tw" : undefined} />
        ))}

        {children}
      </svg>
    </div>
  );
}

// ───────────────────────── DICE ─────────────────────────
export function DiceArt() {
  const s = "dice";
  const top = (a: number, b: number): [number, number] => [70 + 30 * (a + b), 51 + 17 * (b - a)];
  const left = (a: number, b: number): [number, number] => [70 + 30 * a, 51 + 17 * a + 34 * b];
  const right = (a: number, b: number): [number, number] => [100 + 30 * a, 68 - 17 * a + 34 * b];
  const hex = "100,34 130,51 130,85 100,102 70,85 70,51";
  const pipTop: [number, number][] = [[0.3, 0.3], [0.7, 0.7], [0.5, 0.5], [0.3, 0.7], [0.7, 0.3]];
  const pipLeft: [number, number][] = [[0.3, 0.25], [0.7, 0.75]];
  const pipRight: [number, number][] = [[0.25, 0.2], [0.5, 0.5], [0.75, 0.8]];
  return (
    <Cover
      s={s}
      defs={
        <>
          <linearGradient id={`${s}-t`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#f0fbff" /><stop offset="100%" stopColor="#7cc4ff" />
          </linearGradient>
          <linearGradient id={`${s}-l`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#3d9bff" stopOpacity="0.92" /><stop offset="100%" stopColor="#1740b8" stopOpacity="0.95" />
          </linearGradient>
          <linearGradient id={`${s}-r`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#2250d0" stopOpacity="0.95" /><stop offset="100%" stopColor="#0b1f6b" stopOpacity="0.98" />
          </linearGradient>
        </>
      }
    >
      <ellipse cx="100" cy="106" rx="34" ry="5.5" fill="#22d3ee" opacity="0.3" filter={url(s, "bl")} />
      <polygon points={hex} fill="none" stroke="#22d3ee" strokeWidth="5" opacity="0.5" filter={url(s, "bl")} />
      <polygon points="70,51 100,68 100,102 70,85" fill={url(s, "l")} />
      <polygon points="130,51 130,85 100,102 100,68" fill={url(s, "r")} />
      <polygon points="100,34 130,51 100,68 70,51" fill={url(s, "t")} />
      {/* inner glass sheen */}
      <polygon points="74,56 98,70 98,84 74,70" fill="#fff" opacity="0.08" />
      {/* pips */}
      {pipTop.map(([a, b], i) => {
        const [x, y] = top(a, b);
        return <ellipse key={`t${i}`} cx={x} cy={y} rx="3.4" ry="2" fill="#1c55d6" />;
      })}
      {pipLeft.map(([a, b], i) => {
        const [x, y] = left(a, b);
        return <ellipse key={`l${i}`} cx={x} cy={y} rx="2.8" ry="3.6" fill="#e6fbff" opacity="0.92" />;
      })}
      {pipRight.map(([a, b], i) => {
        const [x, y] = right(a, b);
        return <ellipse key={`r${i}`} cx={x} cy={y} rx="2.8" ry="3.6" fill="#7ff3ff" opacity="0.9" />;
      })}
      {/* rim light */}
      <polygon points={hex} fill="none" stroke={url(s, "rim")} strokeWidth="1.4" strokeLinejoin="round" />
      <polyline points="70,51 100,68 130,51" fill="none" stroke="#fff" strokeOpacity="0.55" strokeWidth="0.8" />
      <line x1="100" y1="68" x2="100" y2="102" stroke="#9fe9ff" strokeOpacity="0.5" strokeWidth="0.8" />
      {/* floating accents */}
      <g className="pn-fa">
        <rect x="42" y="38" width="12" height="12" rx="3" transform="rotate(18 48 44)" fill="#22d3ee" fillOpacity="0.08" stroke="#7ff3ff" strokeOpacity="0.7" strokeWidth="0.9" />
      </g>
      <g className="pn-fb">
        <rect x="148" y="84" width="9" height="9" rx="2.5" transform="rotate(-14 152 88)" fill="#8b7cff" fillOpacity="0.12" stroke="#a89bff" strokeOpacity="0.7" strokeWidth="0.9" />
      </g>
      <Spark x={152} y={42} r={6} fill="#c8f6ff" />
      <Spark x={52} y={92} r={4} fill="#7ff3ff" />
    </Cover>
  );
}

// ───────────────────────── SKYRISE ─────────────────────────
export function SkyRiseArt() {
  // A poster of the in-game stage: violet sunburst sky, the red plane climbing
  // on its signature trail, and the big white live multiplier. Matches what
  // players actually see in the round instead of the old all-red look.
  //
  // RESPONSIVENESS — the card box has a FIXED height (h-52 featured, h-36 grid)
  // inside a column that grows from ~288px to 568px wide, so its aspect ratio
  // swings from ~1.39:1 up to ~2.73:1. `slice` scales to cover, so a wide/short
  // viewBox (the old 320×128) got cropped HORIZONTALLY on phones and cut the
  // plane and the multiplier off. The viewBox is therefore tall — 320×232, the
  // narrowest box's aspect — and every focal element (trail tip, plane, readout)
  // sits inside y 60–172: the middle band that still survives at 2.73:1. Sky
  // decor fills the rest and is safe to crop at any size.
  const r2 = (n: number) => Math.round(n * 100) / 100;
  // Ray convergence sits above the climb (not on it — the pinch point reads as
  // a seam if it lands on the trail) and inside the desktop band.
  const CX = 160, CY = 86;
  // Sunburst rays from the stage centre (trig rounded to 2dp → SSR-safe).
  // +7° offset: with rays starting at 0° one edge runs dead horizontal across
  // the whole card and reads as a seam.
  const rays = Array.from({ length: 12 }, (_, k) => {
    const a0 = ((k * 30 + 7) * Math.PI) / 180;
    const a1 = ((k * 30 + 21) * Math.PI) / 180;
    return {
      x0: r2(CX + Math.cos(a0) * 300), y0: r2(CY + Math.sin(a0) * 300),
      x1: r2(CX + Math.cos(a1) * 300), y1: r2(CY + Math.sin(a1) * 300),
    };
  });
  const stars: [number, number, number][] = [
    [30, 26, 1], [70, 52, 0.8], [120, 16, 1.1], [210, 22, 0.9], [268, 38, 1.1],
    [302, 18, 0.8], [296, 104, 1], [44, 100, 0.9], [104, 74, 0.7], [252, 84, 0.9],
    [18, 148, 0.9], [148, 200, 0.8], [286, 168, 1], [232, 212, 0.9], [86, 178, 0.7],
    [174, 60, 0.8], [122, 128, 0.7], [310, 224, 0.9],
  ];
  return (
    <div
      className="relative w-full h-full overflow-hidden"
      style={{ background: "radial-gradient(ellipse 80% 70% at 62% 38%, #0b3a78 0%, #082a5a 38%, #061633 70%, #040b1c 100%)" }}
    >
      <svg
        className="absolute inset-0 w-full h-full"
        viewBox="0 0 320 232"
        preserveAspectRatio="xMidYMid slice"
      >
        <defs>
          {/* Fades out well before the bottom of the (tall) path box so the
              area under the curve stays a glow, not a solid block, on phones. */}
          <linearGradient id="sk-trail" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%"   stopColor="#22d3ee" stopOpacity="0.6"/>
            <stop offset="55%"  stopColor="#2b8cff" stopOpacity="0.16"/>
            <stop offset="100%" stopColor="#1648c4" stopOpacity="0"/>
          </linearGradient>
          <pattern id="sk-grid" width="16" height="16" patternUnits="userSpaceOnUse">
            <path d="M16 0H0V16" fill="none" stroke="rgba(130,200,255,0.10)" strokeWidth="0.6" />
          </pattern>
          <radialGradient id="sk-orb" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#7ff3ff" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#7ff3ff" stopOpacity="0" />
          </radialGradient>
        </defs>

        <rect x="0" y="0" width="320" height="232" fill="url(#sk-grid)" />
        <circle cx="228" cy="62" r="70" fill="url(#sk-orb)" />
        {/* Cyan sunburst rays */}
        {rays.map((r, i) => (
          <polygon
            key={i}
            points={`${CX},${CY} ${r.x0},${r.y0} ${r.x1},${r.y1}`}
            fill={i % 2 === 0 ? "rgba(110,200,255,0.085)" : "rgba(255,255,255,0.015)"}
          />
        ))}

        {/* Stars */}
        {stars.map(([x, y, r], i) => (
          <circle key={i} cx={x} cy={y} r={r} fill="rgba(200,240,255,0.7)" />
        ))}

        {/* The climb trail: filled area + glowing edge. The fill runs off the
            bottom of the viewBox so the trail stays grounded on tall (phone)
            cards, where the whole 232-unit height is visible. */}
        <path d="M 16 170 C 74 166, 138 146, 190 92 L 150 232 L 16 232 Z" fill="url(#sk-trail)" opacity="0.55" />
        <path d="M 16 170 C 74 166, 138 146, 190 92" fill="none" stroke="#5fd8ff" strokeWidth="2.5" strokeLinecap="round"
          style={{ filter: "drop-shadow(0 0 7px rgba(34,211,238,0.9))" }} />

        {/* Live multiplier — the white readout players watch */}
        <text x="252" y="142" textAnchor="middle" fill="#ffffff" fontSize="30" fontWeight="900"
          fontFamily="'JetBrains Mono','Fira Code',monospace"
          style={{ filter: "drop-shadow(0 0 12px rgba(255,255,255,0.45))" }}>
          2.85×
        </text>
        <text x="252" y="158" textAnchor="middle" fill="rgba(255,255,255,0.38)" fontSize="8" fontWeight="700" letterSpacing="3">
          FLYING
        </text>

        {/* ── PLANE ── the exact in-game sprite (same asset the round renders),
            small, anchored at the trail tip with a slight climb tilt, fully
            inside the safe band so the propeller never clips. */}
        <g transform="translate(190,92) rotate(-8)">
          <image
            href="/planes/plane-1.svg"
            x="-4" y="-28" width="66" height="32.6"
            style={{ filter: "drop-shadow(0 0 8px rgba(229,5,57,0.55))" }}
          />
        </g>

      </svg>
    </div>
  );
}

export function CoinFlipArt() {
  const s = "coin";
  const star = Array.from({ length: 10 }, (_, i) => {
    const a = (-90 + i * 36) * (Math.PI / 180);
    const rad = i % 2 === 0 ? 13 : 5.5;
    return `${r2(100 + Math.cos(a) * rad * 0.75)},${r2(66 + Math.sin(a) * rad)}`;
  }).join(" ");
  return (
    <Cover
      s={s}
      glow={["#4aa3ff", "#8b7cff"]}
      defs={
        <>
          <radialGradient id={`${s}-face`} cx="32%" cy="26%" r="80%">
            <stop offset="0%" stopColor="#f2fbff" /><stop offset="42%" stopColor="#6fb4ff" /><stop offset="100%" stopColor="#1f56d6" />
          </radialGradient>
          <linearGradient id={`${s}-edge`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#3a78e8" /><stop offset="100%" stopColor="#0c2a8a" />
          </linearGradient>
          <linearGradient id={`${s}-star`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#ffffff" /><stop offset="100%" stopColor="#bfe0ff" />
          </linearGradient>
        </>
      }
    >
      <ellipse cx="102" cy="106" rx="30" ry="5" fill="#4aa3ff" opacity="0.32" filter={url(s, "bl")} />
      {/* flip trajectory */}
      <path d="M40 100 Q44 54 76 38" fill="none" stroke="#7ff3ff" strokeOpacity="0.55" strokeWidth="1.1" strokeDasharray="1.5 4" strokeLinecap="round" />
      <g transform="rotate(-16 100 66)">
        <ellipse cx="103" cy="66" rx="24" ry="32" fill="#4aa3ff" opacity="0.4" filter={url(s, "bl")} />
        <ellipse cx="107" cy="66" rx="24" ry="32" fill={url(s, "edge")} />
        <rect x="100" y="34" width="7" height="64" fill={url(s, "edge")} />
        <ellipse cx="100" cy="66" rx="24" ry="32" fill={url(s, "face")} />
        <ellipse cx="100" cy="66" rx="24" ry="32" fill="none" stroke={url(s, "rim")} strokeWidth="1.6" />
        <ellipse cx="100" cy="66" rx="17" ry="24" fill="none" stroke="#fff" strokeOpacity="0.55" strokeWidth="1" />
        <polygon points={star} fill={url(s, "star")} stroke="#1f56d6" strokeOpacity="0.4" strokeWidth="0.6" strokeLinejoin="round" />
        <path d="M80 52 Q86 36 104 36 Q90 42 84 60Z" fill="#fff" opacity="0.35" />
      </g>
      {/* mini coin + sparks */}
      <g className="pn-fa">
        <ellipse cx="157" cy="47" rx="8" ry="9" fill={url(s, "face")} stroke={url(s, "rim")} strokeWidth="1" />
        <ellipse cx="157" cy="47" rx="4.8" ry="5.6" fill="none" stroke="#fff" strokeOpacity="0.5" strokeWidth="0.7" />
      </g>
      <Spark x={50} y={44} r={5} fill="#c8f6ff" />
      <Spark x={146} y={90} r={4} fill="#9db8ff" />
    </Cover>
  );
}

// ───────────────────────── HI-LO ─────────────────────────
export function CardsArt() {
  const s = "hilo";
  return (
    <Cover
      s={s}
      glow={["#2b8cff", "#8b7cff"]}
      defs={
        <>
          <linearGradient id={`${s}-front`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#f4faff" /><stop offset="100%" stopColor="#a9d2ff" />
          </linearGradient>
          <linearGradient id={`${s}-back`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#1c3fa0" /><stop offset="100%" stopColor="#0a1a4d" />
          </linearGradient>
        </>
      }
    >
      <ellipse cx="100" cy="106" rx="40" ry="5" fill="#2b8cff" opacity="0.28" filter={url(s, "bl")} />
      {/* back card — LOW */}
      <g transform="rotate(-14 94 68)">
        <rect x="72" y="36" width="44" height="64" rx="6" fill="#22d3ee" opacity="0.25" filter={url(s, "bl")} />
        <rect x="72" y="36" width="44" height="64" rx="6" fill={url(s, "back")} stroke={url(s, "rim")} strokeWidth="1.2" />
        <rect x="77" y="41" width="34" height="54" rx="3.5" fill="none" stroke="#7fb4ff" strokeOpacity="0.25" strokeWidth="0.7" />
        <path d="M85 62 L94 71 L103 62" fill="none" stroke="#7ff3ff" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M85 72 L94 81 L103 72" fill="none" stroke="#7ff3ff" strokeOpacity="0.45" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
      </g>
      {/* front card — HIGH */}
      <g transform="rotate(11 106 66)">
        <rect x="84" y="34" width="44" height="64" rx="6" fill="#4aa3ff" opacity="0.3" filter={url(s, "bl")} />
        <rect x="84" y="34" width="44" height="64" rx="6" fill={url(s, "front")} stroke="#fff" strokeOpacity="0.8" strokeWidth="1" />
        <text x="89" y="47" fill="#1f56d6" fontSize="9" fontWeight="900" fontFamily="Georgia,serif">A</text>
        <path d="M96 72 L106 62 L116 72" fill="none" stroke="#1f6bff" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M96 63 L106 53 L116 63" fill="none" stroke="#1f6bff" strokeOpacity="0.4" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
      </g>
      {/* up / down pill */}
      <g className="pn-fa">
        <rect x="142" y="46" width="16" height="40" rx="8" fill="#0a1a45" fillOpacity="0.6" stroke={url(s, "rim")} strokeWidth="0.9" />
        <path d="M146 58 L150 53 L154 58" fill="none" stroke="#7ff3ff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M146 74 L150 79 L154 74" fill="none" stroke="#a89bff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      </g>
      <Spark x={50} y={46} r={5} fill="#c8f6ff" />
      <Spark x={52} y={92} r={3.5} fill="#7ff3ff" />
    </Cover>
  );
}

// ───────────────────────── MINES ─────────────────────────
export function MinesArt() {
  const s = "mines";
  const lit = new Set(["0-1", "3-3", "1-4", "2-0"]);
  const tiles: ReactNode[] = [];
  for (let j = 0; j < 4; j++) {
    for (let i = 0; i < 5; i++) {
      const on = lit.has(`${j}-${i}`);
      tiles.push(
        <rect key={`${j}-${i}`} x={45 + i * 22} y={36 + j * 17} width="18" height="13" rx="3"
          fill={on ? "#22d3ee" : "#2a5ab8"} fillOpacity={on ? 0.16 : 0.16}
          stroke={on ? "#7ff3ff" : "#78a8ff"} strokeOpacity={on ? 0.75 : 0.22} strokeWidth={on ? 1 : 0.7} />,
      );
    }
  }
  const outline = "80,40 120,40 136,58 100,102 64,58";
  return (
    <Cover
      s={s}
      glow={["#22b8ff", "#2b8cff"]}
      defs={
        <>
          <linearGradient id={`${s}-fa`} x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stopColor="#8fdcff" /><stop offset="100%" stopColor="#3d9bff" /></linearGradient>
          <linearGradient id={`${s}-fb`} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#f2fdff" /><stop offset="100%" stopColor="#9fe9ff" /></linearGradient>
          <linearGradient id={`${s}-fc`} x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stopColor="#4a9bff" /><stop offset="100%" stopColor="#1f5be0" /></linearGradient>
          <linearGradient id={`${s}-fd`} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#3a86ff" /><stop offset="100%" stopColor="#1238a8" /></linearGradient>
        </>
      }
    >
      {tiles}
      <polygon points={outline} fill="#22d3ee" opacity="0.6" stroke="#22d3ee" strokeWidth="6" filter={url(s, "bl")} />
      <polygon points="80,40 92,40 84,58 64,58" fill={url(s, "fa")} />
      <polygon points="92,40 108,40 116,58 84,58" fill={url(s, "fb")} />
      <polygon points="108,40 120,40 136,58 116,58" fill={url(s, "fc")} />
      <polygon points="64,58 84,58 100,102" fill={url(s, "fd")} />
      <polygon points="84,58 100,58 100,102" fill="#7cc4ff" />
      <polygon points="100,58 116,58 100,102" fill="#2560e8" />
      <polygon points="116,58 136,58 100,102" fill="#133fb4" />
      <polygon points={outline} fill="none" stroke={url(s, "rim")} strokeWidth="1.3" strokeLinejoin="round" />
      <polyline points="64,58 136,58" fill="none" stroke="#fff" strokeOpacity="0.5" strokeWidth="0.7" />
      <polygon points="95,43 101,43 98,52" fill="#fff" opacity="0.7" />
      <g className="pn-fa">
        <polygon points="150,34 156,41 150,50 144,41" fill="#7ff3ff" fillOpacity="0.45" stroke="#c8f6ff" strokeWidth="0.8" />
      </g>
      <g className="pn-fb">
        <polygon points="46,86 50,91 46,97 42,91" fill="#8b7cff" fillOpacity="0.5" stroke="#c4bbff" strokeWidth="0.8" />
      </g>
      <Spark x={142} y={90} r={4} fill="#c8f6ff" />
    </Cover>
  );
}

// ───────────────────────── LIMBO ─────────────────────────
export function LimboArt() {
  const s = "limbo";
  const cx = 100, cy = 66;
  const ticks = Array.from({ length: 48 }, (_, i) => {
    const a = (i * 7.5 * Math.PI) / 180;
    const long = i % 3 === 0;
    const r1 = 40, r3 = long ? 44.5 : 42.5;
    return { x1: r2(cx + Math.cos(a) * r1), y1: r2(cy + Math.sin(a) * r1), x2: r2(cx + Math.cos(a) * r3), y2: r2(cy + Math.sin(a) * r3), long };
  });
  const ta = (26 * Math.PI) / 180;
  const t1 = [r2(cx + Math.cos(ta) * 27), r2(cy + Math.sin(ta) * 27)];
  const t2 = [r2(cx + Math.cos(ta) * 46), r2(cy + Math.sin(ta) * 46)];
  return (
    <Cover
      s={s}
      glow={["#2b8cff", "#8b7cff"]}
      defs={
        <linearGradient id={`${s}-arc`} gradientUnits="userSpaceOnUse" x1="64" y1="40" x2="136" y2="96">
          <stop offset="0%" stopColor="#8b7cff" /><stop offset="55%" stopColor="#2b8cff" /><stop offset="100%" stopColor="#7ff3ff" />
        </linearGradient>
      }
    >
      {ticks.map((t, i) => (
        <line key={i} x1={t.x1} y1={t.y1} x2={t.x2} y2={t.y2} stroke="#9db8ff" strokeOpacity={t.long ? 0.55 : 0.28} strokeWidth={t.long ? 1 : 0.7} strokeLinecap="round" />
      ))}
      <circle cx={cx} cy={cy} r="34" fill="none" stroke="#2b5fd0" strokeOpacity="0.28" strokeWidth="5" />
      <circle cx={cx} cy={cy} r="34" fill="none" stroke={url(s, "arc")} strokeWidth="9" strokeDasharray="140 74" strokeLinecap="round"
        transform={`rotate(-210 ${cx} ${cy})`} opacity="0.5" filter={url(s, "bl")} />
      <circle cx={cx} cy={cy} r="34" fill="none" stroke={url(s, "arc")} strokeWidth="5" strokeDasharray="140 74" strokeLinecap="round"
        transform={`rotate(-210 ${cx} ${cy})`} />
      <circle cx={cx} cy={cy} r="25" fill="none" stroke="#7fb4ff" strokeOpacity="0.3" strokeWidth="1" strokeDasharray="2 4" />
      <circle cx={cx} cy={cy} r="19" fill="#0a1a45" fillOpacity="0.55" stroke={url(s, "rim")} strokeWidth="1" />
      {/* target tick */}
      <line x1={t1[0]} y1={t1[1]} x2={t2[0]} y2={t2[1]} stroke="#7ff3ff" strokeWidth="5" opacity="0.6" filter={url(s, "bl")} />
      <line x1={t1[0]} y1={t1[1]} x2={t2[0]} y2={t2[1]} stroke="#fff" strokeWidth="2" strokeLinecap="round" />
      <circle cx={t2[0]} cy={t2[1]} r="2.6" fill="#fff" />
      <text x={cx} y={cy + 5} textAnchor="middle" fill="#fff" fontSize="14" fontWeight="900" fontFamily="ui-monospace,monospace"
        style={{ filter: "drop-shadow(0 0 5px rgba(127,243,255,0.8))" }}>
        7.34×
      </text>
      <g className="pn-fa"><circle cx="46" cy="44" r="3.2" fill="#8b7cff" fillOpacity="0.6" stroke="#c4bbff" strokeWidth="0.7" /></g>
      <g className="pn-fb"><circle cx="156" cy="92" r="2.6" fill="#22d3ee" fillOpacity="0.6" stroke="#c8f6ff" strokeWidth="0.7" /></g>
      <Spark x={152} y={40} r={5} fill="#c8f6ff" />
    </Cover>
  );
}

// ───────────────────────── DRAGON TOWER ─────────────────────────
export function DragonTowerArt() {
  const s = "tower";
  const tiers = [
    { y: 89, w: 76 }, { y: 74, w: 62 }, { y: 59, w: 48 }, { y: 44, w: 34 },
  ];
  return (
    <Cover
      s={s}
      glow={["#2b8cff", "#8b7cff"]}
      defs={
        <>
          <linearGradient id={`${s}-tier`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#3d86ff" stopOpacity="0.95" /><stop offset="100%" stopColor="#0d2a85" stopOpacity="0.98" />
          </linearGradient>
          <linearGradient id={`${s}-crest`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#ffffff" /><stop offset="100%" stopColor="#7ff3ff" />
          </linearGradient>
          <linearGradient id={`${s}-beam`} x1="0" y1="1" x2="0" y2="0">
            <stop offset="0%" stopColor="#7ff3ff" stopOpacity="0.4" /><stop offset="100%" stopColor="#7ff3ff" stopOpacity="0" />
          </linearGradient>
        </>
      }
    >
      <polygon points="92,42 108,42 124,4 76,4" fill={url(s, "beam")} />
      <ellipse cx="100" cy="106" rx="50" ry="6" fill="none" stroke="#4ad8ff" strokeOpacity="0.5" strokeWidth="1" />
      <ellipse cx="100" cy="106" rx="40" ry="5" fill="#2b8cff" opacity="0.3" filter={url(s, "bl")} />
      {tiers.map((t, i) => (
        <rect key={`g${i}`} x={100 - t.w / 2} y={t.y} width={t.w} height="15" rx="3" fill="#22d3ee" opacity="0.5" filter={url(s, "bl")} />
      ))}
      {tiers.map((t, i) => {
        const x0 = 100 - t.w / 2;
        const n = 3 + (3 - i);
        const gap = (t.w - 12) / n;
        return (
          <g key={i}>
            <rect x={x0} y={t.y} width={t.w} height="15" rx="3" fill={url(s, "tier")} stroke={url(s, "rim")} strokeWidth="1" />
            <rect x={x0 + 1} y={t.y + 1} width={t.w - 2} height="3" rx="1.5" fill="#c8f6ff" opacity="0.4" />
            {Array.from({ length: n }, (_, k) => (
              <rect key={k} x={x0 + 6 + k * gap + gap / 2 - 2} y={t.y + 7} width="4" height="5" rx="1"
                fill={(k + i) % 2 === 0 ? "#7ff3ff" : "#8fb4ff"} opacity={(k + i) % 2 === 0 ? 0.95 : 0.4} />
            ))}
          </g>
        );
      })}
      {/* dragon crest */}
      <circle cx="100" cy="30" r="17" fill="#22d3ee" opacity="0.28" filter={url(s, "bl")} />
      <g transform="translate(100 30)">
        <path d="M-8 6 L-10 -6 L-4 -2 L0 -10 L4 -2 L10 -6 L8 6 L0 12Z" fill={url(s, "crest")} stroke="#fff" strokeOpacity="0.8" strokeWidth="0.6" strokeLinejoin="round" />
        <path d="M-6 1 L-2 3 L-2 -0.5Z M6 1 L2 3 L2 -0.5Z" fill="#071a52" />
      </g>
      <g className="pn-fa"><polygon points="44,64 49,70 44,77 39,70" fill="#8b7cff" fillOpacity="0.45" stroke="#c4bbff" strokeWidth="0.8" /></g>
      <g className="pn-fb"><polygon points="156,52 160,57 156,63 152,57" fill="#22d3ee" fillOpacity="0.45" stroke="#c8f6ff" strokeWidth="0.8" /></g>
      <Spark x={150} y={88} r={4} fill="#c8f6ff" />
    </Cover>
  );
}

// ───────────────────────── ANDAR BAHAR ─────────────────────────
export function AndarBaharArt() {
  const s = "ab";
  const stack = (side: "l" | "r") => {
    const dir = side === "l" ? 1 : -1;
    const tx = side === "l" ? 60 : 140;
    const face = side === "l" ? url(s, "fl") : url(s, "fr");
    const glyph = side === "l" ? "A" : "B";
    return (
      <g transform={`translate(${tx} 68) rotate(${dir * 10})`}>
        {[2, 1, 0].map((k) => (
          <g key={k} transform={`translate(${-dir * k * 4} ${k * 1.5})`}>
            <rect x="-17" y="-24" width="34" height="48" rx="5" fill={k === 0 ? face : "#0d2268"}
              stroke={k === 0 ? url(s, "rim") : "#4a7dff"} strokeOpacity={k === 0 ? 1 : 0.55} strokeWidth={k === 0 ? 1.2 : 0.8} />
          </g>
        ))}
        <rect x="-13" y="-20" width="26" height="40" rx="3" fill="none" stroke="#fff" strokeOpacity="0.2" strokeWidth="0.7" />
        <text x="0" y="6" textAnchor="middle" fill="#fff" fontSize="18" fontWeight="900" fontFamily="Georgia,serif"
          style={{ filter: "drop-shadow(0 0 4px rgba(127,243,255,0.8))" }}>{glyph}</text>
      </g>
    );
  };
  return (
    <Cover
      s={s}
      glow={["#2b8cff", "#22d3ee"]}
      defs={
        <>
          <linearGradient id={`${s}-fl`} x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stopColor="#3d86ff" /><stop offset="100%" stopColor="#14369a" /></linearGradient>
          <linearGradient id={`${s}-fr`} x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stopColor="#2bc4e8" /><stop offset="100%" stopColor="#0f5f9a" /></linearGradient>
          <linearGradient id={`${s}-beam`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#fff" stopOpacity="0" /><stop offset="50%" stopColor="#9fe9ff" stopOpacity="0.9" /><stop offset="100%" stopColor="#fff" stopOpacity="0" />
          </linearGradient>
        </>
      }
    >
      <ellipse cx="100" cy="106" rx="62" ry="5" fill="#2b8cff" opacity="0.25" filter={url(s, "bl")} />
      <rect x="98.5" y="30" width="3" height="76" fill={url(s, "beam")} />
      <rect x="97" y="30" width="6" height="76" fill={url(s, "beam")} opacity="0.5" filter={url(s, "bl")} />
      {stack("l")}
      {stack("r")}
      <circle cx="100" cy="66" r="14" fill="none" stroke="#7ff3ff" strokeOpacity="0.45" strokeWidth="0.8" strokeDasharray="2 3" />
      <polygon points="100,56 109,66 100,76 91,66" fill="#22d3ee" opacity="0.6" filter={url(s, "bl")} />
      <polygon points="100,56 109,66 100,76 91,66" fill="#eaffff" stroke={url(s, "rim")} strokeWidth="1" />
      <polygon points="100,60 105,66 100,72 95,66" fill="#2b8cff" opacity="0.8" />
      <g className="pn-fa"><rect x="94" y="36" width="7" height="7" rx="2" transform="rotate(20 97 40)" fill="#8b7cff" fillOpacity="0.2" stroke="#c4bbff" strokeWidth="0.8" /></g>
      <Spark x={100} y={92} r={4} fill="#c8f6ff" />
      <Spark x={30} y={40} r={4} fill="#7ff3ff" />
      <Spark x={170} y={42} r={4} fill="#9db8ff" />
    </Cover>
  );
}

// ───────────────────────── PLINKO ─────────────────────────
export function PlinkoArt() {
  const s = "plinko";
  const rows = [0, 1, 2, 3, 4];
  const slotColors = ["#8b7cff", "#4a7dff", "#22b8ff", "#22d3ee", "#22d3ee", "#22b8ff", "#4a7dff", "#8b7cff"];
  return (
    <Cover
      s={s}
      glow={["#2b8cff", "#8b7cff"]}
      defs={
        <radialGradient id={`${s}-ball`} cx="35%" cy="30%" r="75%">
          <stop offset="0%" stopColor="#ffffff" /><stop offset="50%" stopColor="#9fe9ff" /><stop offset="100%" stopColor="#2b8cff" />
        </radialGradient>
      }
    >
      {/* funnel edges */}
      <line x1="100" y1="16" x2="42" y2="88" stroke="#7fb4ff" strokeOpacity="0.22" strokeWidth="1" />
      <line x1="100" y1="16" x2="158" y2="88" stroke="#7fb4ff" strokeOpacity="0.22" strokeWidth="1" />
      {rows.map((r) => {
        const n = r + 3;
        return Array.from({ length: n }, (_, c) => {
          const x = 100 + (c - (n - 1) / 2) * 14;
          const y = 28 + r * 12;
          return (
            <g key={`${r}-${c}`}>
              <circle cx={x} cy={y} r="3.6" fill="#4aa3ff" opacity="0.25" />
              <circle cx={x} cy={y} r="2" fill="#dff4ff" />
            </g>
          );
        });
      })}
      {slotColors.map((c, i) => (
        <g key={i}>
          <rect x={100 + (i - 3.5) * 14 - 6.5} y="90" width="13" height="12" rx="3" fill={c} fillOpacity="0.32" stroke={c} strokeOpacity="0.9" strokeWidth="1" />
          <rect x={100 + (i - 3.5) * 14 - 6.5} y="90" width="13" height="3" rx="1.5" fill="#fff" opacity="0.25" />
        </g>
      ))}
      {/* ball + trail */}
      <path d="M97 12 L93 28 L100 40 L107 52" fill="none" stroke="#7ff3ff" strokeOpacity="0.6" strokeWidth="1.1" strokeDasharray="1.5 3" strokeLinecap="round" />
      <circle cx="107" cy="52" r="9" fill="#22d3ee" opacity="0.7" filter={url(s, "bl")} />
      <circle cx="107" cy="52" r="5.5" fill={url(s, "ball")} />
      <g className="pn-fa"><circle cx="44" cy="46" r="3" fill="#8b7cff" fillOpacity="0.55" stroke="#c4bbff" strokeWidth="0.7" /></g>
      <g className="pn-fb"><circle cx="158" cy="60" r="2.4" fill="#22d3ee" fillOpacity="0.55" stroke="#c8f6ff" strokeWidth="0.7" /></g>
      <Spark x={150} y={34} r={5} fill="#c8f6ff" />
    </Cover>
  );
}

// ───────────────────────── KENO ─────────────────────────
export function KenoArt() {
  const s = "keno";
  const nums = [4, 11, 17, 23, 29, 35, 41, 48, 52, 57, 63, 68, 72, 77, 80, 6];
  const lit = new Set([1, 6, 9, 11, 14]);
  return (
    <Cover
      s={s}
      glow={["#4a7dff", "#22d3ee"]}
      defs={
        <>
          <radialGradient id={`${s}-on`} cx="35%" cy="28%" r="80%">
            <stop offset="0%" stopColor="#f2fdff" /><stop offset="45%" stopColor="#4ad8ff" /><stop offset="100%" stopColor="#1f5be0" />
          </radialGradient>
          <radialGradient id={`${s}-off`} cx="35%" cy="28%" r="80%">
            <stop offset="0%" stopColor="#3d5fb8" /><stop offset="100%" stopColor="#0f1f5e" />
          </radialGradient>
        </>
      }
    >
      <rect x="55" y="25" width="90" height="82" rx="13" fill="#0a1a45" fillOpacity="0.45" stroke={url(s, "rim")} strokeWidth="1.1" />
      <rect x="55" y="25" width="90" height="82" rx="13" fill="none" stroke="#4ad8ff" strokeOpacity="0.4" strokeWidth="4" filter={url(s, "bl")} />
      {nums.map((n, i) => {
        const x = 73 + (i % 4) * 18;
        const y = 41 + Math.floor(i / 4) * 18;
        const on = lit.has(i);
        return (
          <g key={i}>
            {on && <circle cx={x} cy={y} r="10" fill="#22d3ee" opacity="0.6" filter={url(s, "bl")} />}
            <circle cx={x} cy={y} r="7.8" fill={on ? url(s, "on") : url(s, "off")} stroke={on ? "#fff" : "#6f95f0"} strokeOpacity={on ? 0.9 : 0.4} strokeWidth="0.8" />
            <ellipse cx={x - 2.2} cy={y - 3} rx="2.4" ry="1.3" fill="#fff" opacity={on ? 0.6 : 0.2} />
            <text x={x} y={y + 2.8} textAnchor="middle" fill={on ? "#06306e" : "#a9c4ff"} fillOpacity={on ? 1 : 0.7} fontSize="7.5" fontWeight="900" fontFamily="ui-monospace,monospace">{n}</text>
          </g>
        );
      })}
      <g className="pn-fa">
        <circle cx="38" cy="50" r="6" fill={url(s, "on")} stroke="#fff" strokeOpacity="0.8" strokeWidth="0.7" />
        <text x="38" y="52.5" textAnchor="middle" fill="#06306e" fontSize="6.5" fontWeight="900" fontFamily="ui-monospace,monospace">7</text>
      </g>
      <g className="pn-fb">
        <circle cx="163" cy="88" r="5" fill={url(s, "off")} stroke="#a89bff" strokeOpacity="0.7" strokeWidth="0.8" />
      </g>
      <Spark x={158} y={34} r={5} fill="#c8f6ff" />
    </Cover>
  );
}

// ───────────────────────── DRAGON TIGER ─────────────────────────
/** Blue neon stage layered over the image-based table covers: grid, top glow, rim ring, sparkles. */
function StageOverlay() {
  return (
    <>
      <div
        className="pointer-events-none absolute inset-0 opacity-70"
        style={{
          backgroundImage:
            "linear-gradient(rgba(130,190,255,0.07) 1px, transparent 1px), linear-gradient(90deg, rgba(130,190,255,0.07) 1px, transparent 1px)",
          backgroundSize: "18px 18px",
          maskImage: "radial-gradient(ellipse 80% 70% at 50% 45%, #000 20%, transparent 80%)",
          WebkitMaskImage: "radial-gradient(ellipse 80% 70% at 50% 45%, #000 20%, transparent 80%)",
        }}
      />
      <div
        className="pointer-events-none absolute inset-0"
        style={{ background: "radial-gradient(ellipse 70% 55% at 50% 0%, rgba(43,140,255,0.38), transparent 70%)" }}
      />
      <div className="pointer-events-none absolute inset-0 rounded-[inherit] shadow-[inset_0_0_0_1px_rgba(127,243,255,0.22),inset_0_0_26px_rgba(43,140,255,0.28)]" />
      <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <path className="pn-tw" d="M12 14 l1.2 3 3 1.2 -3 1.2 -1.2 3 -1.2 -3 -3 -1.2 3 -1.2Z" fill="#c8f6ff" />
        <path className="pn-tw" d="M88 24 l1 2.4 2.4 1 -2.4 1 -1 2.4 -1 -2.4 -2.4 -1 2.4 -1Z" fill="#9db8ff" />
        <path className="pn-tw" d="M78 78 l.9 2 2 .9 -2 .9 -.9 2 -.9 -2 -2 -.9 2 -.9Z" fill="#7ff3ff" />
      </svg>
      <style>{ANIM_CSS}</style>
    </>
  );
}

export function DragonTigerArt() {
  // The clash poster, built from the same hero art the round renders
  // (`/games/dragon-tiger/*`) instead of the old flat card-and-roundel SVG:
  // azure dragon on the left, ember tiger on the right, gold VS emblem between
  // them over a split blue/fire arena.
  //
  // Everything is positioned in PERCENTAGES of the card box, so the heroes sit
  // at fractions of the width (not pinned to the edges) and the middle never
  // goes empty on wide cards.
  //
  // The card height is fixed while its width tracks the viewport up to the
  // lobby's 600px column, so the box goes from ~288×208 to 568×208. At the
  // narrow end there is not enough width for two full-body heroes AND a big
  // centre emblem: the tiger's face (inset ~10% from its canvas edge) ends up
  // behind the emblem, leaving a cover of dragon + coin + tiger hindquarters.
  // So under 480px the emblem shrinks and both heroes shift outward until each
  // face clears it — the tiger's tail bleeding off the right edge is the
  // cheaper loss. `min-[480px]:` restores the roomier composition.
  //
  // `next/image` + a fixed `sizes` keeps this cheap: the source art is
  // 667×1000, the card only ever needs ~140–180px of it.
  return (
    <div className="relative h-full w-full overflow-hidden">
      {/* Arena — cold half vs hot half */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{ background: "linear-gradient(100deg,#04223d 0%,#0a1836 32%,#0b1221 50%,#06222b 68%,#03303f 100%)" }}
      />
      {/* Side auras + the gold flash where they meet */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(circle at 14% 58%, rgba(56,189,248,0.40), transparent 45%), radial-gradient(circle at 86% 58%, rgba(22,175,249,0.42), transparent 45%), radial-gradient(circle at 50% 46%, rgba(10,93,245,0.30), transparent 32%)",
        }}
      />
      {/* Clash glow on the centre line — kept as an ellipse (a hard-edged
          rectangular beam shows a visible seam on the flat gradient). */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{ background: "radial-gradient(ellipse 16% 62% at 50% 46%, rgba(120,172,255,0.20), transparent 70%)" }}
      />

      {/* Dragon — faces right; subject is vertically centred in its canvas */}
      <Image
        src="/games/dragon-tiger/dragon-hero.webp"
        alt=""
        width={667}
        height={1000}
        sizes="150px"
        draggable={false}
        className="pointer-events-none absolute left-[22%] top-1/2 h-[88%] w-auto -translate-x-1/2 -translate-y-1/2 select-none object-contain min-[480px]:left-[28%] min-[480px]:h-[96%]"
        style={{ filter: "drop-shadow(0 6px 16px rgba(0,0,0,0.6)) drop-shadow(0 0 20px rgba(56,189,248,0.35))" }}
      />
      {/* Tiger — faces left; its subject sits in the top ~60% of the canvas, so
          it is scaled up and pulled down (−50% + 15%) to land on the same line. */}
      <Image
        src="/games/dragon-tiger/tiger-hero.webp"
        alt=""
        width={667}
        height={1000}
        sizes="190px"
        draggable={false}
        className="pointer-events-none absolute left-[84%] top-1/2 h-[108%] w-auto -translate-x-1/2 -translate-y-[35%] select-none object-contain min-[480px]:left-[72%] min-[480px]:h-[122%]"
        style={{ filter: "drop-shadow(0 6px 16px rgba(0,0,0,0.6)) drop-shadow(0 0 20px rgba(22,175,249,0.4))" }}
      />
      {/* VS emblem — drawn last so it sits over the point where the two heroes
          overlap on narrow cards */}
      <Image
        src="/games/dragon-tiger/vs-emblem.webp"
        alt=""
        width={512}
        height={512}
        sizes="120px"
        draggable={false}
        className="pointer-events-none absolute left-1/2 top-1/2 h-[38%] w-auto -translate-x-1/2 -translate-y-[54%] select-none object-contain min-[480px]:h-[52%]"
        style={{ filter: "drop-shadow(0 4px 14px rgba(0,0,0,0.65))" }}
      />

      <StageOverlay />
      {/* Floor vignette so the labels stay readable over the art */}
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[38%]"
        style={{ background: "linear-gradient(180deg, transparent, rgba(2,4,10,0.72))" }}
      />
      <div className="pointer-events-none absolute inset-x-0 bottom-1.5 flex items-center justify-between px-3 font-bp-mono text-[9px] font-black uppercase tracking-[1.5px]">
        <span className="text-sky-300/80">Dragon</span>
        <span className="rounded-full border border-emerald-400/50 bg-emerald-500/15 px-2 py-0.5 text-[8.5px] text-emerald-300">
          Tie 8:1
        </span>
        <span className="text-blue-300/85">Tiger</span>
      </div>
    </div>
  );
}

export function TeenPattiArt() {
  // Same construction as DragonTigerArt — built from the round's own art
  // (`/games/teen-patti/*`) rather than a flat SVG — but on this game's identity:
  // a Mughal card room in emerald and gold, sapphire peacock crest on the left,
  // crimson elephant crest on the right, and the Trail rank medallion between
  // them standing in for DT's VS emblem.
  //
  // Everything is positioned in PERCENTAGES of the card box for the same reason:
  // the card runs ~288×208 to 568×208, so the crests sit at fractions of the
  // width and the centre never empties out. Under 480px the medallion shrinks
  // and both crests shift outward so neither bird nor elephant is buried by it.
  //
  // Source art is 768×768 and the card only ever needs ~130–170px of it, so the
  // fixed `sizes` keeps the download small.
  return (
    <div className="relative h-full w-full overflow-hidden">
      {/* Table — emerald felt deepening to the corners */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{ background: "linear-gradient(100deg,#07241c 0%,#0d3b2e 34%,#123a2c 50%,#3c1120 72%,#4a0f1e 100%)" }}
      />
      {/* Side auras + the gold flash where they meet */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(circle at 14% 58%, rgba(27,58,143,0.42), transparent 45%), radial-gradient(circle at 86% 58%, rgba(168,31,58,0.44), transparent 45%), radial-gradient(circle at 50% 46%, rgba(44,110,212,0.30), transparent 32%)",
        }}
      />
      <div
        className="pointer-events-none absolute inset-0"
        style={{ background: "radial-gradient(ellipse 16% 62% at 50% 46%, rgba(94,147,240,0.20), transparent 70%)" }}
      />

      {/* Peacock crest — Player A */}
      <Image
        src="/games/teen-patti/crest-a.webp"
        alt=""
        width={768}
        height={768}
        sizes="150px"
        draggable={false}
        className="pointer-events-none absolute left-[21%] top-1/2 h-[86%] w-auto -translate-x-1/2 -translate-y-1/2 select-none object-contain min-[480px]:left-[27%] min-[480px]:h-[94%]"
        style={{ filter: "drop-shadow(0 6px 16px rgba(0,0,0,0.6)) drop-shadow(0 0 20px rgba(56,120,248,0.35))" }}
      />
      {/* Elephant crest — Player B */}
      <Image
        src="/games/teen-patti/crest-b.webp"
        alt=""
        width={768}
        height={768}
        sizes="150px"
        draggable={false}
        className="pointer-events-none absolute left-[79%] top-1/2 h-[86%] w-auto -translate-x-1/2 -translate-y-1/2 select-none object-contain min-[480px]:left-[73%] min-[480px]:h-[94%]"
        style={{ filter: "drop-shadow(0 6px 16px rgba(0,0,0,0.6)) drop-shadow(0 0 20px rgba(44,114,224,0.4))" }}
      />
      {/* Trail medallion — drawn last so it sits over the point where the two
          crests overlap on narrow cards */}
      <Image
        src="/games/teen-patti/rank-trail.webp"
        alt=""
        width={512}
        height={512}
        sizes="120px"
        draggable={false}
        className="pointer-events-none absolute left-1/2 top-1/2 h-[36%] w-auto -translate-x-1/2 -translate-y-[54%] select-none object-contain min-[480px]:h-[50%]"
        style={{ filter: "drop-shadow(0 4px 14px rgba(0,0,0,0.65))" }}
      />

      <StageOverlay />
      {/* Floor vignette so the labels stay readable over the art */}
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[38%]"
        style={{ background: "linear-gradient(180deg, transparent, rgba(3,10,8,0.74))" }}
      />
      <div className="pointer-events-none absolute inset-x-0 bottom-1.5 flex items-center justify-between px-3 font-bp-mono text-[9px] font-black uppercase tracking-[1.5px]">
        <span className="text-sky-300/80">Player A</span>
        <span className="rounded-full border border-blue-400/50 bg-blue-500/15 px-2 py-0.5 text-[8.5px] text-blue-300">
          Pair+ 3.70×
        </span>
        <span className="text-rose-300/85">Player B</span>
      </div>
    </div>
  );
}

export const CARD_ART: Record<string, FC> = {
  "dice-3d": DiceArt,
  skyrise: SkyRiseArt,
  coinflip: CoinFlipArt,
  "hi-lo": CardsArt,
  mines: MinesArt,
  limbo: LimboArt,
  "dragon-tower": DragonTowerArt,
  "andar-bahar": AndarBaharArt,
  plinko: PlinkoArt,
  keno: KenoArt,
  "dragon-tiger": DragonTigerArt,
  "teen-patti": TeenPattiArt,
  "lucky-seven": LuckySevenArt,
  "jhandi-munda": JhandiMundaArt,
  "colour-prediction": ColourPredictionArt,
  "nex-slots": NexSlotsArt,
  "lucky-wheel": LuckyWheelArt,
};


// ───────────── Poster-format covers (4/5 grid cards) ─────────────
// The wide covers above (image based) look best in the "Hot right now" rail; the
// 4/5 grid crops them badly, so these three get the same neon-glass poster
// treatment as every other game.

export function SkyRisePosterArt() {
  const s = "skyp";
  return (
    <Cover
      s={s}
      glow={["#22d3ee", "#2b8cff"]}
      defs={
        <>
          <linearGradient id={`${s}-trail`} x1="0" y1="1" x2="1" y2="0">
            <stop offset="0%" stopColor="#2b8cff" stopOpacity="0" />
            <stop offset="100%" stopColor="#7ff3ff" />
          </linearGradient>
          <linearGradient id={`${s}-body`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="100%" stopColor="#8fb8ff" />
          </linearGradient>
          <linearGradient id={`${s}-wing`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#4aa3ff" />
            <stop offset="100%" stopColor="#1f56d6" />
          </linearGradient>
        </>
      }
    >
      <path d="M44 108 Q70 100 100 70 T150 38" fill="none" stroke="#22d3ee" strokeWidth="6" opacity="0.35" filter={url(s, "bl")} />
      <path d="M44 108 Q70 100 100 70 T150 38" fill="none" stroke={url(s, "trail")} strokeWidth="2.2" strokeLinecap="round" />
      <path d="M44 108 Q70 100 100 70 T150 38 L150 112 L44 112Z" fill="#2b8cff" opacity="0.12" />
      <g transform="translate(142 40) rotate(-32)" className="pn-fa">
        <ellipse cx="0" cy="0" rx="22" ry="12" fill="#4aa3ff" opacity="0.4" filter={url(s, "bl")} />
        <path d="M-20 0 Q-4 -8 22 -1 Q4 8 -20 0Z" fill={url(s, "body")} stroke={url(s, "rim")} strokeWidth="0.8" />
        <path d="M-4 -2 L-14 -17 L-6 -17 L6 -3Z" fill={url(s, "wing")} />
        <path d="M-4 2 L-14 17 L-6 17 L6 3Z" fill={url(s, "wing")} />
        <path d="M-20 0 L-27 -6 L-24 0 L-27 6Z" fill={url(s, "wing")} />
        <ellipse cx="9" cy="-1.5" rx="4" ry="1.7" fill="#0c2a8a" opacity="0.7" />
      </g>
      <g className="pn-fb">
        <rect x="52" y="44" width="46" height="18" rx="9" fill="#06122c" stroke="#7ff3ff" strokeOpacity="0.7" strokeWidth="1" />
        <text x="75" y="56.5" textAnchor="middle" fontSize="10" fontWeight="800" fill="#ffffff" fontFamily="ui-monospace, monospace">2.85×</text>
      </g>
      <Spark x={34} y={40} r={5} fill="#c8f6ff" />
      <Spark x={168} y={86} r={4} fill="#9db8ff" />
    </Cover>
  );
}

export function DragonTigerPosterArt() {
  const s = "dtp";
  return (
    <Cover
      s={s}
      glow={["#2b8cff", "#8b7cff"]}
      defs={
        <>
          <linearGradient id={`${s}-l`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#7fc0ff" />
            <stop offset="100%" stopColor="#1648c4" />
          </linearGradient>
          <linearGradient id={`${s}-r`} x1="1" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#ffd7a1" />
            <stop offset="100%" stopColor="#c2410c" />
          </linearGradient>
          <clipPath id={`${s}-cl`}><rect x="40" y="20" width="60" height="100" /></clipPath>
          <clipPath id={`${s}-cr`}><rect x="100" y="20" width="60" height="100" /></clipPath>
        </>
      }
    >
      <circle cx="100" cy="66" r="42" fill="#2b8cff" opacity="0.3" filter={url(s, "bl")} />
      <g clipPath={url(s, "cl")}>
        <circle cx="100" cy="66" r="38" fill={url(s, "l")} />
        {[0, 1, 2, 3].map((i) => (
          <path key={i} d={`M${64 + i * 10} ${46 + i * 6} q8 8 16 0`} fill="none" stroke="#e8f6ff" strokeOpacity="0.55" strokeWidth="1.2" />
        ))}
        <path d="M70 36 L60 22 L78 30Z" fill="#c8f6ff" />
      </g>
      <g clipPath={url(s, "cr")}>
        <circle cx="100" cy="66" r="38" fill={url(s, "r")} />
        {[0, 1, 2, 3].map((i) => (
          <path key={i} d={`M${112 + i * 9} ${42 + i * 4} l10 14`} stroke="#5a1d05" strokeOpacity="0.55" strokeWidth="2.4" strokeLinecap="round" />
        ))}
        <path d="M130 36 L142 22 L122 30Z" fill="#ffe7c2" />
      </g>
      <circle cx="100" cy="66" r="38" fill="none" stroke={url(s, "rim")} strokeWidth="1.6" />
      <line x1="100" y1="28" x2="100" y2="104" stroke="#fff" strokeOpacity="0.6" strokeWidth="1" />
      <g className="pn-fa">
        <rect x="90" y="56" width="20" height="20" rx="4" transform="rotate(45 100 66)" fill="#06122c" stroke="#7ff3ff" strokeWidth="1.2" />
        <text x="100" y="70" textAnchor="middle" fontSize="9" fontWeight="900" fill="#fff">VS</text>
      </g>
      <Spark x={44} y={34} r={4} fill="#c8f6ff" />
      <Spark x={158} y={98} r={4} fill="#ffd7a1" />
    </Cover>
  );
}

export function TeenPattiPosterArt() {
  const s = "tpp";
  const card = (rot: number, fill: string, label: string, dx: number) => (
    <g transform={`translate(${100 + dx} 70) rotate(${rot})`}>
      <rect x="-18" y="-28" width="36" height="52" rx="5" fill={fill} stroke={url(s, "rim")} strokeWidth="1.2" />
      <rect x="-14" y="-24" width="28" height="44" rx="3" fill="none" stroke="#fff" strokeOpacity="0.35" strokeWidth="0.7" />
      <text x="0" y="6" textAnchor="middle" fontSize="18" fontWeight="900" fill="#ffffff" fontFamily="serif">{label}</text>
    </g>
  );
  return (
    <Cover
      s={s}
      glow={["#8b7cff", "#2b8cff"]}
      defs={
        <>
          <linearGradient id={`${s}-a`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#3a78e8" /><stop offset="100%" stopColor="#0c2a8a" />
          </linearGradient>
          <linearGradient id={`${s}-b`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#8b7cff" /><stop offset="100%" stopColor="#3b1fa8" />
          </linearGradient>
          <linearGradient id={`${s}-c`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#4aa3ff" /><stop offset="100%" stopColor="#1648c4" />
          </linearGradient>
        </>
      }
    >
      <ellipse cx="100" cy="70" rx="46" ry="38" fill="#8b7cff" opacity="0.28" filter={url(s, "bl")} />
      {card(-22, url(s, "a"), "A", -26)}
      {card(22, url(s, "b"), "K", 26)}
      {card(0, url(s, "c"), "♛", 0)}
      <g className="pn-fb">
        <rect x="62" y="104" width="76" height="14" rx="7" fill="#06122c" stroke="#7ff3ff" strokeOpacity="0.6" strokeWidth="1" />
        <text x="100" y="114" textAnchor="middle" fontSize="7.5" fontWeight="800" fill="#c8f6ff" letterSpacing="1">TRAIL 25×</text>
      </g>
      <Spark x={40} y={38} r={5} fill="#c8f6ff" />
      <Spark x={160} y={44} r={4} fill="#9db8ff" />
    </Cover>
  );
}

export const CARD_ART_POSTER: Record<string, FC> = {
  skyrise: SkyRisePosterArt,
  "dragon-tiger": DragonTigerPosterArt,
  "teen-patti": TeenPattiPosterArt,
};


// ───────────── Lucky Seven / Lucky Wheel covers ─────────────
// Trig output is rounded to 2dp so server and browser render identical markup
// (Math.sin/cos can differ by an ULP between V8 builds → hydration mismatch).
const lr = (n: number) => Math.round(n * 100) / 100;

function LuckyDie({ x, y, rot, pips, id }: { x: number; y: number; rot: number; pips: [number, number][]; id: string }) {
  // Flat top-down die with a bevel + gloss, rotated about its centre.
  return (
    <g transform={`translate(${x} ${y}) rotate(${rot})`}>
      <rect x="-26" y="-26" width="52" height="52" rx="10" fill="#000" opacity="0.35" transform="translate(4 7)" />
      <rect x="-26" y="-26" width="52" height="52" rx="10" fill={`url(#${id}-body)`} stroke="rgba(255,255,255,0.55)" strokeWidth="1.2" />
      <rect x="-22" y="-22" width="44" height="44" rx="7" fill="none" stroke="rgba(255,255,255,0.18)" strokeWidth="1" />
      <path d="M-22 -14 Q-22 -22 -14 -22 L8 -22 Q-8 -14 -22 4Z" fill="#fff" opacity="0.22" />
      {pips.map(([px, py], i) => (
        <circle key={i} cx={px} cy={py} r="4.6" fill="#2a0612" />
      ))}
    </g>
  );
}

export function LuckySevenArt() {
  const id = "ls";
  return (
    <div className="relative flex h-full w-full items-center justify-center overflow-hidden">
      <svg className="absolute inset-0 h-full w-full" viewBox="0 0 200 160" preserveAspectRatio="xMidYMid slice">
        <defs>
          <radialGradient id={`${id}-glow`} cx="50%" cy="46%" r="55%">
            <stop offset="0%" stopColor="#fb7185" stopOpacity="0.55" />
            <stop offset="100%" stopColor="#fb7185" stopOpacity="0" />
          </radialGradient>
          <linearGradient id={`${id}-body`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="100%" stopColor="#ffd1d9" />
          </linearGradient>
        </defs>
        {[0, 1, 2, 3, 4, 5, 6, 7].flatMap((row) =>
          [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((col) => (
            <circle key={`${row}-${col}`} cx={col * 22 + 11} cy={row * 20 + 10} r="1.1" fill="rgba(255,255,255,0.07)" />
          )),
        )}
        <ellipse cx="100" cy="72" rx="92" ry="70" fill={`url(#${id}-glow)`} />
        <ellipse cx="100" cy="118" rx="56" ry="7" fill="#000" opacity="0.35" />
        {/* two dice: 3 + 4 = 7 */}
        <LuckyDie id={id} x={72} y={72} rot={-14} pips={[[-11, -11], [0, 0], [11, 11]]} />
        <LuckyDie id={id} x={128} y={66} rot={11} pips={[[-11, -11], [11, -11], [-11, 11], [11, 11]]} />
        {/* the 7 badge */}
        <g transform="translate(100 106)">
          <circle r="15" fill="#12081a" stroke="#fb7185" strokeWidth="2" />
          <text y="7" textAnchor="middle" fontSize="20" fontWeight="900" fill="#fff" fontFamily="ui-monospace, monospace">7</text>
        </g>
        <path d="M30 34 l1.6 4 4 1.6 -4 1.6 -1.6 4 -1.6 -4 -4 -1.6 4 -1.6Z" fill="#ffd1d9" opacity="0.8" />
        <path d="M168 40 l1.2 3 3 1.2 -3 1.2 -1.2 3 -1.2 -3 -3 -1.2 3 -1.2Z" fill="#fff" opacity="0.7" />
      </svg>
    </div>
  );
}

function JhandiCardDie({
  x,
  y,
  rot,
  symbol,
  id,
}: {
  x: number;
  y: number;
  rot: number;
  symbol: "crown" | "heart" | "flag";
  id: string;
}) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${rot})`}>
      <rect x="-27" y="-27" width="54" height="54" rx="11" fill="#000" opacity="0.42" transform="translate(4 7)" />
      <rect x="-27" y="-27" width="54" height="54" rx="11" fill={`url(#${id}-ivory)`} stroke={`url(#${id}-gold)`} strokeWidth="1.5" />
      <rect x="-23" y="-23" width="46" height="46" rx="8" fill="none" stroke="#fff" strokeOpacity="0.52" />
      <path d="M-22 -15Q-22 -22 -14 -22H10Q-8 -13 -22 5Z" fill="#fff" opacity="0.32" />
      {symbol === "heart" && (
        <path d="M0 18C-15 8-21 1-21-8c0-7 5-12 12-12 4 0 7 2 9 6 2-4 5-6 9-6 7 0 12 5 12 12 0 9-6 16-21 26Z" fill="#dc2626" />
      )}
      {symbol === "flag" && (
        <g fill="none" stroke="#15803d" strokeLinecap="round" strokeLinejoin="round">
          <path d="M-13 20v-39" strokeWidth="4" />
          <path d="M-11-17h28L10-8l7 10h-28Z" fill="#15803d" strokeWidth="1.5" />
          <path d="M-19 20H-5" strokeWidth="4" />
        </g>
      )}
      {symbol === "crown" && (
        <g fill="#c8922e" stroke="#9a681a" strokeLinejoin="round">
          <path d="m-21-10 12 9L0-19 9-1l12-9-5 28h-32Z" strokeWidth="1.4" />
          <path d="M-16 19h32v7h-32Z" fill="#f6d27a" strokeWidth="1" />
          <circle cx="-21" cy="-11" r="3.5" fill="#f6d27a" />
          <circle cy="-20" r="3.5" fill="#f6d27a" />
          <circle cx="21" cy="-11" r="3.5" fill="#f6d27a" />
        </g>
      )}
    </g>
  );
}

export function JhandiMundaArt() {
  const id = "jm-card";
  return (
    <div className="relative flex h-full w-full items-center justify-center overflow-hidden bg-[#07110c]">
      <svg className="absolute inset-0 h-full w-full" viewBox="0 0 200 160" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <defs>
          <radialGradient id={`${id}-felt`} cx="50%" cy="42%" r="70%">
            <stop offset="0%" stopColor="#286246" />
            <stop offset="55%" stopColor="#123524" />
            <stop offset="100%" stopColor="#07110c" />
          </radialGradient>
          <radialGradient id={`${id}-halo`} cx="50%" cy="48%" r="52%">
            <stop offset="0%" stopColor="#f6d27a" stopOpacity="0.34" />
            <stop offset="100%" stopColor="#c8922e" stopOpacity="0" />
          </radialGradient>
          <linearGradient id={`${id}-ivory`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#fffef4" />
            <stop offset="62%" stopColor="#f4ecd4" />
            <stop offset="100%" stopColor="#d9c79c" />
          </linearGradient>
          <linearGradient id={`${id}-gold`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#fff0aa" />
            <stop offset="50%" stopColor="#d7a438" />
            <stop offset="100%" stopColor="#805615" />
          </linearGradient>
          <filter id={`${id}-soft`} x="-80%" y="-80%" width="260%" height="260%">
            <feGaussianBlur stdDeviation="6" />
          </filter>
        </defs>
        <rect width="200" height="160" fill={`url(#${id}-felt)`} />
        {Array.from({ length: 8 }, (_, row) =>
          Array.from({ length: 10 }, (_, col) => (
            <circle key={`${row}-${col}`} cx={col * 22 + 4} cy={row * 20 + 6} r="0.8" fill="#fff" opacity="0.055" />
          )),
        )}
        <ellipse cx="100" cy="77" rx="92" ry="69" fill={`url(#${id}-halo)`} />
        <ellipse cx="100" cy="76" rx="82" ry="61" fill="none" stroke={`url(#${id}-gold)`} strokeWidth="1.4" opacity="0.62" />
        <ellipse cx="100" cy="121" rx="66" ry="10" fill="#000" opacity="0.38" filter={`url(#${id}-soft)`} />
        <g className="pn-fb"><JhandiCardDie id={id} x={65} y={75} rot={-17} symbol="heart" /></g>
        <g className="pn-fa"><JhandiCardDie id={id} x={134} y={76} rot={15} symbol="flag" /></g>
        <JhandiCardDie id={id} x={101} y={62} rot={-2} symbol="crown" />
        <path d="M27 35l1.5 4 4 1.5-4 1.5-1.5 4-1.5-4-4-1.5 4-1.5Z" fill="#f6d27a" opacity="0.9" />
        <path d="M170 40l1.2 3 3 1.2-3 1.2-1.2 3-1.2-3-3-1.2 3-1.2Z" fill="#fff4bf" opacity="0.8" />
      </svg>
    </div>
  );
}

export function ColourPredictionArt() {
  const id = "cp-card";
  const balls = [
    { n: 1, x: 42, fill: "#10b981" },
    { n: 2, x: 70, fill: "#e11d48" },
    { n: 5, x: 100, fill: `url(#${id}-five)` },
    { n: 8, x: 130, fill: "#e11d48" },
    { n: 9, x: 158, fill: "#10b981" },
  ];
  return (
    <div className="relative flex h-full w-full items-center justify-center overflow-hidden bg-[#090711]">
      <svg className="absolute inset-0 h-full w-full" viewBox="0 0 200 160" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <defs>
          <radialGradient id={`${id}-board`} cx="50%" cy="42%" r="72%">
            <stop offset="0%" stopColor="#35205c" />
            <stop offset="58%" stopColor="#171022" />
            <stop offset="100%" stopColor="#08070d" />
          </radialGradient>
          <linearGradient id={`${id}-five`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#10b981" />
            <stop offset="49%" stopColor="#10b981" />
            <stop offset="51%" stopColor="#8b5cf6" />
            <stop offset="100%" stopColor="#6d28d9" />
          </linearGradient>
          <radialGradient id={`${id}-seven`} cx="34%" cy="24%" r="75%">
            <stop offset="0%" stopColor="#6ee7b7" />
            <stop offset="48%" stopColor="#10b981" />
            <stop offset="100%" stopColor="#046c4e" />
          </radialGradient>
          <filter id={`${id}-glow`} x="-100%" y="-100%" width="300%" height="300%">
            <feGaussianBlur stdDeviation="7" />
          </filter>
        </defs>
        <rect width="200" height="160" fill={`url(#${id}-board)`} />
        <g opacity="0.17" className="pn-tw">
          {[-52, -34, -16, 2, 20, 38, 56].map((rotation) => (
            <path key={rotation} d="M100 68L80 -55H120Z" fill="#c4b5fd" transform={`rotate(${rotation} 100 68)`} />
          ))}
        </g>
        <ellipse cx="100" cy="118" rx="76" ry="15" fill="#000" opacity="0.46" filter={`url(#${id}-glow)`} />
        <rect x="22" y="37" width="156" height="85" rx="24" fill="#0b0911" fillOpacity="0.44" stroke="#a78bfa" strokeOpacity="0.27" />
        {balls.map((ball) => (
          <g key={ball.n} transform={`translate(${ball.x} 75)`} opacity="0.9">
            <circle r="15" fill={ball.fill} stroke="#fff" strokeOpacity="0.24" />
            <ellipse cx="-4" cy="-6" rx="6" ry="3.5" fill="#fff" opacity="0.25" />
            <text y="5" textAnchor="middle" fill="#fff" fontSize="13" fontWeight="900" fontFamily="ui-monospace,monospace">{ball.n}</text>
          </g>
        ))}
        <g className="pn-fa" transform="translate(101 96)">
          <circle r="31" fill="#10b981" opacity="0.32" filter={`url(#${id}-glow)`} />
          <circle r="28" fill={`url(#${id}-seven)`} stroke="#d1fae5" strokeWidth="1.6" strokeOpacity="0.82" />
          <ellipse cx="-8" cy="-11" rx="11" ry="6" fill="#fff" opacity="0.28" />
          <text y="11" textAnchor="middle" fill="#fff" fontSize="33" fontWeight="950" fontFamily="ui-monospace,monospace">7</text>
        </g>
        <circle cx="25" cy="27" r="2.2" fill="#fb7185" className="pn-tw" />
        <circle cx="175" cy="31" r="2.2" fill="#a78bfa" className="pn-tw" />
      </svg>
    </div>
  );
}

export function NexSlotsArt() {
  const symbols = [
    ["J", "GEM", "Q"],
    ["SEVEN", "SEVEN", "SEVEN"],
    ["BELL", "A", "K"],
  ] as const;
  return (
    <div className="relative flex h-full w-full items-center justify-center overflow-hidden bg-[#08070d]">
      <div aria-hidden className="absolute left-1/2 top-[42%] h-[86%] w-[92%] -translate-x-1/2 -translate-y-1/2 rounded-full bg-violet-600/30 blur-[30px]" />
      <svg className="absolute inset-0 h-full w-full" viewBox="0 0 200 160" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <defs>
          <radialGradient id="ns-card-glow" cx="50%" cy="42%" r="70%"><stop stopColor="#6d28d9" stopOpacity=".5" /><stop offset="1" stopColor="#08070d" stopOpacity="0" /></radialGradient>
          <linearGradient id="ns-card-rim" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#fff1ad" /><stop offset=".45" stopColor="#f6d27a" /><stop offset="1" stopColor="#9a6519" /></linearGradient>
          <filter id="ns-card-line" x="-30%" y="-500%" width="160%" height="1100%"><feGaussianBlur stdDeviation="2.4" /></filter>
        </defs>
        <rect width="200" height="160" fill="url(#ns-card-glow)" />
        <g opacity=".13">{[-42, -24, -6, 12, 30, 48].map((rotation) => <path key={rotation} d="M100 72 76 -72h48Z" fill="#ddd6fe" transform={`rotate(${rotation} 100 72)`} />)}</g>
        <ellipse cx="100" cy="127" rx="66" ry="12" fill="#000" opacity=".45" />
        <rect x="24" y="30" width="152" height="99" rx="20" fill="#08080c" stroke="url(#ns-card-rim)" strokeWidth="3" />
        <rect x="30" y="36" width="140" height="87" rx="14" fill="#15111d" stroke="#fff" strokeOpacity=".09" />
      </svg>
      <div className="absolute left-[17%] right-[17%] top-[25%] bottom-[25%] grid grid-cols-3 overflow-hidden rounded-[10px] border border-white/10 bg-black/40 shadow-[inset_0_0_18px_rgba(139,92,246,.25)]">
        {[0, 1, 2].map((reel) => (
          <div key={reel} className="grid grid-rows-3 border-r border-white/10 last:border-r-0">
            {[0, 1, 2].map((row) => (
              <div key={row} className={`grid min-h-0 place-items-center border-b border-white/[0.06] last:border-b-0 ${row === 1 ? "bg-[#f6d27a]/10" : ""}`}>
                <SymbolArt symbol={symbols[row][reel]} className="h-[92%] w-[92%]" />
              </div>
            ))}
          </div>
        ))}
        <div aria-hidden className="pointer-events-none absolute inset-x-0 top-1/2 h-[3px] -translate-y-1/2 bg-[#f6d27a] shadow-[0_0_5px_#f6d27a,0_0_13px_#c8922e]" />
      </div>
      <div aria-hidden className="pn-tw absolute left-[13%] top-[18%] h-1.5 w-1.5 rounded-full bg-[#fff4bf] shadow-[0_0_10px_#f6d27a]" />
      <div aria-hidden className="pn-tw absolute right-[12%] top-[28%] h-1 w-1 rounded-full bg-violet-200 shadow-[0_0_10px_#a78bfa]" />
    </div>
  );
}

const WHEEL_FILL: Record<string, string> = { red: "#e11d48", black: "#111827", green: "#16a34a" };

function wheelColorAt(i: number): string {
  if (i % 12 === 0) return "green";
  const odd = i % 2 === 1;
  if (i < 12) return odd ? "red" : "black";
  return odd ? "black" : "red";
}

export function LuckyWheelArt() {
  const id = "lw";
  const cx = 100, cy = 70, R = 46, r0 = 17;
  const step = (Math.PI * 2) / 24;
  const wedges = Array.from({ length: 24 }, (_, i) => {
    // slot i is centred at angle i*step clockwise from 12 o'clock
    const a0 = i * step - step / 2 - Math.PI / 2;
    const a1 = i * step + step / 2 - Math.PI / 2;
    const p = (rad: number, a: number) => `${lr(cx + Math.cos(a) * rad)} ${lr(cy + Math.sin(a) * rad)}`;
    return {
      d: `M${p(r0, a0)} L${p(R, a0)} A${R} ${R} 0 0 1 ${p(R, a1)} L${p(r0, a1)} A${r0} ${r0} 0 0 0 ${p(r0, a0)}Z`,
      fill: WHEEL_FILL[wheelColorAt(i)],
    };
  });
  const dots = Array.from({ length: 24 }, (_, i) => {
    const a = i * step - Math.PI / 2;
    return { x: lr(cx + Math.cos(a) * (R + 5)), y: lr(cy + Math.sin(a) * (R + 5)) };
  });
  return (
    <div className="relative flex h-full w-full items-center justify-center overflow-hidden">
      <svg className="absolute inset-0 h-full w-full" viewBox="0 0 200 160" preserveAspectRatio="xMidYMid slice">
        <defs>
          <radialGradient id={`${id}-glow`} cx="50%" cy="44%" r="55%">
            <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.5" />
            <stop offset="100%" stopColor="#38bdf8" stopOpacity="0" />
          </radialGradient>
          <linearGradient id={`${id}-rim`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#e0f2fe" />
            <stop offset="100%" stopColor="#0369a1" />
          </linearGradient>
          <radialGradient id={`${id}-hub`} cx="35%" cy="30%" r="80%">
            <stop offset="0%" stopColor="#e0f2fe" />
            <stop offset="100%" stopColor="#0c4a6e" />
          </radialGradient>
        </defs>
        {[0, 1, 2, 3, 4, 5, 6, 7].flatMap((row) =>
          [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((col) => (
            <circle key={`${row}-${col}`} cx={col * 22 + 11} cy={row * 20 + 10} r="1.1" fill="rgba(255,255,255,0.07)" />
          )),
        )}
        <ellipse cx="100" cy="72" rx="94" ry="72" fill={`url(#${id}-glow)`} />
        <ellipse cx={cx} cy={cy + R + 14} rx="48" ry="6" fill="#000" opacity="0.35" />
        <circle cx={cx} cy={cy} r={R + 9} fill="#06101f" stroke={`url(#${id}-rim)`} strokeWidth="2.4" />
        {wedges.map((w, i) => (
          <path key={i} d={w.d} fill={w.fill} stroke="rgba(255,255,255,0.22)" strokeWidth="0.5" />
        ))}
        {dots.map((d, i) => (
          <circle key={i} cx={d.x} cy={d.y} r="1.25" fill={i % 3 === 0 ? "#fde68a" : "#7dd3fc"} />
        ))}
        <circle cx={cx} cy={cy} r={r0 - 1} fill={`url(#${id}-hub)`} stroke="rgba(255,255,255,0.5)" strokeWidth="0.8" />
        <circle cx={cx} cy={cy} r="5" fill="#0c4a6e" />
        {/* pointer */}
        <path d={`M${cx - 7} ${cy - R - 16} L${cx + 7} ${cy - R - 16} L${cx} ${cy - R - 2}Z`} fill="#fde047" stroke="#a16207" strokeWidth="0.8" />
        {/* ball */}
        <circle cx={lr(cx + Math.cos(-Math.PI / 2 + step * 3) * (R - 6))} cy={lr(cy + Math.sin(-Math.PI / 2 + step * 3) * (R - 6))} r="3.2" fill="#fff" stroke="#94a3b8" strokeWidth="0.6" />
      </svg>
    </div>
  );
}
