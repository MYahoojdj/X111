"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { NEX_SLOTS_PAYLINES, SLOT_SYMBOLS, type SlotSymbol, type SlotsGrid, type SlotsLineWin } from "./slots-display";
import { SymbolArt } from "./symbol-art";

export type ReelsPhase = "idle" | "spinning" | "landing";

const SPIN_SEQUENCE_LENGTH = 12;
const SPIN_SEQUENCE: readonly SlotSymbol[] = [
  SLOT_SYMBOLS[0], SLOT_SYMBOLS[4], SLOT_SYMBOLS[1], SLOT_SYMBOLS[5], SLOT_SYMBOLS[2], SLOT_SYMBOLS[6],
  SLOT_SYMBOLS[3], SLOT_SYMBOLS[7], SLOT_SYMBOLS[8], SLOT_SYMBOLS[1], SLOT_SYMBOLS[4], SLOT_SYMBOLS[6],
];

export function NexSlotsReels({
  grid,
  phase,
  landingToken,
  activeWin,
  quick = false,
  turbo = false,
  onReelStop,
  onSettled,
}: {
  grid: SlotsGrid;
  phase: ReelsPhase;
  landingToken: number;
  activeWin: SlotsLineWin | null;
  quick?: boolean;
  turbo?: boolean;
  onReelStop?: (reel: number) => void;
  onSettled?: () => void;
}) {
  const [stopped, setStopped] = useState([true, true, true, true, true]);
  const [cellHeight, setCellHeight] = useState(0);
  const reelWindowRef = useRef<HTMLDivElement>(null);
  const settledRef = useRef(onSettled);
  const stopRef = useRef(onReelStop);
  settledRef.current = onSettled;
  stopRef.current = onReelStop;

  const spinningSequences = useMemo(() => Array.from({ length: 5 }, (_, reelIndex) => {
    const offset = (reelIndex * 2) % SPIN_SEQUENCE_LENGTH;
    const sequence = Array.from({ length: SPIN_SEQUENCE_LENGTH }, (_, index) => SPIN_SEQUENCE[(index + offset) % SPIN_SEQUENCE_LENGTH]);
    return [...sequence, ...sequence];
  }), []);

  useEffect(() => {
    const reelWindow = reelWindowRef.current;
    if (!reelWindow) return;
    const measure = () => {
      const nextHeight = reelWindow.clientHeight / 3;
      if (nextHeight > 0) setCellHeight((current) => Math.abs(current - nextHeight) < 0.25 ? current : nextHeight);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(reelWindow);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (phase === "spinning") setStopped([false, false, false, false, false]);
  }, [phase]);

  useEffect(() => {
    if (phase !== "landing") return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const step = reduced ? 35 : turbo ? (quick ? 38 : 90) : quick ? 75 : 180;
    const base = reduced ? 20 : turbo ? (quick ? 40 : 65) : quick ? 80 : 130;
    const timers = Array.from({ length: 5 }, (_, reel) => window.setTimeout(() => {
      setStopped((current) => current.map((value, index) => index === reel ? true : value));
      stopRef.current?.(reel);
    }, base + reel * step));
    timers.push(window.setTimeout(() => settledRef.current?.(), base + 4 * step + (reduced ? 60 : turbo ? 155 : 310)));
    return () => timers.forEach(window.clearTimeout);
  }, [landingToken, phase, quick, turbo]);

  const activeCells = useMemo(() => {
    const cells = new Set<string>();
    if (activeWin) {
      const payline = NEX_SLOTS_PAYLINES[activeWin.line];
      for (let reel = 0; reel < activeWin.count; reel += 1) cells.add(`${reel}-${payline[reel]}`);
    }
    const scatters = grid.flatMap((reel, reelIndex) => reel.map((symbol, row) => ({ symbol, reelIndex, row }))).filter((cell) => cell.symbol === "SCATTER");
    if (phase === "idle" && scatters.length >= 3) scatters.forEach(({ reelIndex, row }) => cells.add(`${reelIndex}-${row}`));
    return cells;
  }, [activeWin, grid, phase]);

  const hasWin = activeCells.size > 0;

  const polyline = activeWin
    ? NEX_SLOTS_PAYLINES[activeWin.line].map((row, reel) => `${reel * 100 + 50},${row * 100 + 50}`).join(" ")
    : null;
  const paylineEnd = activeWin ? { x: 450, y: NEX_SLOTS_PAYLINES[activeWin.line][4] * 100 + 50 } : null;

  return (
    <div className={`relative overflow-hidden rounded-[22px] border-2 border-[#c8922e]/70 bg-[#09090d] p-1.5 shadow-[inset_0_0_30px_rgba(139,92,246,.16),0_10px_32px_rgba(0,0,0,.45),0_0_0_1px_rgba(246,210,122,.12)] ${turbo ? "ns-turbo" : ""}`}>
      <style>{`
        @keyframes ns-strip{from{transform:translate3d(0,calc(-1 * var(--ns-loop)),0)}to{transform:translate3d(0,0,0)}}
        @keyframes ns-stop{0%{transform:translateY(-14px);filter:blur(2px)}68%{transform:translateY(4px);filter:blur(0)}100%{transform:none}}
        @keyframes ns-win-pulse{0%,100%{transform:scale(1)}45%{transform:scale(1.12)}}
        @keyframes ns-shimmer{0%{transform:translate3d(-180%,0,0) skewX(-20deg);opacity:0}20%{opacity:.75}65%,100%{transform:translate3d(260%,0,0) skewX(-20deg);opacity:0}}
        @keyframes ns-wild-flash{0%,100%{opacity:.25;transform:scale(.86)}50%{opacity:.9;transform:scale(1.18)}}
        @keyframes ns-scatter-ring{0%{opacity:.9;transform:scale(.72)}75%,100%{opacity:0;transform:scale(1.3)}}
        @keyframes ns-line-draw{from{stroke-dashoffset:1100}to{stroke-dashoffset:0}}
        @keyframes ns-cap-pulse{0%,100%{transform:scale(.75);opacity:.75}50%{transform:scale(1.3);opacity:1}}
        @keyframes ns-banner-pop{0%{transform:scale(.78);opacity:0}65%{transform:scale(1.06);opacity:1}100%{transform:scale(1);opacity:1}}
        @keyframes ns-rays{to{transform:rotate(360deg)}}
        @keyframes ns-coin-fall{0%{transform:translate3d(0,-42px,0) rotate(0deg) scale(.55);opacity:0}12%{opacity:1}100%{transform:translate3d(var(--ns-drift),96px,0) rotate(var(--ns-spin)) scale(1);opacity:0}}
        .ns-strip{animation:ns-strip .28s linear var(--ns-delay) infinite;will-change:transform}
        .ns-strip-cell{height:var(--ns-cell);flex:0 0 var(--ns-cell)}
        .ns-strip-symbol{filter:blur(.6px)}
        .ns-reel-shade{background:linear-gradient(to bottom,rgba(10,9,16,.55),transparent 22%,transparent 78%,rgba(10,9,16,.55))}
        .ns-stop{animation:ns-stop .36s cubic-bezier(.2,.8,.2,1) both}
        .ns-reel-window{aspect-ratio:5/3}
        .ns-cell{transition:opacity .22s ease,background-color .22s ease;will-change:opacity}
        .ns-cell-dim{opacity:.35}
        .ns-symbol{position:relative;display:grid;height:100%;width:100%;place-items:center;will-change:transform,opacity}
        .ns-cell-win .ns-symbol{animation:ns-win-pulse .9s cubic-bezier(.2,.75,.3,1) infinite;filter:drop-shadow(0 0 7px rgba(255,215,93,.95)) drop-shadow(0 0 16px rgba(255,153,0,.55))}
        .ns-cell-win::after{content:"";position:absolute;z-index:2;inset:-20%;width:35%;background:linear-gradient(90deg,transparent,rgba(255,255,255,.86),transparent);animation:ns-shimmer 1.15s ease-in-out infinite;pointer-events:none}
        .ns-cell-wild .ns-symbol{filter:brightness(1.32) drop-shadow(0 0 9px rgba(255,232,132,1)) drop-shadow(0 0 22px rgba(255,152,0,.92))}
        .ns-cell-wild::before{content:"";position:absolute;z-index:0;inset:7%;border-radius:50%;background:radial-gradient(circle,rgba(255,246,180,.8),rgba(255,176,22,.2) 45%,transparent 70%);animation:ns-wild-flash .75s ease-in-out infinite;pointer-events:none}
        .ns-cell-scatter::before{content:"";position:absolute;z-index:3;inset:7%;border:2px solid rgba(208,151,255,.9);border-radius:50%;box-shadow:0 0 13px #a855f7,inset 0 0 11px #7c3aed;animation:ns-scatter-ring 1s ease-out infinite;pointer-events:none}
        .ns-payline-glow{filter:drop-shadow(0 0 5px #ffd65b) drop-shadow(0 0 10px #ff8a00)}
        .ns-payline-draw{stroke-dasharray:1100;stroke-dashoffset:1100;animation:ns-line-draw .62s cubic-bezier(.22,.8,.25,1) forwards}
        .ns-payline-cap{transform-box:fill-box;transform-origin:center;animation:ns-cap-pulse .72s ease-in-out infinite;filter:drop-shadow(0 0 6px #fff)}
        .ns-win-banner{position:relative;isolation:isolate;overflow:hidden;animation:ns-banner-pop .44s cubic-bezier(.18,.86,.3,1.18) both}
        .ns-win-title{position:relative;z-index:2;text-shadow:0 0 8px rgba(255,203,69,.75)}
        .ns-win-amount{position:relative;z-index:2;background:linear-gradient(180deg,#fffbd2 0%,#ffd968 42%,#f59e0b 72%,#fff0a0 100%);background-clip:text;-webkit-background-clip:text;color:transparent;filter:drop-shadow(0 2px 0 #6e3504) drop-shadow(0 0 8px rgba(255,190,45,.72))}
        .ns-win-rays{position:absolute;z-index:-1;left:50%;top:50%;width:190px;height:190px;margin:-95px;background:repeating-conic-gradient(from 0deg,rgba(255,218,91,.22) 0deg 8deg,transparent 8deg 18deg);animation:ns-rays 8s linear infinite;mask-image:radial-gradient(circle,black 0 32%,transparent 69%);-webkit-mask-image:radial-gradient(circle,black 0 32%,transparent 69%)}
        .ns-tier-big{min-height:58px}.ns-tier-mega{min-height:66px;box-shadow:inset 0 0 22px rgba(255,189,45,.12),0 0 20px rgba(245,158,11,.12)}.ns-tier-epic{min-height:74px;box-shadow:inset 0 0 28px rgba(255,210,72,.18),0 0 28px rgba(245,158,11,.18)}
        .ns-tier-mega .ns-win-amount{font-size:20px}.ns-tier-epic .ns-win-amount{font-size:23px}
        .ns-particles{position:absolute;z-index:1;inset:0;overflow:hidden;pointer-events:none}
        .ns-coin{position:absolute;top:-12px;left:var(--ns-left);width:8px;height:8px;border-radius:50%;border:1px solid #fff0a0;background:linear-gradient(135deg,#fff7b0,#e99b0b 52%,#8b4805);box-shadow:0 0 5px rgba(255,208,65,.8);animation:ns-coin-fall var(--ns-duration) cubic-bezier(.22,.64,.48,1) var(--ns-delay) infinite;will-change:transform,opacity}
        .ns-coin:nth-child(3n){width:5px;height:5px;border-radius:1px;background:#fff5b8}.ns-coin:nth-child(4n){width:9px;height:4px;border-radius:50%}
        .ns-turbo .ns-strip{animation-duration:.18s}.ns-turbo .ns-cell-win .ns-symbol,.ns-turbo.ns-win-banner{animation-duration:.25s}.ns-turbo .ns-cell-win::after{animation-duration:.42s}.ns-turbo .ns-payline-draw{animation-duration:.22s}.ns-turbo .ns-coin{animation-duration:.65s}
        @media(min-height:740px){.ns-reel-window{aspect-ratio:5/3.3}}
        @media(prefers-reduced-motion:reduce){.ns-strip{animation:none;opacity:1}.ns-strip-symbol{filter:none}.ns-stop{animation:ns-fade .12s ease-out both}.ns-cell-win .ns-symbol,.ns-cell-win::after,.ns-cell-wild::before,.ns-cell-scatter::before,.ns-payline-draw,.ns-payline-cap,.ns-win-banner,.ns-win-rays,.ns-coin{animation:none!important}.ns-payline-draw{stroke-dashoffset:0}.ns-coin{display:none}@keyframes ns-fade{from{opacity:.25}to{opacity:1}}}
      `}</style>
      <div ref={reelWindowRef} className="ns-reel-window relative grid grid-cols-5 overflow-hidden rounded-[16px] border border-white/[0.07] bg-[radial-gradient(circle_at_50%_45%,#211438,#0a0910_72%)]">
        {grid.map((reel, reelIndex) => {
          const moving = phase !== "idle" && !stopped[reelIndex] && cellHeight > 0;
          const stripStyle = {
            "--ns-cell": `${cellHeight}px`,
            "--ns-loop": `${SPIN_SEQUENCE_LENGTH * cellHeight}px`,
            "--ns-delay": `${reelIndex * 25}ms`,
          } as CSSProperties;
          return (
            <div key={reelIndex} className="relative min-w-0 overflow-hidden border-r border-white/[0.07] last:border-r-0">
              {moving ? (
                <>
                  <div className="ns-strip absolute inset-x-0 top-0 flex flex-col" style={stripStyle}>
                    {spinningSequences[reelIndex].map((symbol, index) => (
                      <div key={`${index}-${symbol}`} className="ns-strip-cell grid place-items-center border-b border-white/[0.05] p-0.5">
                        <SymbolArt symbol={symbol} className="ns-strip-symbol h-full max-h-[72px] w-full max-w-[72px]" />
                      </div>
                    ))}
                  </div>
                  <div aria-hidden="true" className="ns-reel-shade pointer-events-none absolute inset-0 z-10" />
                </>
              ) : (
                <div className={`grid h-full grid-rows-3 ${phase === "landing" ? "ns-stop" : ""}`}>
                  {reel.map((symbol, row) => {
                    const highlighted = activeCells.has(`${reelIndex}-${row}`);
                    return (
                      <div key={`${row}-${symbol}`} className={`ns-cell relative grid min-h-0 place-items-center overflow-hidden border-b border-white/[0.05] p-0.5 last:border-b-0 ${highlighted ? `ns-cell-win z-10 bg-[#f6d27a]/18 ${symbol === "WILD" ? "ns-cell-wild" : ""} ${symbol === "SCATTER" ? "ns-cell-scatter" : ""}` : hasWin ? "ns-cell-dim" : ""}`}>
                        <div className="ns-symbol"><SymbolArt symbol={symbol} className="h-full max-h-[72px] w-full max-w-[72px]" /></div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
        {polyline && phase === "idle" && (
          <svg key={`${activeWin?.line}-${activeWin?.count}`} className="pointer-events-none absolute inset-0 z-20 h-full w-full" viewBox="0 0 500 300" preserveAspectRatio="none" aria-hidden="true">
            <polyline points={polyline} fill="none" stroke="#100a02" strokeOpacity=".75" strokeWidth="9" strokeLinejoin="round" strokeLinecap="round" />
            <polyline className="ns-payline-draw ns-payline-glow" points={polyline} fill="none" stroke="#f6d27a" strokeWidth="4" strokeLinejoin="round" strokeLinecap="round" />
            {paylineEnd && <><circle cx={paylineEnd.x} cy={paylineEnd.y} r="10" fill="#5b21b6" stroke="#fff0a0" strokeWidth="3"/><circle className="ns-payline-cap" cx={paylineEnd.x} cy={paylineEnd.y} r="4" fill="#fff7c7" /></>}
          </svg>
        )}
      </div>
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-6 top-1.5 h-px bg-gradient-to-r from-transparent via-[#fff4bf]/65 to-transparent" />
    </div>
  );
}
