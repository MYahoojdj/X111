"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronRight, Clock3, Trophy, X } from "lucide-react";
import type { DailySpinSegment } from "@/lib/supabase/schema";
import { BRAND_LOGO } from "@/lib/brand";
import { themedDailySpinSegments } from "@/lib/daily-spin";
import { dailySpinTick, dailySpinWhoosh, dailySpinWin } from "@/lib/daily-spin-audio";
import { fireWinConfetti } from "@/lib/confetti";
import { hapticTap, hapticWin } from "@/lib/haptics";
import { unlockAudio } from "@/lib/audio-manager";
import { useFinanceDrawer } from "@/components/protected/finance-drawer-provider";
import { useAviatorOpen } from "@/lib/hooks/use-aviator-open";
import {
  clearDailySpinStatus,
  DAILY_SPIN_STATUS_CACHE_MS,
  getDailySpinStatus,
  type DailySpinStatus,
  writeDailySpinStatus,
} from "@/lib/daily-spin-status.client";

type Result = { segmentIndex: number; amount: number; newBalance: number; nextResetAt: string; replayed: boolean };

async function fingerprint(): Promise<string> {
  const raw = [navigator.userAgent, navigator.language, screen.width, screen.height, Intl.DateTimeFormat().resolvedOptions().timeZone].join("|");
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(raw));
  return Array.from(new Uint8Array(digest)).slice(0, 16).map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

class SpinRequestError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

async function spin(idempotencyKey: string): Promise<Result> {
  const response = await fetch("/api/daily-spin/spin", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-device-fingerprint": await fingerprint() },
    body: JSON.stringify({ idempotencyKey }),
  });
  const body = await response.json().catch(() => ({})) as Result & { error?: string };
  if (!response.ok) throw new SpinRequestError(body.error ?? "Spin failed. Please try again.", response.status);
  return body;
}

// Wheel geometry, in SVG units (viewBox 0 0 400 400).
const C = 200;
const R_FACE = 166;
const R_BULBS = 183;
const BULBS = 24;

function polar(radius: number, angle: number) {
  const radians = (angle - 90) * Math.PI / 180;
  return { x: C + radius * Math.cos(radians), y: C + radius * Math.sin(radians) };
}

function wedge(index: number, count: number) {
  const start = index * 360 / count;
  const end = (index + 1) * 360 / count;
  const a = polar(R_FACE, start);
  const b = polar(R_FACE, end);
  return `M ${C} ${C} L ${a.x} ${a.y} A ${R_FACE} ${R_FACE} 0 ${end - start > 180 ? 1 : 0} 1 ${b.x} ${b.y} Z`;
}

function splitCountdown(resetAt: string, now: number) {
  const seconds = Math.max(0, Math.floor((new Date(resetAt).getTime() - now) / 1000));
  return [Math.floor(seconds / 3600), Math.floor(seconds % 3600 / 60), seconds % 60].map((value) => value.toString().padStart(2, "0"));
}

const formatPkr = (amount: number) => amount.toLocaleString("en-PK");
const easeOutQuart = (t: number) => 1 - Math.pow(1 - t, 4);
const easeInOutSine = (t: number) => -(Math.cos(Math.PI * t) - 1) / 2;

function Wheel({ segments, faceRef, pointerRef, spinning }: {
  segments: DailySpinSegment[];
  faceRef: React.RefObject<SVGGElement | null>;
  pointerRef: React.RefObject<SVGGElement | null>;
  spinning: boolean;
}) {
  const count = Math.max(segments.length, 1);
  const step = 360 / count;
  const top = Math.max(...segments.map((segment) => segment.amount), 0);
  const amountSize = count <= 8 ? 24 : count <= 12 ? 18 : 13;

  return (
    <svg viewBox="0 0 400 400" className="h-full w-full overflow-visible" role="img" aria-label="Prize wheel">
      <defs>
        <linearGradient id="ds-rim" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#b8deff" />
          <stop offset=".35" stopColor="#1c65b2" />
          <stop offset=".6" stopColor="#73b7ff" />
          <stop offset="1" stopColor="#123f78" />
        </linearGradient>
        <radialGradient id="ds-depth" cx=".5" cy=".5" r=".5">
          <stop offset=".25" stopColor="#000" stopOpacity=".45" />
          <stop offset=".7" stopColor="#000" stopOpacity=".05" />
          <stop offset="1" stopColor="#000" stopOpacity=".3" />
        </radialGradient>
        <linearGradient id="ds-gloss" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity=".16" />
          <stop offset=".5" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <radialGradient id="ds-hub" cx=".35" cy=".3" r=".8">
          <stop offset="0" stopColor="#22497a" />
          <stop offset="1" stopColor="#101b2a" />
        </radialGradient>
        <filter id="ds-shadow" x="-20%" y="-20%" width="140%" height="140%">
          <feDropShadow dx="0" dy="4" stdDeviation="4" floodColor="#000" floodOpacity=".6" />
        </filter>
      </defs>

      {/* Rim */}
      <circle cx={C} cy={C} r={196} fill="url(#ds-rim)" />
      <circle cx={C} cy={C} r={190} fill="#101a2b" />
      <circle cx={C} cy={C} r={176} fill="url(#ds-rim)" />
      {Array.from({ length: BULBS }, (_, index) => {
        const p = polar(R_BULBS, index * 360 / BULBS);
        return (
          <circle key={index} cx={p.x} cy={p.y} r={3.6} fill="#d2ebff">
            <animate attributeName="opacity" values={spinning ? "1;.25;1" : "1;.35;.35;1"} dur={spinning ? "0.45s" : "2.4s"} begin={`${(index % 4) * (spinning ? 0.11 : 0.6)}s`} repeatCount="indefinite" />
          </circle>
        );
      })}

      {/* Rotating face */}
      <g ref={faceRef} style={{ transformOrigin: "200px 200px", willChange: spinning ? "transform" : "auto" }}>
        <circle cx={C} cy={C} r={R_FACE + 4} fill="#0c1828" />
        {segments.map((segment, index) => (
          <path key={`w-${index}`} d={wedge(index, count)} fill={segment.color} />
        ))}
        <circle cx={C} cy={C} r={R_FACE} fill="url(#ds-depth)" />
        {segments.map((_, index) => {
          const end = polar(R_FACE, index * step);
          const peg = polar(R_FACE - 7, index * step);
          return (
            <g key={`d-${index}`}>
              <line x1={C} y1={C} x2={end.x} y2={end.y} stroke="#84b9eb" strokeOpacity=".55" strokeWidth="1.4" />
              <circle cx={peg.x} cy={peg.y} r={3.4} fill="#b8deff" stroke="#264d79" strokeWidth="1" />
            </g>
          );
        })}
        {segments.map((segment, index) => {
          const isTop = segment.amount === top;
          return (
            <g key={`t-${index}`} transform={`rotate(${(index + 0.5) * step} ${C} ${C})`}>
              <text x={C} y={C - 128} textAnchor="middle" fontSize={amountSize} fontWeight={800} fill={isTop ? "#d6edff" : "#fff"} style={{ fontVariantNumeric: "tabular-nums", letterSpacing: "-0.02em" }} filter="url(#ds-shadow)">
                {formatPkr(segment.amount)}
              </text>
              <text x={C} y={C - 128 + amountSize * 0.72} textAnchor="middle" fontSize={9} fontWeight={700} fill="#fff" fillOpacity=".6" letterSpacing="2">
                {isTop && "TOP PRIZE"}
              </text>
            </g>
          );
        })}
        <circle cx={C} cy={C} r={R_FACE} fill="url(#ds-gloss)" />
      </g>

      {/* Hub */}
      <g filter="url(#ds-shadow)">
        <circle cx={C} cy={C} r={44} fill="url(#ds-rim)" />
        <circle cx={C} cy={C} r={37} fill="url(#ds-hub)" />
        <image href={BRAND_LOGO} x={C - 29} y={C - 10} width={58} height={20} />
      </g>

      {/* Pointer */}
      <g ref={pointerRef} style={{ transformOrigin: "200px 14px", transition: "transform 90ms ease-out" }} filter="url(#ds-shadow)">
        <path d="M 200 52 L 184 14 A 16 16 0 0 1 216 14 Z" fill="url(#ds-rim)" stroke="#2c619f" strokeWidth="1.5" />
        <circle cx={200} cy={16} r={5} fill="#111d2e" />
      </g>
    </svg>
  );
}

export function DailySpinWheel({ isLoggedIn, playerId, gameOpen }: { isLoggedIn: boolean; playerId?: string; gameOpen: boolean }) {
  const aviatorOpen = useAviatorOpen();
  const gameIsOpen = gameOpen || aviatorOpen;
  const gameOpenRef = useRef(gameIsOpen);
  gameOpenRef.current = gameIsOpen;
  const queryClient = useQueryClient();
  const finance = useFinanceDrawer();
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["daily-spin-status", playerId],
    queryFn: () => getDailySpinStatus(playerId!),
    enabled: isLoggedIn && Boolean(playerId) && !gameIsOpen,
    staleTime: DAILY_SPIN_STATUS_CACHE_MS,
    gcTime: DAILY_SPIN_STATUS_CACHE_MS,
    refetchOnMount: false,
    refetchOnReconnect: false,
    refetchOnWindowFocus: false,
  });
  const [mounted, setMounted] = useState(false);
  const [open, setOpen] = useState(false);
  const faceRef = useRef<SVGGElement | null>(null);
  const pointerRef = useRef<SVGGElement | null>(null);
  const rotationRef = useRef(0);
  const frameRef = useRef<number | null>(null);
  const lastHapticRef = useRef(0);
  const requestKey = useRef<string | null>(null);
  const [spinning, setSpinning] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [displayAmount, setDisplayAmount] = useState(0);
  const [collecting, setCollecting] = useState(false);
  const [now, setNow] = useState(Date.now());

  useEffect(() => setMounted(true), []);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => {
    if (gameIsOpen) {
      setOpen(false);
      return;
    }
    const show = () => { if (!gameOpenRef.current) setOpen(true); };
    window.addEventListener("nex11:open-daily-spin", show);
    return () => window.removeEventListener("nex11:open-daily-spin", show);
  }, [gameIsOpen]);
  // Re-check availability once the midnight PKT reset passes.
  useEffect(() => {
    if (!gameIsOpen && playerId && data && !data.available && !spinning && now >= new Date(data.nextResetAt).getTime()) {
      clearDailySpinStatus(playerId);
      void refetch();
    }
  }, [data, now, spinning, refetch, gameIsOpen, playerId]);
  useEffect(() => {
    if (!data?.available || gameIsOpen) return;
    const key = `daily-spin-auto:${data.nextResetAt.slice(0, 10)}`;
    try { if (localStorage.getItem(key)) return; } catch { return; }
    let tries = 0;
    const timer = window.setInterval(() => {
      if (gameOpenRef.current) {
        window.clearInterval(timer);
        return;
      }
      tries += 1;
      const pwaOpen = Boolean(document.querySelector('[aria-labelledby="install-nex11-title"]'));
      if (!pwaOpen || tries > 30) {
        window.clearInterval(timer);
        try { localStorage.setItem(key, "1"); } catch { /* storage unavailable */ }
        if (!pwaOpen) setOpen(true);
      }
    }, 500);
    return () => window.clearInterval(timer);
  }, [data?.available, data?.nextResetAt, gameIsOpen]);
  useEffect(() => () => { if (frameRef.current) cancelAnimationFrame(frameRef.current); }, []);
  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape" && !spinning) setOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => { document.body.style.overflow = previous; window.removeEventListener("keydown", onKey); };
  }, [open, spinning]);
  useEffect(() => {
    if (!open || !faceRef.current) return;
    faceRef.current.style.transform = `rotate(${rotationRef.current}deg)`;
  }, [open, data?.segments]);
  useEffect(() => {
    if (!result) { setDisplayAmount(0); return; }
    const started = performance.now();
    let frame = 0;
    const count = (time: number) => {
      const progress = Math.min(1, (time - started) / 1100);
      setDisplayAmount(Math.round(result.amount * easeOutQuart(progress)));
      if (progress < 1) frame = requestAnimationFrame(count);
    };
    frame = requestAnimationFrame(count);
    return () => cancelAnimationFrame(frame);
  }, [result]);

  const segments = useMemo(() => themedDailySpinSegments(data?.segments ?? []), [data?.segments]);
  const prizes = useMemo(() => [...segments].sort((a, b) => a.amount - b.amount), [segments]);
  const topPrize = prizes.at(-1)?.amount ?? 5000;
  const lowPrize = prizes[0]?.amount ?? 25;
  const mutation = useMutation({ mutationFn: spin });

  function tickPointer() {
    const pointer = pointerRef.current;
    if (!pointer) return;
    pointer.style.transform = "rotate(-14deg)";
    window.setTimeout(() => { pointer.style.transform = "rotate(0deg)"; }, 60);
  }

  async function startSpin() {
    if (spinning || !data?.available || segments.length === 0) return;
    if (finance.totalDeposited === null) return;
    if (finance.totalDeposited <= 0) {
      setOpen(false);
      finance.openFinance("deposit");
      return;
    }
    await unlockAudio();
    requestKey.current ??= crypto.randomUUID();
    setResult(null);
    setSpinning(true);
    void dailySpinWhoosh();
    try {
      const won = await mutation.mutateAsync(requestKey.current);
      const step = 360 / segments.length;
      const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
      const duration = reduced ? 700 : 6200;
      const fullTurns = reduced ? 1 : 6 + Math.floor(Math.random() * 3);
      const offset = (Math.random() - 0.5) * step * 0.5;
      const from = rotationRef.current;
      const normalized = ((from % 360) + 360) % 360;
      const landing = 360 - (won.segmentIndex + 0.5) * step + offset;
      const travel = fullTurns * 360 + ((landing - normalized + 360) % 360);
      // Run slightly past the target, then settle back like a pointer catching a peg.
      const overshoot = reduced ? 0 : step * 0.14;
      const settleAt = 0.9;
      const start = performance.now();
      let lastAngle = from;
      let lastTime = start;
      let lastPeg = Math.floor(from / step);
      const animate = (time: number) => {
        const p = Math.min(1, (time - start) / duration);
        const angle = p < settleAt
          ? from + (travel + overshoot) * easeOutQuart(p / settleAt)
          : from + travel + overshoot * (1 - easeInOutSine((p - settleAt) / (1 - settleAt)));
        const velocity = Math.abs(angle - lastAngle) / Math.max(0.001, (time - lastTime) / 1000);
        const peg = Math.floor(angle / step);
        if (peg !== lastPeg) {
          lastPeg = peg;
          tickPointer();
          void dailySpinTick(velocity / 100);
          if (p < settleAt && time - lastHapticRef.current >= 45) { lastHapticRef.current = time; hapticTap(); }
        }
        lastAngle = angle; lastTime = time; rotationRef.current = angle;
        if (faceRef.current) faceRef.current.style.transform = `rotate(${angle}deg)`;
        if (p < 1) { frameRef.current = requestAnimationFrame(animate); return; }
        rotationRef.current = from + travel;
        setSpinning(false); setResult(won); requestKey.current = null;
        void dailySpinWin(won.amount >= 1000); hapticWin(); fireWinConfetti();
        if (won.amount >= 1000) window.setTimeout(fireWinConfetti, 300);
        queryClient.setQueryData<DailySpinStatus>(["daily-spin-status", playerId], (old) => {
          if (!old) return old;
          const updated = { ...old, available: false, lastPrize: won.amount, nextResetAt: won.nextResetAt };
          if (playerId) writeDailySpinStatus(playerId, updated);
          return updated;
        });
        finance.refresh();
      };
      frameRef.current = requestAnimationFrame(animate);
    } catch (spinError) {
      setSpinning(false);
      // Already claimed or blocked: this key can never succeed, so drop it and resync.
      if (spinError instanceof SpinRequestError && spinError.status < 500) requestKey.current = null;
      if (playerId) clearDailySpinStatus(playerId);
      void refetch();
    }
  }

  function collect() {
    setCollecting(true);
    window.setTimeout(() => {
      setCollecting(false); setResult(null); setOpen(false); finance.refresh();
      void queryClient.invalidateQueries({ queryKey: ["daily-spin-status", playerId] });
      void queryClient.invalidateQueries({ queryKey: ["wallet-summary"] });
    }, 650);
  }

  if (!isLoggedIn || (data && !data.enabled)) return null;

  const [hh, mm, ss] = splitCountdown(data?.nextResetAt ?? new Date(now).toISOString(), now);
  const isTopWin = result ? result.amount === topPrize : false;

  const modal = (
    <AnimatePresence>
      {open && !gameIsOpen && (
        <motion.div
          className="x111-dialog-backdrop fixed inset-0 z-[200] flex items-center justify-center p-3"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          onClick={(event) => { if (event.target === event.currentTarget && !spinning) setOpen(false); }}
        >
          <motion.div
            role="dialog" aria-modal="true" aria-labelledby="daily-spin-title"
            className="x111-dialog-panel relative max-h-[calc(100dvh-1.5rem)] w-full max-w-[420px] overflow-y-auto overscroll-contain"
            initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 30, opacity: 0 }}
            transition={{ type: "spring", damping: 28, stiffness: 320 }}
          >
            <header className="x111-dialog-header">
              <div>
                <h2 id="daily-spin-title" className="text-base font-semibold text-white">Free Spin</h2>
                <p className="mt-0.5 text-xs text-slate-300">Every spin wins. Up to <span className="font-semibold text-blue-200">{formatPkr(topPrize)}</span></p>
              </div>
              <button type="button" onClick={() => !spinning && setOpen(false)} disabled={spinning} aria-label="Close" className="x111-dialog-close">
                <X className="h-4 w-4" />
              </button>
            </header>

            <div className="relative mx-auto mt-3 aspect-square w-[86%] max-w-[330px]">
              <div className="relative h-full w-full">
                {segments.length > 0
                  ? <Wheel segments={segments} faceRef={faceRef} pointerRef={pointerRef} spinning={spinning} />
                  : <div className="h-full w-full animate-pulse rounded-full bg-white/[0.04]" />}
              </div>
            </div>

            <section className="relative px-5 pt-5">
              <div className="mb-2 flex items-center justify-between">
                <p className="text-[11px] font-semibold uppercase tracking-[.16em] text-white/40">Prizes</p>
                <p className="text-[11px] text-white/35">{formatPkr(lowPrize)} – {formatPkr(topPrize)}</p>
              </div>
              <ul className="grid grid-cols-4 gap-1.5">
                {prizes.map((prize, index) => {
                  const isTop = prize.amount === topPrize;
                  const won = result && !spinning && result.amount === prize.amount;
                  return (
                    <li key={`${prize.amount}-${index}`} className={`relative overflow-hidden rounded-xl border px-2 py-2 text-center transition ${won ? "border-blue-400 bg-blue-500/15" : isTop ? "border-[#36659c] bg-[#162a46]" : "border-[#2b3a50] bg-[#172233]"}`}>
                      <span className="absolute inset-x-0 top-0 h-[2px]" style={{ background: prize.color }} />
                      <span className="block text-[9px] font-semibold tracking-wider text-white/40">{isTop && "TOP"}</span>
                      <span className={`block text-[13px] font-bold tabular-nums ${isTop ? "text-blue-200" : "text-white"}`}>{formatPkr(prize.amount)}</span>
                    </li>
                  );
                })}
              </ul>
            </section>

            <footer className="relative px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-4">
              {error && <p className="mb-3 text-center text-sm text-rose-300">{error.message}</p>}
              {mutation.error && !spinning && <p className="mb-3 text-center text-sm text-rose-300">{mutation.error.message}</p>}
              {data?.available || spinning ? (
                <button type="button" onClick={startSpin} disabled={spinning || isLoading || finance.totalDeposited === null} className="x111-primary x111-dialog-action min-h-11 w-full">
                  {spinning ? "Good luck…" : "Spin for free"}
                </button>
              ) : data ? (
                <div className="rounded-2xl border border-white/[0.07] bg-white/[0.03] p-3.5">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <span className="grid h-9 w-9 place-items-center rounded-full bg-white/[0.05]"><Clock3 className="h-4 w-4 text-white/60" /></span>
                      <div>
                        <p className="text-[13px] font-semibold text-white">Next spin unlocks in</p>
                        <p className="text-[11px] text-white/40">{data.lastPrize != null ? `Last win: ${formatPkr(data.lastPrize)}` : "Resets daily"}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 font-mono text-[15px] font-bold tabular-nums text-white" aria-label={`${hh} hours ${mm} minutes ${ss} seconds`}>
                      {[hh, mm, ss].map((part, index) => (
                        <span key={index} className="flex items-center gap-1">
                          <span className="rounded-md bg-black/40 px-1.5 py-1">{part}</span>
                          {index < 2 && <span className="text-white/30">:</span>}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="h-14 w-full animate-pulse rounded-2xl bg-white/[0.04]" />
              )}
              <p className="mt-3 text-center text-[10px] text-white/30">One free spin per player per day · Prizes credited instantly</p>
            </footer>

            <AnimatePresence>
              {result && (
                <motion.div className="absolute inset-0 z-30 grid place-items-center bg-[#101925]/95 p-6 text-center backdrop-blur-md" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                  <motion.div initial={{ scale: .9, y: 10 }} animate={{ scale: 1, y: 0 }} transition={{ type: "spring", damping: 18, stiffness: 260 }} className="w-full">
                    <div className="relative mx-auto grid h-24 w-24 place-items-center">
                      <div className="relative grid h-20 w-20 place-items-center rounded-full border border-blue-400/40 bg-[#17345b]">
                        <Trophy className="h-9 w-9 text-blue-200" strokeWidth={2.2} />
                      </div>
                    </div>
                    <p className="mt-5 text-[11px] font-bold uppercase tracking-[.24em] text-blue-200">{isTopWin ? "Top prize" : "You won"}</p>
                    <p className="mt-2 text-[44px] font-extrabold leading-none tracking-tight text-blue-100 tabular-nums">
                      {formatPkr(displayAmount)}
                    </p>
                    <p className="mt-3 text-sm text-white/50">Added to your balance. Come back tomorrow for another spin.</p>
                    <button type="button" onClick={collect} disabled={collecting} className="x111-primary x111-dialog-action mt-6 min-h-11 w-full">
                      {collecting ? "Collecting…" : "Collect"}
                    </button>
                    {collecting && Array.from({ length: 12 }, (_, index) => <motion.i key={index} className="absolute left-1/2 top-1/2 h-4 w-4 rounded-full border border-blue-100 bg-blue-400 shadow-[0_0_10px_#60a5fa]" initial={{ x: (index - 6) * 9, y: 70, scale: 1, opacity: 1 }} animate={{ x: 125 + (index % 3) * 8, y: -250 - (index % 4) * 9, scale: .35, opacity: 0 }} transition={{ duration: .58, delay: index * .018, ease: [0.22, 1, 0.36, 1] }} />)}
                  </motion.div>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="x111-dialog-panel group w-full p-4 text-left transition-colors hover:border-blue-400/60 hover:bg-[#172439]">
        <div className="relative flex items-center gap-3.5">
          <span className="relative grid h-12 w-12 shrink-0 place-items-center rounded-full bg-[conic-gradient(#155ba9_0_25%,#153763_0_50%,#176cc9_0_75%,#174279_0)] ring-2 ring-blue-400/75">
            <span className="grid h-4 w-4 place-items-center rounded-full bg-blue-200" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-2 text-[15px] font-bold text-white">
              Daily Free Spin
              {data?.available && <span className="rounded-full bg-blue-500/20 px-1.5 py-0.5 text-[9px] font-bold tracking-wider text-blue-200">READY</span>}
            </span>
            <span className="mt-0.5 block text-xs text-white/50">
              {isLoading ? "Checking your reward…" : data?.available ? `Win ${formatPkr(lowPrize)} – ${formatPkr(topPrize)} every day` : `Next spin in ${hh}:${mm}:${ss}`}
            </span>
          </span>
          <ChevronRight className="h-5 w-5 text-white/40 transition group-hover:translate-x-0.5 group-hover:text-white/70" />
        </div>
      </button>
      {mounted && createPortal(modal, document.body)}
    </>
  );
}
