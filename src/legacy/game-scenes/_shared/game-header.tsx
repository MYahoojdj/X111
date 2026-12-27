"use client";

import { ArrowDownToLine, ChevronLeft, MoreVertical, Wallet } from "lucide-react";
import React, { useEffect, useRef, useState } from "react";

type PremiumHeaderTheme = {
  accentColour: string;
  glowColour: string;
  barGradientClass: string;
  barShadowClass: string;
  borderClass: string;
  topHighlightClass: string;
  edgeGradientClass: string;
  titleGradient: string;
  titleShadow: string;
  subtitlePillClass: string;
  balanceCapsuleClass: string;
  balanceLabelClass: string;
  depositGradientClass: string;
  backButtonClass: string;
  moreButtonClass: string;
  moreButtonOpenClass: string;
  moreButtonClosedClass: string;
  shimmerClass: string;
  marqueeDotClass: string;
  compactSubtitle: string;
  wideSubtitle: string;
  emblem: React.ReactNode;
  decorativeBackground?: React.ReactNode;
  styleVariables?: React.CSSProperties;
};

type ThemeConfig = {
  accent: string;
  glow: string;
  bar: string;
  border: string;
  edge: string;
  title: string;
  titleShadow: string;
  subtitleBackground: string;
  subtitleBorder: string;
  subtitleText: string;
  deposit: string;
  dot: string;
  compactSubtitle: string;
  wideSubtitle: string;
  emblem: React.ReactNode;
  pattern: string;
  patternSize?: string;
  edgeMotion?: "spectrum";
};

function createTheme(config: ThemeConfig): PremiumHeaderTheme {
  return {
    accentColour: config.accent,
    glowColour: config.glow,
    barGradientClass: "gh-theme-bar",
    barShadowClass: "gh-theme-shadow",
    borderClass: "gh-theme-border",
    topHighlightClass: "gh-theme-highlight",
    edgeGradientClass: `gh-theme-edge ${config.edgeMotion === "spectrum" ? "gh-spectrum-edge" : ""}`,
    titleGradient: config.title,
    titleShadow: config.titleShadow,
    subtitlePillClass: "gh-theme-subtitle",
    balanceCapsuleClass: "gh-theme-balance",
    balanceLabelClass: "gh-theme-balance-label",
    depositGradientClass: "gh-theme-deposit",
    backButtonClass: "gh-theme-back",
    moreButtonClass: "gh-theme-more",
    moreButtonOpenClass: "gh-theme-more-open",
    moreButtonClosedClass: "gh-theme-more-closed",
    shimmerClass: "gh-theme-shimmer",
    marqueeDotClass: "gh-theme-dot",
    compactSubtitle: config.compactSubtitle,
    wideSubtitle: config.wideSubtitle,
    emblem: config.emblem,
    decorativeBackground: (
      <div
        aria-hidden
        className="gh-pattern pointer-events-none absolute inset-0 opacity-[.13]"
        style={{ backgroundImage: config.pattern, backgroundSize: config.patternSize ?? "18px 18px" }}
      />
    ),
    styleVariables: {
      "--gh-accent": config.accent,
      "--gh-glow": config.glow,
      "--gh-bar": config.bar,
      "--gh-border": config.border,
      "--gh-edge": config.edge,
      "--gh-sub-bg": config.subtitleBackground,
      "--gh-sub-border": config.subtitleBorder,
      "--gh-sub-text": config.subtitleText,
      "--gh-deposit": config.deposit,
      "--gh-dot": config.dot,
    } as React.CSSProperties,
  };
}

function emblem(children: React.ReactNode, extraClass = "") {
  return (
    <svg viewBox="0 0 24 24" className={`gh-emblem h-5 w-5 shrink-0 ${extraClass}`} aria-hidden="true">
      {children}
    </svg>
  );
}

const EMBLEMS = {
  teenPatti: emblem(<><rect x="4" y="5" width="11" height="15" rx="2" fill="none" stroke="currentColor" strokeWidth="1.7" transform="rotate(-9 9.5 12.5)" /><rect x="9" y="4" width="11" height="15" rx="2" fill="#081b16" stroke="currentColor" strokeWidth="1.7" /><path d="M14.5 9.3c-2.8-2.4-4.4 1.8 0 5 4.4-3.2 2.8-7.4 0-5Z" fill="currentColor" /></>),
  andarBahar: emblem(<><rect x="2.8" y="5" width="8.5" height="14" rx="1.8" fill="none" stroke="currentColor" strokeWidth="1.7" /><rect x="12.7" y="5" width="8.5" height="14" rx="1.8" fill="none" stroke="currentColor" strokeWidth="1.7" /><path d="m7 9 2.2 3L7 15l-2.2-3L7 9Zm10-1.5 3 4.5-3 4.5-3-4.5L17 7.5Z" fill="currentColor" /></>),
  dragonTiger: emblem(<><path d="M3 18c3-1 4.5-4 5.2-8.5M9 19c2.5-2.6 3-6.2 2.5-10M15 18.5c1.8-3.2 1.3-6.8.1-9.7" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" /><path d="m15.2 5 4.8 1.4-3.2 2.2Z" fill="currentColor" /><circle cx="18.4" cy="6.5" r=".8" fill="#fff3b0" /></>),
  dice: emblem(<><rect x="3.2" y="3.2" width="17.6" height="17.6" rx="4" fill="none" stroke="currentColor" strokeWidth="1.8" /><circle cx="8" cy="8" r="1.5" fill="currentColor" /><circle cx="16" cy="8" r="1.5" fill="currentColor" /><circle cx="12" cy="12" r="1.5" fill="currentColor" /><circle cx="8" cy="16" r="1.5" fill="currentColor" /><circle cx="16" cy="16" r="1.5" fill="currentColor" /></>),
  coin: emblem(<><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="2" /><circle cx="12" cy="12" r="6" fill="none" stroke="currentColor" strokeWidth="1" opacity=".65" /><path d="m12 7 1.4 2.9 3.2.5-2.3 2.2.5 3.2-2.8-1.5-2.8 1.5.5-3.2-2.3-2.2 3.2-.5Z" fill="currentColor" /></>),
  seven: emblem(<><path d="M5 5h14l-7.8 15H7.5l7.1-11.6H5Z" fill="currentColor" /><path d="M8 8h6" stroke="#29060b" strokeWidth="1.4" strokeLinecap="round" /></>),
  jhandi: emblem(<><path d="M6 21V3" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /><path d="M8 4h11l-3.2 4L19 12H8Z" fill="currentColor" /><circle cx="12.2" cy="8" r="1.4" fill="#5e2100" /></>),
  spectrum: emblem(<><circle cx="8" cy="12" r="5" fill="#22c55e" /><circle cx="16" cy="12" r="5" fill="#ef4444" /><path d="M12 7a5 5 0 0 1 0 10 5 5 0 0 1 0-10Z" fill="#a855f7" fillOpacity=".86" /></>),
  wheel: emblem(<><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="2" /><path d="M12 3v18M3 12h18M5.6 5.6l12.8 12.8M18.4 5.6 5.6 18.4" stroke="currentColor" strokeWidth="1.2" /><circle cx="12" cy="12" r="2.3" fill="currentColor" /></>, "gh-wheel-spin"),
  keno: emblem(<><circle cx="12" cy="12" r="9" fill="currentColor" /><circle cx="9" cy="8" r="2.3" fill="white" fillOpacity=".38" /><path d="M8 7v10M16 7l-7 6m3-3 4 7" fill="none" stroke="#052b32" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></>),
  plinko: emblem(<><path d="m12 3 9 17H3Z" fill="none" stroke="currentColor" strokeWidth="1.5" /><circle cx="12" cy="7" r="1.4" fill="currentColor" /><circle cx="9" cy="12" r="1.4" fill="currentColor" /><circle cx="15" cy="12" r="1.4" fill="currentColor" /><circle cx="6.5" cy="17" r="1.4" fill="currentColor" /><circle cx="12" cy="17" r="1.4" fill="currentColor" /><circle cx="17.5" cy="17" r="1.4" fill="currentColor" /></>),
  mines: emblem(<><path d="m12 2.8 8.5 6.6L12 21.2 3.5 9.4Z" fill="currentColor" /><path d="m3.5 9.4 5.3 1.4L12 21.2l3.2-10.4 5.3-1.4M8.8 10.8 12 2.8l3.2 8" fill="none" stroke="#063b2d" strokeWidth="1.2" /></>),
  tower: emblem(<><path d="M5 21V8h3V4h3v4h2V4h3v4h3v13Z" fill="currentColor" /><path d="M9 21v-5a3 3 0 0 1 6 0v5M7.5 11h2M14.5 11h2" fill="none" stroke="#391a08" strokeWidth="1.4" /></>),
  limbo: emblem(<><path d="M4 18 10 12l3.5 3.5L20 7" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /><path d="M15 7h5v5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" /><text x="3.5" y="8.5" fill="currentColor" fontSize="6" fontWeight="900">X</text></>),
  hiLo: emblem(<><path d="m7 4-4 5h3v10h2V9h3Zm10 16 4-5h-3V5h-2v10h-3Z" fill="currentColor" /><path d="M11 12h2" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></>),
  skyrise: emblem(<><path d="m3 14 8-3 4-7 2 1-1 6 5 3-1 2-5-1-3 6-2-1 1-6-7 2Z" fill="currentColor" /></>),
  nexflight: emblem(<><g transform="rotate(-16 12 12)"><path d="m3 14 8-3 4-7 2 1-1 6 5 3-1 2-5-1-3 6-2-1 1-6-7 2Z" fill="currentColor" /><path d="M2 18c4-1 6-2.3 8-4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" opacity=".7" /></g></>),
  towerCrash: emblem(<><path d="M3 21h18M7 21V5h3v16M5 5h15M10 8h8M17 5v9" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /><path d="M15.3 14h3.4l-1.7 3Z" fill="currentColor" /><path d="M7 9h3M7 13h3M7 17h3" stroke="currentColor" strokeWidth="1.1" /></>),
  starfall: emblem(<><path d="m12 2 2.2 6.7h7L15.6 13l2.2 6.8-5.8-4.2-5.8 4.2L8.4 13 2.8 8.7h7Z" fill="currentColor" /><path d="M4 3 2 5m18-2 2 2" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" /></>),
  rift: emblem(<><path d="M9 3c-5 3-5 15 0 18M15 3c5 3 5 15 0 18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" /><path d="m10 7 4 2-3 3 3 3-4 2" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" /></>),
  vault: emblem(<><rect x="3" y="4" width="18" height="16" rx="3" fill="none" stroke="currentColor" strokeWidth="2" /><circle cx="12" cy="12" r="4" fill="none" stroke="currentColor" strokeWidth="1.7" /><path d="M12 8v8M8 12h8m3-5h2" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" /></>),
};

const THEMES = {
  "casino-gold": {
    accentColour: "#f6d27a",
    glowColour: "rgba(246,210,122,.8)",
    barGradientClass: "bg-[linear-gradient(112deg,#1a1030_0%,#100b1e_46%,#0b0814_100%)]",
    barShadowClass: "shadow-[0_13px_38px_rgba(0,0,0,.58),0_0_24px_rgba(124,58,237,.13),inset_0_1px_0_rgba(255,243,176,.12)]",
    borderClass: "border-[#f6d27a]/35",
    topHighlightClass: "bg-gradient-to-r from-transparent via-[#fff3b0]/65 to-transparent",
    edgeGradientClass: "bg-[linear-gradient(90deg,#f6d27a,#b7791f,#f6d27a)]",
    titleGradient: "linear-gradient(180deg,#fff8d1 0%,#f6d27a 48%,#b7791f 100%)",
    titleShadow: "0 2px 14px rgba(246,210,122,.2)",
    subtitlePillClass: "border-[#f6d27a]/25 bg-violet-500/[.13] text-[#ffe8a3]/75",
    balanceCapsuleClass: "border-[#f6d27a]/25 bg-black/35",
    balanceLabelClass: "text-[#f6d27a]/50",
    depositGradientClass: "border-[#f6d27a]/45 bg-[linear-gradient(145deg,#38d67a,#168c4d_58%,#b7791f)] shadow-[0_0_17px_rgba(34,197,94,.28),inset_0_1px_0_rgba(255,255,255,.35)]",
    backButtonClass: "border-[#f6d27a]/35 bg-white/[0.055] text-[#fff3b0]/85 hover:border-[#f6d27a]/60 hover:bg-[#f6d27a]/10 hover:text-[#fff3b0]",
    moreButtonClass: "text-[#fff3b0]/70",
    moreButtonOpenClass: "border-[#f6d27a]/65 bg-[#f6d27a]/15 text-[#fff3b0]",
    moreButtonClosedClass: "border-[#f6d27a]/30 bg-white/[0.045] hover:border-[#f6d27a]/55 hover:text-[#fff3b0]",
    shimmerClass: "bg-gradient-to-r from-transparent via-[#fff3b0]/[.09] to-transparent",
    marqueeDotClass: "bg-[#f6d27a] shadow-[0_0_7px_rgba(246,210,122,.8)]",
    compactSubtitle: "10 Lines",
    wideSubtitle: "10 Lines · Free Spins",
    emblem: (
      <svg viewBox="0 0 16 16" className="h-3.5 w-3.5 shrink-0 text-[#f6d27a] drop-shadow-[0_0_5px_rgba(246,210,122,.55)]" aria-hidden="true">
        <path d="M8 0.8 9.6 6.4 15.2 8l-5.6 1.6L8 15.2 6.4 9.6.8 8l5.6-1.6Z" fill="currentColor" />
        <circle cx="8" cy="8" r="1.5" fill="#fff8d1" />
      </svg>
    ),
    decorativeBackground: null,
    styleVariables: undefined,
  },
  "card-room": createTheme({
    accent: "#d6b85f", glow: "rgba(214,184,95,.58)",
    bar: "linear-gradient(112deg,#123d2d 0%,#08251d 50%,#06140f 100%)", border: "rgba(214,184,95,.42)", edge: "linear-gradient(90deg,#765a16,#f0d77d,#765a16)",
    title: "linear-gradient(180deg,#fff7ca,#e7ca70 55%,#ad7f22)", titleShadow: "0 2px 14px rgba(214,184,95,.25)",
    subtitleBackground: "rgba(3,35,25,.72)", subtitleBorder: "rgba(214,184,95,.3)", subtitleText: "#f5e7ad", deposit: "linear-gradient(145deg,#2fbd77,#137246 58%,#b48b2b)", dot: "#d6b85f",
    compactSubtitle: "3 CARD DUEL", wideSubtitle: "LIVE · THREE CARD DUEL", emblem: EMBLEMS.teenPatti,
    pattern: "radial-gradient(circle at 2px 2px,rgba(255,255,255,.17) 1px,transparent 1.4px)", patternSize: "9px 9px",
  }),
  "card-room-bahar": createTheme({
    accent: "#ffb86b", glow: "rgba(255,184,107,.5)",
    bar: "linear-gradient(112deg,#104537 0%,#092a22 52%,#07130f 100%)", border: "rgba(255,184,107,.42)", edge: "linear-gradient(90deg,#176b52,#ffcf83,#176b52)",
    title: "linear-gradient(180deg,#fff1c4,#ffb86b 54%,#4fc39a)", titleShadow: "0 2px 14px rgba(255,184,107,.25)",
    subtitleBackground: "rgba(7,62,48,.58)", subtitleBorder: "rgba(255,184,107,.32)", subtitleText: "#ffe1b5", deposit: "linear-gradient(145deg,#ffb86b,#1f9a71 58%,#86601b)", dot: "#ffb86b",
    compactSubtitle: "PICK A SIDE", wideSubtitle: "ANDAR · BAHAR · 1.96×", emblem: EMBLEMS.andarBahar,
    pattern: "repeating-linear-gradient(45deg,transparent 0 8px,rgba(255,210,145,.11) 9px 10px)", patternSize: "14px 14px",
  }),
  "dragon-red": createTheme({
    accent: "#ff5a4f", glow: "rgba(255,60,45,.62)",
    bar: "linear-gradient(112deg,#5b0a10 0%,#26070b 48%,#100305 100%)", border: "rgba(255,193,92,.46)", edge: "linear-gradient(90deg,#ff3b2f,#f6d27a,#ff3b2f)",
    title: "linear-gradient(180deg,#fff3bd,#ffb448 45%,#f04438)", titleShadow: "0 2px 15px rgba(255,68,47,.36)",
    subtitleBackground: "rgba(104,7,14,.55)", subtitleBorder: "rgba(255,193,92,.34)", subtitleText: "#ffd79a", deposit: "linear-gradient(145deg,#ff714f,#c9182b 62%,#d69d2d)", dot: "#ff5a4f",
    compactSubtitle: "DRAGON · TIGER", wideSubtitle: "LIVE · DRAGON VS TIGER", emblem: EMBLEMS.dragonTiger,
    pattern: "repeating-linear-gradient(125deg,transparent 0 13px,rgba(255,202,104,.12) 14px 15px)", patternSize: "22px 22px",
  }),
  "royal-dice": createTheme({
    accent: "#f05a5a", glow: "rgba(240,90,90,.5)",
    bar: "linear-gradient(112deg,#641724 0%,#2e0d18 48%,#12080d 100%)", border: "rgba(255,232,190,.5)", edge: "linear-gradient(90deg,#b52336,#fff0c7,#b52336)",
    title: "linear-gradient(180deg,#fffdf0,#ffe1a8 55%,#ef6b62)", titleShadow: "0 2px 14px rgba(255,219,164,.2)",
    subtitleBackground: "rgba(255,244,219,.1)", subtitleBorder: "rgba(255,235,195,.34)", subtitleText: "#fff1d1", deposit: "linear-gradient(145deg,#ff7f72,#bd293f 62%,#d4a33a)", dot: "#fff0c7",
    compactSubtitle: "ROLL TO WIN", wideSubtitle: "DICE · PROVABLY FAIR", emblem: EMBLEMS.dice,
    pattern: "radial-gradient(circle,rgba(255,246,220,.22) 0 1.2px,transparent 1.5px)", patternSize: "13px 13px",
  }),
  "royal-coin": createTheme({
    accent: "#e7b84b", glow: "rgba(231,184,75,.55)",
    bar: "linear-gradient(112deg,#173454 0%,#0b1c32 50%,#070d17 100%)", border: "rgba(231,184,75,.45)", edge: "linear-gradient(90deg,#266c99,#f4d577,#266c99)",
    title: "linear-gradient(180deg,#fff8d2,#e7b84b 56%,#9a6a17)", titleShadow: "0 2px 14px rgba(231,184,75,.25)",
    subtitleBackground: "rgba(20,62,99,.5)", subtitleBorder: "rgba(231,184,75,.3)", subtitleText: "#f6e2a1", deposit: "linear-gradient(145deg,#f5d268,#b77b18 58%,#2d739c)", dot: "#e7b84b",
    compactSubtitle: "HEADS · TAILS", wideSubtitle: "HEADS OR TAILS · 1.96×", emblem: EMBLEMS.coin,
    pattern: "radial-gradient(circle at center,transparent 0 4px,rgba(231,184,75,.13) 4.5px 5px,transparent 5.5px)", patternSize: "18px 18px",
  }),
  "royal-seven": createTheme({
    accent: "#ff3b5c", glow: "rgba(255,59,92,.58)",
    bar: "linear-gradient(112deg,#3d102e 0%,#22091d 48%,#10060e 100%)", border: "rgba(255,213,105,.45)", edge: "linear-gradient(90deg,#ff3154,#ffd66b,#ff3154)",
    title: "linear-gradient(180deg,#fff6c8,#ffd45e 48%,#ff3b5c)", titleShadow: "0 2px 15px rgba(255,59,92,.3)",
    subtitleBackground: "rgba(111,17,61,.45)", subtitleBorder: "rgba(255,213,105,.32)", subtitleText: "#ffe39a", deposit: "linear-gradient(145deg,#ff6b7e,#d81745 60%,#c58d23)", dot: "#ff3b5c",
    compactSubtitle: "LUCKY 7", wideSubtitle: "LOW · SEVEN · HIGH", emblem: EMBLEMS.seven,
    pattern: "repeating-linear-gradient(135deg,transparent 0 10px,rgba(255,214,107,.12) 11px 12px)", patternSize: "18px 18px",
  }),
  "festival-saffron": createTheme({
    accent: "#ff9f1c", glow: "rgba(255,159,28,.6)",
    bar: "linear-gradient(112deg,#682405 0%,#351405 50%,#160904 100%)", border: "rgba(255,199,92,.48)", edge: "linear-gradient(90deg,#ff7a00,#ffe08a,#e14d00)",
    title: "linear-gradient(180deg,#fff4bd,#ffbd45 50%,#f06b13)", titleShadow: "0 2px 16px rgba(255,135,20,.34)",
    subtitleBackground: "rgba(126,42,3,.48)", subtitleBorder: "rgba(255,199,92,.34)", subtitleText: "#ffe1a0", deposit: "linear-gradient(145deg,#ffba3d,#e66a0b 62%,#a83909)", dot: "#ff9f1c",
    compactSubtitle: "SIX DICE", wideSubtitle: "SIX DICE · UP TO 50×", emblem: EMBLEMS.jhandi,
    pattern: "repeating-linear-gradient(90deg,transparent 0 11px,rgba(255,221,137,.14) 12px 13px)", patternSize: "20px 20px",
  }),
  "neon-spectrum": createTheme({
    accent: "#a855f7", glow: "rgba(168,85,247,.58)",
    bar: "linear-gradient(112deg,#101522 0%,#0a0c15 52%,#151020 100%)", border: "rgba(168,85,247,.4)", edge: "linear-gradient(90deg,#22c55e,#eab308,#ef4444,#a855f7,#22d3ee,#22c55e)",
    title: "linear-gradient(90deg,#68f29a,#ffe272 38%,#ff7878 68%,#c084fc)", titleShadow: "0 2px 15px rgba(168,85,247,.26)",
    subtitleBackground: "rgba(88,28,135,.28)", subtitleBorder: "rgba(192,132,252,.32)", subtitleText: "#f0d8ff", deposit: "linear-gradient(145deg,#22c55e,#8b5cf6 52%,#ef4444)", dot: "#c084fc",
    compactSubtitle: "LIVE ROUNDS", wideSubtitle: "COLOUR · NUMBER · SIZE", emblem: EMBLEMS.spectrum,
    pattern: "linear-gradient(90deg,rgba(34,197,94,.1),rgba(168,85,247,.1),rgba(239,68,68,.1))", patternSize: "100% 100%", edgeMotion: "spectrum",
  }),
  "carnival-wheel": createTheme({
    accent: "#ff4da6", glow: "rgba(255,77,166,.58)",
    bar: "linear-gradient(112deg,#57114e 0%,#2e0b35 48%,#160819 100%)", border: "rgba(255,188,73,.46)", edge: "linear-gradient(90deg,#ff3fa4,#ffcf4f,#8b5cf6,#ff3fa4)",
    title: "linear-gradient(180deg,#fff1b4,#ffbd45 46%,#ff4da6)", titleShadow: "0 2px 16px rgba(255,77,166,.33)",
    subtitleBackground: "rgba(112,18,92,.42)", subtitleBorder: "rgba(255,190,72,.34)", subtitleText: "#ffe29a", deposit: "linear-gradient(145deg,#ffbd3f,#ff3d9a 56%,#8b3fd9)", dot: "#ffcf4f",
    compactSubtitle: "SPIN THE WHEEL", wideSubtitle: "WHEEL · UP TO 11.76×", emblem: EMBLEMS.wheel,
    pattern: "conic-gradient(from 45deg,rgba(255,77,166,.12),transparent 25%,rgba(255,194,65,.12) 50%,transparent 75%,rgba(255,77,166,.12))", patternSize: "32px 32px",
  }),
  "lotto-teal": createTheme({
    accent: "#14b8a6", glow: "rgba(20,184,166,.58)",
    bar: "linear-gradient(112deg,#064e58 0%,#062d3c 50%,#06131d 100%)", border: "rgba(45,212,191,.42)", edge: "linear-gradient(90deg,#0e7490,#5eead4,#3b82f6)",
    title: "linear-gradient(180deg,#dcfffb,#5eead4 50%,#38bdf8)", titleShadow: "0 2px 15px rgba(45,212,191,.3)",
    subtitleBackground: "rgba(8,76,86,.48)", subtitleBorder: "rgba(94,234,212,.3)", subtitleText: "#bffcf4", deposit: "linear-gradient(145deg,#34d399,#0891b2 60%,#2563eb)", dot: "#5eead4",
    compactSubtitle: "PICK · DRAW", wideSubtitle: "PICK · DRAW · MATCH", emblem: EMBLEMS.keno,
    pattern: "radial-gradient(circle,rgba(94,234,212,.18) 0 2px,transparent 2.4px)", patternSize: "16px 16px",
  }),
  "pachinko-neon": createTheme({
    accent: "#22d3ee", glow: "rgba(34,211,238,.62)",
    bar: "linear-gradient(112deg,#072d41 0%,#11112d 50%,#210b2b 100%)", border: "rgba(34,211,238,.45)", edge: "linear-gradient(90deg,#22d3ee,#d946ef,#22d3ee)",
    title: "linear-gradient(90deg,#a5f3fc,#22d3ee 50%,#f0abfc)", titleShadow: "0 2px 16px rgba(34,211,238,.34)",
    subtitleBackground: "rgba(8,55,78,.5)", subtitleBorder: "rgba(34,211,238,.32)", subtitleText: "#b9f6ff", deposit: "linear-gradient(145deg,#22d3ee,#4f46e5 55%,#d946ef)", dot: "#f0abfc",
    compactSubtitle: "DROP THE BALL", wideSubtitle: "PACHINKO · MULTIPLIERS", emblem: EMBLEMS.plinko,
    pattern: "radial-gradient(circle,rgba(34,211,238,.26) 0 1.3px,transparent 1.6px),radial-gradient(circle,rgba(217,70,239,.2) 0 1.2px,transparent 1.5px)", patternSize: "14px 14px,14px 14px",
  }),
  "gem-vault": createTheme({
    accent: "#34d399", glow: "rgba(52,211,153,.56)",
    bar: "linear-gradient(112deg,#063d31 0%,#071f1b 48%,#050b0a 100%)", border: "rgba(52,211,153,.4)", edge: "linear-gradient(90deg,#047857,#6ee7b7,#b7f7d8,#047857)",
    title: "linear-gradient(180deg,#e0fff4,#6ee7b7 50%,#2f9f7b)", titleShadow: "0 2px 15px rgba(52,211,153,.3)",
    subtitleBackground: "rgba(4,78,62,.4)", subtitleBorder: "rgba(110,231,183,.3)", subtitleText: "#c7f9e7", deposit: "linear-gradient(145deg,#6ee7b7,#059669 60%,#1f6b54)", dot: "#6ee7b7",
    compactSubtitle: "FIND THE GEMS", wideSubtitle: "5×5 · PROVABLY FAIR", emblem: EMBLEMS.mines,
    pattern: "linear-gradient(30deg,transparent 42%,rgba(110,231,183,.13) 43% 45%,transparent 46%),linear-gradient(150deg,transparent 42%,rgba(110,231,183,.1) 43% 45%,transparent 46%)", patternSize: "20px 20px",
  }),
  "ember-tower": createTheme({
    accent: "#f97316", glow: "rgba(249,115,22,.58)",
    bar: "linear-gradient(112deg,#30261f 0%,#171514 48%,#0c0908 100%)", border: "rgba(249,115,22,.44)", edge: "linear-gradient(90deg,#78350f,#fb923c,#f6d27a,#78350f)",
    title: "linear-gradient(180deg,#fff0c2,#fb923c 52%,#b9470d)", titleShadow: "0 2px 16px rgba(249,115,22,.33)",
    subtitleBackground: "rgba(91,39,9,.42)", subtitleBorder: "rgba(251,146,60,.32)", subtitleText: "#ffd5a5", deposit: "linear-gradient(145deg,#f6c35b,#f97316 58%,#7c2d12)", dot: "#fb923c",
    compactSubtitle: "CLIMB THE TOWER", wideSubtitle: "CLIMB · DODGE DRAGONS", emblem: EMBLEMS.tower,
    pattern: "repeating-linear-gradient(0deg,transparent 0 8px,rgba(251,146,60,.11) 9px 10px),repeating-linear-gradient(90deg,transparent 0 17px,rgba(255,255,255,.07) 18px 19px)", patternSize: "24px 20px",
  }),
  "high-roller": createTheme({
    accent: "#2f7cff", glow: "rgba(47,124,255,.6)",
    bar: "linear-gradient(112deg,#071a38 0%,#060d1d 50%,#03060c 100%)", border: "rgba(47,124,255,.46)", edge: "linear-gradient(90deg,#2563eb,#60a5fa,#f6d27a,#2563eb)",
    title: "linear-gradient(180deg,#eef7ff,#60a5fa 52%,#d5aa45)", titleShadow: "0 2px 16px rgba(47,124,255,.34)",
    subtitleBackground: "rgba(18,56,121,.38)", subtitleBorder: "rgba(96,165,250,.3)", subtitleText: "#cfe4ff", deposit: "linear-gradient(145deg,#60a5fa,#2563eb 60%,#b88725)", dot: "#60a5fa",
    compactSubtitle: "CHASE THE X", wideSubtitle: "PURE MULTIPLIER", emblem: EMBLEMS.limbo,
    pattern: "repeating-linear-gradient(120deg,transparent 0 14px,rgba(96,165,250,.12) 15px 16px)", patternSize: "22px 22px",
  }),
  "high-roller-hilo": createTheme({
    accent: "#f2c14e", glow: "rgba(242,193,78,.52)",
    bar: "linear-gradient(112deg,#111827 0%,#081122 48%,#03060d 100%)", border: "rgba(242,193,78,.44)", edge: "linear-gradient(90deg,#0ea5e9,#f2c14e,#0ea5e9)",
    title: "linear-gradient(180deg,#fff8d7,#f2c14e 50%,#38bdf8)", titleShadow: "0 2px 15px rgba(242,193,78,.28)",
    subtitleBackground: "rgba(15,48,83,.5)", subtitleBorder: "rgba(242,193,78,.3)", subtitleText: "#f9e8ac", deposit: "linear-gradient(145deg,#f2c14e,#0ea5e9 62%,#1d4ed8)", dot: "#f2c14e",
    compactSubtitle: "HIGH OR LOW", wideSubtitle: "READ THE NEXT CARD", emblem: EMBLEMS.hiLo,
    pattern: "linear-gradient(135deg,transparent 45%,rgba(56,189,248,.12) 46% 50%,transparent 51%)", patternSize: "18px 18px",
  }),
  "arcade-sky": createTheme({
    accent: "#ff3355", glow: "rgba(255,51,85,.56)",
    bar: "linear-gradient(112deg,#243029 0%,#111815 48%,#080b09 100%)", border: "rgba(255,51,85,.44)", edge: "linear-gradient(90deg,#343d38,#ff3355,#aeb8b2,#ff3355,#343d38)",
    title: "linear-gradient(180deg,#fff4f4,#ff6b81 52%,#d7193a)", titleShadow: "0 2px 16px rgba(255,51,85,.34)",
    subtitleBackground: "rgba(71,17,27,.5)", subtitleBorder: "rgba(255,51,85,.34)", subtitleText: "#ffd7de", deposit: "linear-gradient(145deg,#ff6179,#d7163a 60%,#6d151f)", dot: "#ff3355",
    compactSubtitle: "FLY · CASH OUT", wideSubtitle: "CRASH · FLY · CASH OUT", emblem: EMBLEMS.skyrise,
    pattern: "repeating-conic-gradient(from 8deg at 8% 100%,rgba(178,188,202,.1) 0deg 5deg,transparent 5deg 12deg)", patternSize: "100% 100%",
  }),
  "arcade-nexflight": createTheme({
    accent: "#d946ef", glow: "rgba(217,70,239,.62)",
    bar: "linear-gradient(112deg,#35105a 0%,#190c2d 48%,#09070f 100%)", border: "rgba(217,70,239,.46)", edge: "linear-gradient(90deg,#7c3aed,#d946ef,#f0abfc,#7c3aed)",
    title: "linear-gradient(180deg,#fdf4ff,#e879f9 50%,#a855f7)", titleShadow: "0 2px 17px rgba(217,70,239,.4)",
    subtitleBackground: "rgba(88,28,135,.42)", subtitleBorder: "rgba(232,121,249,.34)", subtitleText: "#f8d8ff", deposit: "linear-gradient(145deg,#e879f9,#a855f7 58%,#581c87)", dot: "#e879f9",
    compactSubtitle: "VIOLET FLIGHT", wideSubtitle: "RIDE THE VIOLET CLIMB", emblem: EMBLEMS.nexflight,
    pattern: "linear-gradient(rgba(217,70,239,.1) 1px,transparent 1px),linear-gradient(90deg,rgba(139,92,246,.1) 1px,transparent 1px)", patternSize: "18px 18px",
  }),
  "arcade-industrial": createTheme({
    accent: "#f6b817", glow: "rgba(246,184,23,.58)",
    bar: "linear-gradient(112deg,#4a3522 0%,#241d17 48%,#11100e 100%)", border: "rgba(246,184,23,.46)", edge: "repeating-linear-gradient(135deg,#f6b817 0 9px,#171717 9px 18px)",
    title: "linear-gradient(180deg,#fff5c4,#f6c844 52%,#e77b16)", titleShadow: "0 2px 16px rgba(246,184,23,.34)",
    subtitleBackground: "rgba(99,62,20,.42)", subtitleBorder: "rgba(246,184,23,.34)", subtitleText: "#ffe3a1", deposit: "linear-gradient(145deg,#ffd45b,#e98a17 58%,#73501d)", dot: "#f6b817",
    compactSubtitle: "BUILD · COLLECT", wideSubtitle: "BUILD · BALANCE · COLLECT", emblem: EMBLEMS.towerCrash,
    pattern: "linear-gradient(155deg,transparent 0 45%,rgba(125,183,218,.13) 46% 49%,transparent 50%),repeating-linear-gradient(90deg,rgba(231,139,40,.08) 0 2px,transparent 2px 18px)", patternSize: "32px 24px,20px 20px",
  }),
  "arcade-star": createTheme({
    accent: "#a78bfa", glow: "rgba(167,139,250,.62)",
    bar: "linear-gradient(112deg,#302066 0%,#17163b 48%,#0a0918 100%)", border: "rgba(167,139,250,.45)", edge: "linear-gradient(90deg,#7c3aed,#c4b5fd,#ec4899,#7c3aed)",
    title: "linear-gradient(180deg,#faf5ff,#c4b5fd 50%,#f0abfc)", titleShadow: "0 2px 17px rgba(167,139,250,.38)",
    subtitleBackground: "rgba(76,29,149,.35)", subtitleBorder: "rgba(196,181,253,.3)", subtitleText: "#eee8ff", deposit: "linear-gradient(145deg,#c4b5fd,#7c3aed 58%,#db2777)", dot: "#c4b5fd",
    compactSubtitle: "MATCH THE STARS", wideSubtitle: "MATCH 2 OR 3 · UP TO 12×", emblem: EMBLEMS.starfall,
    pattern: "radial-gradient(circle,rgba(255,255,255,.4) 0 1px,transparent 1.3px)", patternSize: "17px 19px",
  }),
  "arcade-rift": createTheme({
    accent: "#22e0d2", glow: "rgba(34,224,210,.62)",
    bar: "linear-gradient(112deg,#063b44 0%,#12243b 50%,#110b2c 100%)", border: "rgba(34,224,210,.45)", edge: "linear-gradient(90deg,#22e0d2,#67e8f9,#8b5cf6,#22e0d2)",
    title: "linear-gradient(90deg,#ccfbf1,#22e0d2 52%,#a78bfa)", titleShadow: "0 2px 17px rgba(34,224,210,.36)",
    subtitleBackground: "rgba(8,83,89,.38)", subtitleBorder: "rgba(34,224,210,.32)", subtitleText: "#c8fffb", deposit: "linear-gradient(145deg,#5eead4,#0891b2 58%,#7c3aed)", dot: "#22e0d2",
    compactSubtitle: "ENTER THE RIFT", wideSubtitle: "CHOOSE RISK · RUN THE RIFT", emblem: EMBLEMS.rift,
    pattern: "repeating-radial-gradient(ellipse at center,transparent 0 6px,rgba(34,224,210,.12) 7px 8px,transparent 9px 14px)", patternSize: "28px 20px",
  }),
  "arcade-vault": createTheme({
    accent: "#e6a945", glow: "rgba(230,169,69,.58)",
    bar: "linear-gradient(112deg,#3a2a16 0%,#20180e 48%,#0d0b08 100%)", border: "rgba(230,169,69,.46)", edge: "linear-gradient(90deg,#81531c,#e6a945,#fff0b4,#81531c)",
    title: "linear-gradient(90deg,#fff5cf,#e6a945 52%,#a86e25)", titleShadow: "0 2px 17px rgba(230,169,69,.34)",
    subtitleBackground: "rgba(91,59,19,.4)", subtitleBorder: "rgba(230,169,69,.32)", subtitleText: "#f7dfae", deposit: "linear-gradient(145deg,#f2ca6b,#c47a22 58%,#66411b)", dot: "#e6a945",
    compactSubtitle: "CRACK THE VAULT", wideSubtitle: "ONE VAULT · 4.90×", emblem: EMBLEMS.vault,
    pattern: "linear-gradient(rgba(230,169,69,.11) 1px,transparent 1px),linear-gradient(90deg,rgba(230,169,69,.11) 1px,transparent 1px)", patternSize: "13px 13px",
  }),
} as const satisfies Record<string, PremiumHeaderTheme>;

export type GameHeaderTheme = "default" | keyof typeof THEMES;

function fmtPKR(n: number) {
  return n.toLocaleString("en-PK", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/**
 * Floating glass pill header shared by both game wrappers.
 * Pure presentation: every action is handled by the wrapper.
 */
export function GameHeaderBar({
  name,
  subtitle,
  balance,
  locked,
  moreOpen,
  onBack,
  onDeposit,
  onToggleMore,
  headerRef,
  headerTheme = "default",
  headerCenter,
}: {
  name: string;
  subtitle: string;
  balance: number;
  locked: boolean;
  moreOpen: boolean;
  onBack: () => void;
  onDeposit: () => void;
  onToggleMore: () => void;
  headerRef?: React.Ref<HTMLElement>;
  headerTheme?: GameHeaderTheme;
  headerCenter?: React.ReactNode;
}) {
  const theme = headerTheme === "default" ? null : THEMES[headerTheme];
  const previousBalance = useRef(balance);
  const flashTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [balanceFlash, setBalanceFlash] = useState<"up" | "down" | null>(null);

  useEffect(() => {
    const previous = previousBalance.current;
    previousBalance.current = balance;
    if (headerTheme === "default" || balance === previous) return;
    if (flashTimer.current) clearTimeout(flashTimer.current);
    setBalanceFlash(balance > previous ? "up" : "down");
    flashTimer.current = setTimeout(() => {
      setBalanceFlash(null);
      flashTimer.current = null;
    }, 720);
  }, [balance, headerTheme]);

  useEffect(() => () => {
    if (flashTimer.current) clearTimeout(flashTimer.current);
  }, []);

  if (theme) {
    return (
      <header
        ref={headerRef}
        className="gh-premium-header relative z-[70] flex-shrink-0 px-3 pb-2 sm:px-4 lg:px-0 lg:pb-0"
        style={{ paddingTop: "max(0.75rem, env(safe-area-inset-top))" }}
      >
        <style>{`
          @keyframes gh-shimmer-sweep{0%,72%{transform:translate3d(-145%,0,0)}92%,100%{transform:translate3d(145%,0,0)}}
          @keyframes gh-marquee-blink{0%,100%{opacity:.35;transform:scale(.78)}50%{opacity:1;transform:scale(1)}}
          @keyframes gh-spectrum-flow{0%{background-position:0% 50%}50%{background-position:100% 50%}100%{background-position:0% 50%}}
          @keyframes gh-wheel-turn{to{transform:rotate(360deg)}}
          @keyframes gh-balance-rise{0%{background-color:rgba(34,197,94,.28);box-shadow:0 0 0 rgba(34,197,94,0)}45%{background-color:rgba(34,197,94,.16);box-shadow:0 0 22px rgba(34,197,94,.28)}100%{background-color:rgba(9,7,14,.62);box-shadow:0 0 0 rgba(34,197,94,0)}}
          @keyframes gh-balance-fall{0%{background-color:rgba(244,63,94,.25);box-shadow:0 0 0 rgba(244,63,94,0)}45%{background-color:rgba(244,63,94,.13);box-shadow:0 0 18px rgba(244,63,94,.2)}100%{background-color:rgba(9,7,14,.62);box-shadow:0 0 0 rgba(244,63,94,0)}}
          .gh-casino-bar{isolation:isolate}
          .gh-shimmer{animation:gh-shimmer-sweep 6s ease-in-out infinite;will-change:transform}
          .gh-theme-bar{background:var(--gh-bar)}
          .gh-theme-shadow{box-shadow:0 13px 38px rgba(0,0,0,.58),0 0 24px var(--gh-glow),inset 0 1px 0 rgba(255,255,255,.12)}
          .gh-theme-border{border-color:var(--gh-border)}
          .gh-theme-highlight{background:linear-gradient(90deg,transparent,color-mix(in srgb,var(--gh-accent) 62%,white),transparent)}
          .gh-theme-edge{background:var(--gh-edge)}
          .gh-theme-shimmer{background:linear-gradient(90deg,transparent,color-mix(in srgb,var(--gh-accent) 12%,transparent),transparent)}
          .gh-theme-subtitle{border-color:var(--gh-sub-border);background:var(--gh-sub-bg);color:var(--gh-sub-text)}
          .gh-theme-balance{border-color:var(--gh-border);background:rgba(0,0,0,.35)}
          .gh-theme-balance-label{color:var(--gh-accent);opacity:.58}
          .gh-theme-deposit{border-color:var(--gh-border);background:var(--gh-deposit);box-shadow:0 0 17px var(--gh-glow),inset 0 1px 0 rgba(255,255,255,.35)}
          .gh-theme-back{border-color:var(--gh-border);background:rgba(255,255,255,.055);color:var(--gh-accent)}
          .gh-theme-back:hover{border-color:var(--gh-accent);background:color-mix(in srgb,var(--gh-accent) 10%,transparent);color:white}
          .gh-theme-more{color:var(--gh-accent)}
          .gh-theme-more-open{border-color:var(--gh-accent);background:color-mix(in srgb,var(--gh-accent) 15%,transparent);color:white}
          .gh-theme-more-closed{border-color:var(--gh-border);background:rgba(255,255,255,.045)}
          .gh-theme-more-closed:hover{border-color:var(--gh-accent);color:white}
          .gh-theme-dot{background:var(--gh-dot);box-shadow:0 0 7px var(--gh-glow)}
          .gh-emblem{color:var(--gh-accent);filter:drop-shadow(0 0 5px var(--gh-glow))}
          .gh-spectrum-edge{background-size:250% 100%;animation:gh-spectrum-flow 8s linear infinite}
          .gh-wheel-spin{transform-origin:center;animation:gh-wheel-turn 12s linear infinite}
          .gh-header-center{pointer-events:none}
          .gh-balance-up{animation:gh-balance-rise .72s ease-out both}
          .gh-balance-down{animation:gh-balance-fall .72s ease-out both}
          .gh-dot{animation:gh-marquee-blink 2.2s ease-in-out infinite}
          @media(min-width:1024px){
            .gh-premium-header{padding-top:0!important}
            .gh-casino-bar{height:64px;min-height:64px;padding:0;border-radius:0 0 14px 14px;border-left-color:transparent!important;border-right-color:transparent!important;border-top-color:transparent!important;box-shadow:inset 0 1px 0 rgba(255,255,255,.09),0 5px 16px rgba(0,0,0,.22)}
            .gh-header-content{height:100%}
            .gh-title{font-size:23px!important;letter-spacing:.075em!important}
            .gh-subtitle{font-size:10px!important;line-height:14px!important;padding:1px 10px!important}
            .gh-center-emblem svg{height:28px!important;width:28px!important}
            .gh-more-dropdown{top:64px!important}
          }
          @media(prefers-reduced-motion:reduce){.gh-shimmer,.gh-dot,.gh-balance-up,.gh-balance-down,.gh-spectrum-edge,.gh-wheel-spin{animation:none!important;will-change:auto}}
        `}</style>
        <div
          className={`gh-casino-bar relative mx-auto flex min-h-[52px] w-full max-w-none items-center justify-between gap-1.5 overflow-hidden rounded-[21px] border p-1.5 ${theme.borderClass} ${theme.barGradientClass} ${theme.barShadowClass}`}
          style={theme.styleVariables}
        >
          <div aria-hidden className={`pointer-events-none absolute inset-x-0 top-0 h-px ${theme.topHighlightClass}`} />
          <div aria-hidden className={`pointer-events-none absolute inset-x-0 bottom-0 h-px ${theme.edgeGradientClass}`} />
          <div aria-hidden className={`gh-shimmer pointer-events-none absolute inset-y-0 left-0 z-0 w-[42%] -skew-x-12 ${theme.shimmerClass}`} />
          {theme.decorativeBackground}

          <div className="gh-header-content relative z-10 mx-auto flex w-full max-w-[1400px] items-center justify-between gap-1.5 lg:px-6">
          <div className="flex min-w-0 flex-1 items-center gap-1.5 min-[390px]:gap-2">
            <button
              onClick={onBack}
              disabled={locked}
              aria-label="Back"
              className={`flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full border shadow-[inset_0_1px_0_rgba(255,255,255,.1)] transition-all active:scale-95 disabled:cursor-not-allowed disabled:opacity-40 ${theme.backButtonClass}`}
            >
              <ChevronLeft className="h-5 w-5" />
            </button>

            <div className="min-w-0">
              <div className="flex items-center gap-1">
                {theme.emblem}
                <div
                  className="gh-title truncate text-[13px] font-extrabold leading-none tracking-[.06em] min-[390px]:text-[14px] sm:text-[16px]"
                  style={{
                    background: theme.titleGradient,
                    WebkitBackgroundClip: "text",
                    backgroundClip: "text",
                    color: "transparent",
                    textShadow: theme.titleShadow,
                  }}
                >
                  {name.toUpperCase()}
                </div>
              </div>
              <div className={`gh-subtitle mt-1 w-fit max-w-full whitespace-nowrap rounded-full border px-1.5 py-[1px] text-[7px] font-bold uppercase tracking-[.11em] min-[430px]:px-2 min-[430px]:text-[8px] ${theme.subtitlePillClass}`}>
                <span className="min-[430px]:hidden">{theme.compactSubtitle}</span>
                <span className="hidden min-[430px]:inline">{theme.wideSubtitle}</span>
              </div>
            </div>
          </div>

          <div className="relative z-10 flex flex-shrink-0 items-center gap-1">
            <div className={`gh-balance flex h-10 min-w-[82px] max-w-[98px] items-center gap-1.5 rounded-full border px-2 shadow-[inset_0_1px_0_rgba(255,255,255,.07)] ${theme.balanceCapsuleClass} ${balanceFlash === "up" ? "gh-balance-up" : balanceFlash === "down" ? "gh-balance-down" : ""}`}>
              <svg viewBox="0 0 22 22" className="h-4 w-4 shrink-0 drop-shadow-[0_0_6px_rgba(246,210,122,.35)]" aria-hidden="true">
                <defs><linearGradient id="gh-coin-gradient" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#fff3b0" /><stop offset=".5" stopColor="#f6d27a" /><stop offset="1" stopColor="#a86716" /></linearGradient></defs>
                <circle cx="11" cy="11" r="9" fill="url(#gh-coin-gradient)" stroke="#fff3b0" strokeWidth=".8" />
                <circle cx="11" cy="11" r="6.1" fill="none" stroke="#8a5713" strokeOpacity=".55" />
                <path d="M12.8 7.1h-2.5c-1.2 0-2 .6-2 1.5 0 2.4 5.3 1.2 5.3 3.6 0 1-.9 1.7-2.3 1.7H8.5M11 5.8v10.4" fill="none" stroke="#70430c" strokeWidth="1.25" strokeLinecap="round" />
              </svg>
              <div className="min-w-0 leading-none">
                <div className={`text-[6px] font-bold uppercase tracking-[.16em] ${theme.balanceLabelClass}`}>Balance</div>
                <div className="mt-0.5 truncate bg-[linear-gradient(180deg,#fff,#fff3b0)] bg-clip-text font-bp-mono text-[10px] font-extrabold tabular-nums text-transparent min-[390px]:text-[11px]">{fmtPKR(balance)}</div>
              </div>
            </div>

            <button
              onClick={onDeposit}
              disabled={locked}
              aria-label="Deposit"
              className={`grid h-10 w-10 flex-shrink-0 place-items-center rounded-full border text-white transition-all hover:brightness-110 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40 ${theme.depositGradientClass}`}
            >
              <svg viewBox="0 0 20 20" className="h-[18px] w-[18px]" aria-hidden="true"><path d="M10 4v12M4 10h12" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" /></svg>
            </button>

            <button
              onClick={onToggleMore}
              disabled={locked}
              aria-label="More"
              className={`flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full border shadow-[inset_0_1px_0_rgba(255,255,255,.08)] transition-all active:scale-95 disabled:cursor-not-allowed disabled:opacity-40 ${theme.moreButtonClass} ${moreOpen ? theme.moreButtonOpenClass : theme.moreButtonClosedClass}`}
            >
              <MoreVertical className="h-[18px] w-[18px]" />
            </button>
          </div>

          <div className="gh-header-center absolute left-1/2 top-1/2 hidden -translate-x-1/2 -translate-y-1/2 items-center gap-4 lg:flex" aria-hidden={headerCenter ? undefined : true}>
            <span className="h-px w-20 bg-gradient-to-r from-transparent to-white/20" />
            <div className="gh-center-emblem flex items-center gap-2 rounded-full border border-white/[.08] bg-black/20 px-3 py-1.5">
              {headerCenter ?? theme.emblem}
              <span className="text-[9px] font-bold uppercase tracking-[.2em] text-white/45">Play with style</span>
            </div>
            <span className="h-px w-20 bg-gradient-to-l from-transparent to-white/20" />
          </div>
          </div>

          <div aria-hidden className="gh-marquee pointer-events-none absolute inset-x-3 bottom-[2px] z-20 flex h-1.5 items-center justify-between lg:inset-x-6">
            {Array.from({ length: 14 }, (_, dot) => <span key={dot} className={`gh-dot h-1.5 w-1.5 rounded-full ${theme.marqueeDotClass}`} style={{ animationDelay: `${dot * 120}ms` }} />)}
          </div>
        </div>
      </header>
    );
  }

  return (
    <header
      ref={headerRef}
      className="relative z-[70] flex-shrink-0 px-3 pb-2 sm:px-4 lg:px-6"
      style={{ paddingTop: "max(0.75rem, env(safe-area-inset-top))" }}
    >
      <div className="mx-auto flex w-full max-w-none items-center justify-between gap-2 rounded-full border border-white/[0.1] bg-[linear-gradient(135deg,rgba(255,255,255,0.1),rgba(255,255,255,0.03))] p-1.5 shadow-[0_12px_40px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.12)] backdrop-blur-xl">
        {/* Left: back circle + title + payout chip */}
        <div className="flex min-w-0 items-center gap-2.5">
          <button
            onClick={onBack}
            disabled={locked}
            aria-label="Back"
            className={`flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full border border-white/[0.1] bg-white/[0.07] transition-all disabled:cursor-not-allowed disabled:opacity-40 ${locked ? "" : "text-white/85 hover:bg-white/[0.12] hover:text-white active:scale-95"}`}
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <div className="min-w-0">
            <div className="truncate text-[15px] font-black leading-tight tracking-tight text-bp-text sm:text-[17px]">
              {name}
            </div>
            <div className="mt-0.5 hidden w-fit max-w-full truncate whitespace-nowrap rounded-full border border-bp-accent/25 bg-bp-accent/[0.12] px-2 py-[1px] text-[9px] font-bold uppercase tracking-[1.2px] text-bp-accent min-[380px]:block">
              {subtitle}
            </div>
          </div>
        </div>

        {/* Right: balance pill, deposit pill, more */}
        <div className="flex flex-shrink-0 items-center gap-1.5 sm:gap-2">
          <div className="flex h-10 items-center gap-2 rounded-full border border-white/[0.08] bg-black/30 pl-2.5 pr-3.5">
            <Wallet className="h-4 w-4 text-bp-accent" />
            <div className="font-bp-mono text-[13px] font-bold leading-none text-bp-text sm:text-[14px]">
              <span className="mr-1 hidden text-[9px] font-semibold text-white/40 min-[420px]:inline">PKR</span>
              {fmtPKR(balance)}
            </div>
          </div>

          <button
            onClick={onDeposit}
            disabled={locked}
            aria-label="Deposit"
            className="flex h-10 items-center justify-center gap-1.5 rounded-full bg-gradient-to-b from-[#4aa3ff] to-[#0b63d6] px-3 text-[12px] font-black uppercase tracking-wide text-[#ffffff] shadow-[0_6px_20px_rgba(43,140,255,0.45),inset_0_1px_0_rgba(255,255,255,0.35)] transition-all hover:brightness-110 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40 sm:px-4"
          >
            <ArrowDownToLine className="h-4 w-4" />
            <span className="hidden sm:inline">Deposit</span>
          </button>

          <button
            onClick={onToggleMore}
            disabled={locked}
            aria-label="More"
            className={`flex h-10 w-10 items-center justify-center rounded-full border transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${moreOpen
              ? "border-white/25 bg-white/15 text-white"
              : "border-white/[0.1] bg-white/[0.06] text-white/65 hover:text-white"
              }`}
          >
            <MoreVertical className="h-[18px] w-[18px]" />
          </button>
        </div>
      </div>
    </header>
  );
}
