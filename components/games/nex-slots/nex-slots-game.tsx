"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import Image from "next/image";
import { BookOpen, Repeat2, RotateCw, Square, X, Zap } from "lucide-react";
import GamesWrapper from "../games-wrapper";
import { DepositSheet } from "@/components/deposit-sheet";
import { fireGameResultFx } from "@/components/games/game-result-fx";
import { fireGoldConfetti, fireJackpotConfetti } from "@/lib/confetti";
import { MIN_BET, MAX_BET } from "@/lib/finance-limits";
import { hapticLoss, hapticTap, hapticWin } from "@/lib/haptics";
import { playClick } from "@/lib/sound";
import { getSoundSettings, onSoundSettingsChange } from "@/lib/sound-settings";
import {
  NEX_SLOTS_MAX_WIN_MULTIPLIER,
  NEX_SLOTS_PAYLINES,
  NEX_SLOTS_PAYTABLE,
  SLOT_SYMBOLS,
  freeSpinsForScatters,
  type PayingSlotSymbol,
  type SlotSymbol,
  type SlotsFreeSpin,
  type SlotsGrid,
  type SlotsLineWin,
  type SlotsRound,
} from "@/lib/games/nex-slots";
import { NexSlotsReels, type ReelsPhase } from "./reels";
import { SymbolArt } from "./symbol-art";
import * as slotsAudio from "./slots-audio";
import styles from "./cabinet.module.css";

const PRESETS = [10, 50, 100, 500, 1_000] as const;
const AUTO_COUNTS = [10, 25, 50] as const;
const HISTORY_LIMIT = 10;
const BET_TIMEOUT_MS = 30_000;
const PAYING_SYMBOLS: PayingSlotSymbol[] = ["J", "Q", "K", "A", "GEM", "BELL", "SEVEN"];
const FOCUS = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300 focus-visible:ring-offset-2 focus-visible:ring-offset-[#101b33]";
const INITIAL_GRID: SlotsGrid = [
  ["J", "Q", "K"], ["A", "GEM", "BELL"], ["Q", "SEVEN", "J"], ["K", "WILD", "A"], ["GEM", "BELL", "SEVEN"],
];

type BetResponse = {
  outcome: SlotsRound;
  multiplier: number;
  payout: number;
  profit: number;
  won: boolean;
  newBalance: number;
};

type RoundResult = BetResponse & { stake: number };
type HistoryItem = { id: number; multiplier: number; round: RoundResult };
type FreeSpinSummary = { spins: number; won: number };
type WinTier = "big" | "mega" | "epic";

function SlotsDialog({ title, subtitle, onClose, children }: { title: string; subtitle: string; onClose: () => void; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const panel = dialog.current;
    const trigger = document.activeElement;
    panel?.showModal();
    return () => {
      panel?.close();
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus({ preventScroll: true });
    };
  }, []);

  return (
    <dialog
      ref={dialog}
      aria-label={title}
      aria-modal="true"
      className={`x111-dialog-panel ${styles.dialog} p-3 sm:p-4`}
      onCancel={(event) => { event.preventDefault(); onClose(); }}
      onKeyDown={(event) => { if (event.key === "Escape") event.stopPropagation(); }}
    >
      <div className="mb-3 flex items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-white">{title}</h2>
          <p className="mt-0.5 text-xs text-slate-300">{subtitle}</p>
        </div>
        <button type="button" aria-label={`Close ${title.toLowerCase()}`} onClick={onClose} className={`x111-dialog-close min-h-11 min-w-11 ${FOCUS}`}><X size={17} aria-hidden /></button>
      </div>
      {children}
    </dialog>
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isSlotSymbol(value: unknown): value is SlotSymbol {
  return typeof value === "string" && (SLOT_SYMBOLS as readonly string[]).includes(value);
}

function parseGrid(value: unknown): SlotsGrid | null {
  if (!Array.isArray(value) || value.length !== 5) return null;
  if (!value.every((reel) => Array.isArray(reel) && reel.length === 3 && reel.every(isSlotSymbol))) return null;
  return value.map((reel) => [...reel]) as SlotsGrid;
}

function parseLineWins(value: unknown): SlotsLineWin[] | null {
  if (!Array.isArray(value)) return null;
  const wins: SlotsLineWin[] = [];
  for (const item of value) {
    if (!isRecord(item)) return null;
    if (typeof item.line !== "number" || !Number.isInteger(item.line) || item.line < 0 || item.line >= 10) return null;
    if (typeof item.symbol !== "string" || !PAYING_SYMBOLS.includes(item.symbol as PayingSlotSymbol)) return null;
    if (item.count !== 3 && item.count !== 4 && item.count !== 5) return null;
    if (typeof item.payout !== "number" || item.payout < 0) return null;
    wins.push({ line: item.line, symbol: item.symbol as PayingSlotSymbol, count: item.count, payout: item.payout });
  }
  return wins;
}

function parseFreeSpins(value: unknown): SlotsFreeSpin[] | null {
  if (!Array.isArray(value) || value.length > 50) return null;
  const spins: SlotsFreeSpin[] = [];
  for (const item of value) {
    if (!isRecord(item)) return null;
    const grid = parseGrid(item.grid);
    const lineWins = parseLineWins(item.lineWins);
    if (!grid || !lineWins || typeof item.payout !== "number" || item.payout < 0) return null;
    spins.push({ grid, lineWins, payout: item.payout });
  }
  return spins;
}

function parseBetResponse(value: unknown): BetResponse | null {
  if (!isRecord(value) || !isRecord(value.outcome)) return null;
  const outcome = value.outcome;
  const grid = parseGrid(outcome.grid);
  const lineWins = parseLineWins(outcome.lineWins);
  const freeSpins = parseFreeSpins(outcome.freeSpins);
  if (!grid || !lineWins || !freeSpins) return null;
  if (typeof outcome.scatters !== "number" || !Number.isInteger(outcome.scatters) || outcome.scatters < 0 || outcome.scatters > 15) return null;
  if (typeof outcome.totalPayout !== "number" || outcome.totalPayout < 0 || typeof outcome.capped !== "boolean") return null;
  if (typeof value.multiplier !== "number" || typeof value.payout !== "number" || typeof value.profit !== "number") return null;
  if (typeof value.won !== "boolean" || typeof value.newBalance !== "number") return null;
  return {
    outcome: { grid, lineWins, scatters: outcome.scatters, freeSpins, totalPayout: outcome.totalPayout, capped: outcome.capped },
    multiplier: value.multiplier,
    payout: value.payout,
    profit: value.profit,
    won: value.won,
    newBalance: value.newBalance,
  };
}

function fmtPkr(value: number): string {
  return value.toLocaleString("en-PK", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function clampStake(value: number, balance: number): number {
  const maximum = balance >= MIN_BET ? Math.min(MAX_BET, Math.floor(balance * 100) / 100) : MAX_BET;
  return Math.max(MIN_BET, Math.min(maximum, Number.isFinite(value) ? Math.round(value * 100) / 100 : MIN_BET));
}

function scatterCount(grid: SlotsGrid): number {
  return grid.reduce((total, reel) => total + reel.filter((symbol) => symbol === "SCATTER").length, 0);
}

function hasWildLineWin(grid: SlotsGrid, wins: readonly SlotsLineWin[]): boolean {
  return wins.some((win) => {
    const payline = NEX_SLOTS_PAYLINES[win.line];
    return Array.from({ length: win.count }, (_, reel) => grid[reel][payline[reel]]).includes("WILD");
  });
}

function hasScatterOrWildWin(response: BetResponse): boolean {
  if (response.outcome.scatters >= 3 || hasWildLineWin(response.outcome.grid, response.outcome.lineWins)) return true;
  return response.outcome.freeSpins.some((spin) => scatterCount(spin.grid) >= 3 || hasWildLineWin(spin.grid, spin.lineWins));
}

function useCountUp(value: number, token: number, turbo: boolean) {
  const [display, setDisplay] = useState(value);
  const [counting, setCounting] = useState(false);
  const frameRef = useRef(0);
  const valueRef = useRef(value);
  const countingRef = useRef(false);
  const turboRef = useRef(turbo);
  turboRef.current = turbo;

  const finish = useCallback(() => {
    if (!countingRef.current) return false;
    cancelAnimationFrame(frameRef.current);
    countingRef.current = false;
    setCounting(false);
    setDisplay(valueRef.current);
    return true;
  }, []);

  useEffect(() => {
    valueRef.current = value;
    cancelAnimationFrame(frameRef.current);
    if (value <= 0 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      countingRef.current = false;
      setCounting(false);
      setDisplay(value);
      return;
    }
    setDisplay(0);
    countingRef.current = true;
    setCounting(true);
    const started = performance.now();
    const duration = turboRef.current ? 260 : 800;
    const tick = (now: number) => {
      const progress = Math.min(1, (now - started) / duration);
      setDisplay(value * (1 - (1 - progress) ** 3));
      if (progress < 1) frameRef.current = requestAnimationFrame(tick);
      else {
        countingRef.current = false;
        setCounting(false);
      }
    };
    frameRef.current = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frameRef.current);
      countingRef.current = false;
    };
  }, [token, value]);
  return { display, counting, finish };
}

function particleStyle(index: number): CSSProperties {
  return {
    "--ns-left": `${2 + (index * 37) % 96}%`,
    "--ns-drift": `${((index % 7) - 3) * 9}px`,
    "--ns-spin": `${(index % 2 ? 1 : -1) * (240 + index * 29)}deg`,
    "--ns-duration": `${0.9 + (index % 5) * 0.14}s`,
    "--ns-delay": `${(index % 8) * -0.17}s`,
  } as CSSProperties;
}

function PaylineDiagram({ line }: { line: number }) {
  const points = NEX_SLOTS_PAYLINES[line].map((row, reel) => `${reel * 20 + 10},${row * 16 + 8}`).join(" ");
  return (
    <svg viewBox="0 0 100 48" className="h-10 w-full" aria-label={`Payline ${line + 1}`}>
      {[0, 1, 2].flatMap((row) => [0, 1, 2, 3, 4].map((reel) => <circle key={`${row}-${reel}`} cx={reel * 20 + 10} cy={row * 16 + 8} r="2" fill="rgba(255,255,255,.18)" />))}
      <polyline points={points} fill="none" stroke="#f6d27a" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function NexSlotsGame({ initialBalance }: { initialBalance: number }) {
  const [balance, setBalance] = useState(initialBalance);
  const [amountText, setAmountText] = useState("100");
  const [grid, setGrid] = useState<SlotsGrid>(INITIAL_GRID);
  const [phase, setPhase] = useState<ReelsPhase>("idle");
  const [landingToken, setLandingToken] = useState(0);
  const [result, setResult] = useState<RoundResult | null>(null);
  const [lineWins, setLineWins] = useState<SlotsLineWin[]>([]);
  const [activeLineIndex, setActiveLineIndex] = useState(0);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [depositOpen, setDepositOpen] = useState(false);
  const [paytableOpen, setPaytableOpen] = useState(false);
  const [autoOpen, setAutoOpen] = useState(false);
  const [autoRemaining, setAutoRemaining] = useState(0);
  const [autoWinText, setAutoWinText] = useState("5000");
  const [autoDropText, setAutoDropText] = useState("2000");
  const [turbo, setTurbo] = useState(false);
  const [freeIndex, setFreeIndex] = useState<number | null>(null);
  const [freeRunning, setFreeRunning] = useState(0);
  const [freeNotice, setFreeNotice] = useState<string | null>(null);
  const [freeSummary, setFreeSummary] = useState<FreeSpinSummary | null>(null);
  const [selectedHistory, setSelectedHistory] = useState<HistoryItem | null>(null);
  const [resultToken, setResultToken] = useState(0);

  const unmounted = useRef(false);
  const inFlight = useRef(false);
  const abortRef = useRef<AbortController | null>(null);
  const pending = useRef<{ response: BetResponse; stake: number } | null>(null);
  const landingMode = useRef<"base" | "free">("base");
  const freeIndexRef = useRef<number | null>(null);
  const historyId = useRef(0);
  const timers = useRef<number[]>([]);
  const spinRef = useRef<() => Promise<void>>(async () => undefined);
  const autoRef = useRef({ active: false, remaining: 0, startBalance: initialBalance, winStop: 0, dropStop: 0 });
  const live = useRef({ balance, amount: Number(amountText), depositOpen });
  const busy = phase !== "idle" || inFlight.current || freeIndex !== null;
  const amount = Number(amountText);
  const amountValid = Number.isFinite(amount) && amount >= MIN_BET && amount <= MAX_BET;
  const activeWin = phase === "idle" && lineWins.length > 0 ? lineWins[activeLineIndex % lineWins.length] : null;
  const { display: displayedPayout, counting: payoutCounting, finish: finishCountUp } = useCountUp(result?.payout ?? 0, resultToken, turbo);
  const finishCountUpSound = useCallback(() => {
    const finished = finishCountUp();
    if (finished) slotsAudio.stopCountUp();
    return finished;
  }, [finishCountUp]);
  const finishCountUpRef = useRef(finishCountUpSound);
  finishCountUpRef.current = finishCountUpSound;

  const schedule = useCallback((callback: () => void, delay: number) => {
    const timer = window.setTimeout(callback, delay);
    timers.current.push(timer);
  }, []);

  const clearTimers = useCallback(() => {
    timers.current.forEach(window.clearTimeout);
    timers.current = [];
  }, []);

  useEffect(() => { live.current = { balance, amount, depositOpen }; });
  useEffect(() => { freeIndexRef.current = freeIndex; }, [freeIndex]);

  useEffect(() => {
    if (process.env.NODE_ENV === "production") return;
    const tier = new URLSearchParams(window.location.search).get("debugWin") as WinTier | null;
    const multiplier = tier === "big" ? 5 : tier === "mega" ? 15 : tier === "epic" ? 50 : null;
    if (!multiplier) return;
    const stake = 100;
    const debugGrid: SlotsGrid = [
      ["SEVEN", "Q", "SCATTER"], ["WILD", "GEM", "A"], ["SEVEN", "BELL", "SCATTER"], ["WILD", "K", "Q"], ["SEVEN", "A", "SCATTER"],
    ];
    const debugWin: SlotsLineWin = { line: 0, symbol: "SEVEN", count: 5, payout: multiplier };
    const debugResult: RoundResult = {
      stake,
      multiplier,
      payout: stake * multiplier,
      profit: stake * (multiplier - 1),
      won: true,
      newBalance: initialBalance,
      outcome: { grid: debugGrid, lineWins: [debugWin], scatters: 3, freeSpins: [], totalPayout: multiplier, capped: false },
    };
    setGrid(debugGrid);
    setLineWins([debugWin]);
    setActiveLineIndex(0);
    setResult(debugResult);
    setResultToken((value) => value + 1);
  }, [initialBalance]);

  useEffect(() => {
    slotsAudio.setVolume(getSoundSettings().sfx);
    const unsubscribe = onSoundSettingsChange((next) => slotsAudio.setVolume(next.sfx));
    return () => {
      unsubscribe();
      slotsAudio.dispose();
    };
  }, []);

  const startSpinSound = useCallback(() => {
    slotsAudio.stopSpin();
    slotsAudio.startSpin(turbo);
  }, [turbo]);

  const stopSpinSound = useCallback(() => slotsAudio.stopSpin(), []);

  const refreshBalance = useCallback(async () => {
    try {
      const response = await fetch("/api/wallet/summary", { cache: "no-store" });
      if (!response.ok || unmounted.current) return;
      const data: unknown = await response.json();
      if (isRecord(data) && typeof data.balance === "number") setBalance(data.balance);
    } catch { /* A stale balance is safer than interrupting the game. */ }
  }, []);

  const stopAuto = useCallback(() => {
    autoRef.current.active = false;
    autoRef.current.remaining = 0;
    setAutoRemaining(0);
  }, []);

  const finishRound = useCallback((response: BetResponse, stake: number) => {
    clearTimers();
    stopSpinSound();
    pending.current = null;
    inFlight.current = false;
    freeIndexRef.current = null;
    setFreeIndex(null);
    setFreeNotice(null);
    setFreeSummary(null);
    setPhase("idle");
    setBalance(response.newBalance);
    setResult({ ...response, stake });
    setResultToken((token) => token + 1);
    setGrid(response.outcome.grid);
    setLineWins(response.outcome.lineWins);
    setActiveLineIndex(0);
    const round = { ...response, stake };
    setHistory((items) => [{ id: ++historyId.current, multiplier: response.multiplier, round }, ...items].slice(0, HISTORY_LIMIT));

    if (response.payout > 0) {
      hapticWin();
      fireGameResultFx("nex-slots", true);
      const tier: slotsAudio.SlotsWinTier = response.multiplier >= 50 ? "epic" : response.multiplier >= 15 ? "mega" : response.multiplier >= 5 ? "big" : "small";
      slotsAudio.stopCountUp();
      slotsAudio.countUp(turbo ? 260 : 800);
      slotsAudio.win(tier);
      if (hasScatterOrWildWin(response)) slotsAudio.scatterOrWild();
      if (response.multiplier >= 50) fireJackpotConfetti();
      else if (response.multiplier >= 15) fireGoldConfetti();
    } else {
      hapticLoss();
      fireGameResultFx("nex-slots", false);
      slotsAudio.stopCountUp();
    }

    const auto = autoRef.current;
    const stopForWin = auto.winStop > 0 && response.payout >= auto.winStop;
    const stopForDrop = auto.dropStop > 0 && auto.startBalance - response.newBalance >= auto.dropStop;
    if (!auto.active || auto.remaining <= 0 || response.outcome.freeSpins.length > 0 || stopForWin || stopForDrop) {
      stopAuto();
      return;
    }
    schedule(() => {
      if (!autoRef.current.active || document.hidden) return stopAuto();
      autoRef.current.remaining -= 1;
      setAutoRemaining(autoRef.current.remaining);
      void spinRef.current();
    }, turbo ? 320 : 900);
  }, [clearTimers, schedule, stopAuto, stopSpinSound, turbo]);

  const showFreeSpinSummary = useCallback((current: { response: BetResponse; stake: number }) => {
    clearTimers();
    stopSpinSound();
    freeIndexRef.current = null;
    setFreeIndex(null);
    setFreeNotice(null);
    setGrid(current.response.outcome.grid);
    setLineWins(current.response.outcome.lineWins);
    setActiveLineIndex(0);
    setPhase("idle");
    const won = current.response.outcome.freeSpins.reduce((sum, spin) => sum + spin.payout * current.stake, 0);
    setFreeRunning(won);
    setFreeSummary({ spins: current.response.outcome.freeSpins.length, won });
    schedule(() => finishRound(current.response, current.stake), 2_000);
  }, [clearTimers, finishRound, schedule, stopSpinSound]);

  const startFreeSpin = useCallback((index: number) => {
    const current = pending.current;
    if (!current) return;
    if (index >= current.response.outcome.freeSpins.length) {
      showFreeSpinSummary(current);
      return;
    }
    const spin = current.response.outcome.freeSpins[index];
    freeIndexRef.current = index;
    setFreeIndex(index);
    setGrid(spin.grid);
    setLineWins([]);
    setFreeNotice(null);
    setPhase("spinning");
    startSpinSound();
    schedule(() => {
      landingMode.current = "free";
      setLandingToken((token) => token + 1);
      setPhase("landing");
    }, turbo ? 35 : 70);
  }, [schedule, showFreeSpinSummary, startSpinSound, turbo]);

  const handleReelsSettled = useCallback(() => {
    stopSpinSound();
    const current = pending.current;
    if (!current) return;
    if (landingMode.current === "base") {
      setPhase("idle");
      setLineWins(current.response.outcome.lineWins);
      setActiveLineIndex(0);
      if (current.response.outcome.freeSpins.length > 0) {
        stopAuto();
        setFreeNotice(`${current.response.outcome.freeSpins.length} FREE SPINS · ×2`);
        schedule(() => startFreeSpin(0), turbo ? 425 : 850);
      } else {
        finishRound(current.response, current.stake);
      }
      return;
    }

    const index = freeIndexRef.current;
    if (index === null) return;
    const spin = current.response.outcome.freeSpins[index];
    setPhase("idle");
    setLineWins(spin.lineWins);
    setActiveLineIndex(0);
    setFreeRunning(current.response.outcome.freeSpins.slice(0, index + 1).reduce((sum, item) => sum + item.payout * current.stake, 0));
    if (scatterCount(spin.grid) >= 3) setFreeNotice("+5 FREE SPINS");
    schedule(() => startFreeSpin(index + 1), turbo ? 165 : 330);
  }, [finishRound, schedule, startFreeSpin, stopAuto, stopSpinSound, turbo]);

  const skipFreeSpins = useCallback(() => {
    const current = pending.current;
    if (!current) return;
    clearTimers();
    showFreeSpinSummary(current);
  }, [clearTimers, showFreeSpinSummary]);

  const spin = useCallback(async () => {
    void slotsAudio.unlock();
    if (inFlight.current || freeIndexRef.current !== null) return;
    const current = live.current;
    if (!Number.isFinite(current.amount) || current.amount < MIN_BET || current.amount > MAX_BET) {
      setError(`Stake must be between ${MIN_BET.toLocaleString("en-PK")} and ${MAX_BET.toLocaleString("en-PK")}.`);
      stopAuto();
      return;
    }
    if (current.amount > current.balance) {
      stopAuto();
      setError(null);
      setDepositOpen(true);
      return;
    }

    clearTimers();
    slotsAudio.stopCountUp();
    inFlight.current = true;
    pending.current = null;
    setError(null);
    setResult(null);
    setLineWins([]);
    setFreeRunning(0);
    setFreeNotice(null);
    setFreeSummary(null);
    setPhase("spinning");
    hapticTap();
    playClick();
    startSpinSound();

    const controller = new AbortController();
    abortRef.current = controller;
    let timedOut = false;
    const timeout = window.setTimeout(() => { timedOut = true; controller.abort(); }, BET_TIMEOUT_MS);
    try {
      const response = await fetch("/api/games/bet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ gameType: "nex-slots", amount: current.amount }),
        signal: controller.signal,
      });
      const text = await response.text();
      let payload: unknown = null;
      try { payload = JSON.parse(text); } catch { payload = null; }
      if (!response.ok) {
        const message = isRecord(payload) && typeof payload.error === "string" ? payload.error : `Server error (${response.status}). Please try again.`;
        throw new Error(message);
      }
      const parsed = parseBetResponse(payload);
      if (!parsed) throw new Error("Unexpected response from the server.");
      pending.current = { response: parsed, stake: current.amount };
      setGrid(parsed.outcome.grid);
      landingMode.current = "base";
      setLandingToken((token) => token + 1);
      setPhase("landing");
    } catch (reason) {
      if (unmounted.current || (controller.signal.aborted && !timedOut)) return;
      if (timedOut) void refreshBalance();
      const message = timedOut ? "The server is taking too long. Check your balance before spinning again." : reason instanceof Error && reason.message ? reason.message : "Could not place the bet.";
      stopSpinSound();
      pending.current = null;
      inFlight.current = false;
      setPhase("idle");
      stopAuto();
      if (/insufficient balance/i.test(message)) { setError(null); setDepositOpen(true); }
      else setError(message);
    } finally {
      window.clearTimeout(timeout);
      if (abortRef.current === controller) abortRef.current = null;
    }
  }, [clearTimers, refreshBalance, startSpinSound, stopAuto, stopSpinSound]);
  spinRef.current = spin;

  const startAuto = (count: number) => {
    if (busy) return;
    const winStop = Math.max(0, Number(autoWinText) || 0);
    const dropStop = Math.max(0, Number(autoDropText) || 0);
    autoRef.current = { active: true, remaining: count - 1, startBalance: balance, winStop, dropStop };
    setAutoRemaining(count - 1);
    setAutoOpen(false);
    void spin();
  };

  useEffect(() => {
    if (phase !== "idle" || lineWins.length < 2) return;
    const interval = window.setInterval(() => setActiveLineIndex((index) => (index + 1) % lineWins.length), 1_000);
    return () => window.clearInterval(interval);
  }, [lineWins.length, phase]);

  useEffect(() => {
    const onVisibility = () => { if (document.hidden) stopAuto(); };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [stopAuto]);

  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
      if (live.current.depositOpen || document.querySelector('[role="dialog"][aria-modal="true"]')) return;
      if (event.target instanceof HTMLElement && (event.target.isContentEditable || /INPUT|TEXTAREA|SELECT|BUTTON|A/.test(event.target.tagName))) return;
      if ((event.key === " " || event.key === "Enter") && !inFlight.current) {
        event.preventDefault();
        if (!finishCountUpRef.current()) void spinRef.current();
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, []);

  useEffect(() => {
    unmounted.current = false;
    return () => {
      unmounted.current = true;
      abortRef.current?.abort();
      clearTimers();
    };
  }, [clearTimers]);

  const setStake = (value: number) => setAmountText(String(clampStake(value, balance)));
  const toggleAutoSheet = () => {
    if (!autoOpen) {
      const baseStake = amountValid ? amount : MIN_BET;
      setAutoWinText(String(Math.round(baseStake * 50 * 100) / 100));
      setAutoDropText(String(Math.round(baseStake * 20 * 100) / 100));
    }
    setAutoOpen((open) => !open);
  };
  const winMultiplier = result && result.stake > 0 ? result.payout / result.stake : 0;
  const winTier: WinTier | null = winMultiplier >= 50 ? "epic" : winMultiplier >= 15 ? "mega" : winMultiplier >= 5 ? "big" : null;
  const celebration = winTier ? `${winTier.toUpperCase()} WIN` : null;
  const freeTotal = result?.outcome.freeSpins.length ?? pending.current?.response.outcome.freeSpins.length ?? 0;
  const displayStake = result?.stake ?? pending.current?.stake ?? null;
  const stakeLocked = busy || autoRef.current.active;

  return (
    <>
      <GamesWrapper balance={balance} name="Nex Slots" subtitle="Ten lines · free spins" gameType="nex-slots" isPlaying={busy} autoPlay={autoRef.current.active} stopAutoPlay={stopAuto} onDepositClose={refreshBalance} layout="responsive" headerTheme="casino-gold">
        <div className={`${styles.stage} h-full min-h-0 overflow-y-auto overscroll-contain text-white`}>
          <div className="mx-auto w-full max-w-[520px] space-y-2 px-2 pt-2 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-4">
          <article aria-labelledby="nex-slots-cabinet" className={`${styles.cabinet} overflow-hidden rounded-[20px]`}>
            <div className={`${styles.marquee} relative isolate flex min-h-[clamp(6rem,27vw,8.5rem)] items-end justify-between gap-2 px-3 py-3 min-[380px]:px-4`}>
              <Image src="/games/nex-slots/midnight-harbor.webp" alt="" fill sizes="(min-width: 520px) 488px, calc(100vw - 16px)" className="-z-20 object-cover object-[center_39%]" priority />
              <div aria-hidden className="absolute inset-0 -z-10 bg-[linear-gradient(90deg,#08132cf5,transparent_78%),linear-gradient(0deg,#0c142ddd,transparent_70%)]" />
              <div>
                <h1 id="nex-slots-cabinet" className={`${styles.title} text-[clamp(1.55rem,6vw,2.5rem)]`}>Nex Slots</h1>
                <p className="mt-1.5 text-[11px] font-semibold text-[#ffdc9d]">{NEX_SLOTS_PAYLINES.length} paylines <span aria-hidden>·</span> Max win {NEX_SLOTS_MAX_WIN_MULTIPLIER.toLocaleString("en-PK")}×</p>
              </div>
              <button type="button" onClick={() => setPaytableOpen(true)} className={`inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg border border-cyan-200/55 bg-[#0c1932]/90 px-2 text-xs font-semibold text-cyan-100 hover:bg-[#1b3552] ${FOCUS}`}>
                <BookOpen aria-hidden size={16} /> Paytable
              </button>
            </div>

            <section aria-label="Slot reels" className="relative p-2 pb-0 min-[380px]:p-3 min-[380px]:pb-0">
              {(freeIndex !== null || freeNotice) && (
                <div className="mb-2 flex min-h-9 items-center justify-between gap-2 rounded-lg border border-violet-300/40 bg-violet-500/15 px-2 text-xs font-semibold text-violet-100">
                  <span>{freeNotice ?? `Free spin ${(freeIndex ?? 0) + 1} / ${freeTotal} · ×2`}</span>
                  {freeIndex !== null && <button type="button" onClick={skipFreeSpins} className={`min-h-11 px-2 text-xs font-semibold text-violet-100 underline underline-offset-2 ${FOCUS}`}>Skip</button>}
                </div>
              )}
              <NexSlotsReels grid={grid} phase={phase} landingToken={landingToken} activeWin={activeWin} quick={freeIndex !== null} turbo={turbo} onReelStop={(reel) => { slotsAudio.reelStop(reel as slotsAudio.ReelIndex); if (reel === 4) slotsAudio.stopSpin(); }} onSettled={handleReelsSettled} />
              {freeSummary && (
                <div className="absolute inset-x-5 top-1/2 z-30 -translate-y-1/2 rounded-[22px] border border-[#f6d27a]/55 bg-[#100b16]/90 px-5 py-5 text-center shadow-[0_0_45px_rgba(246,210,122,.24)] backdrop-blur-md" role="status" aria-live="assertive">
                  <div className="text-[11px] font-bold uppercase tracking-[3px] text-violet-200">Free spins</div>
                  <div className="mt-2 text-[18px] font-bold text-white">{freeSummary.spins} spins · won <span className="text-[#f6d27a]">{fmtPkr(freeSummary.won)}</span></div>
                </div>
              )}
              {freeIndex !== null && (
                <div className="mt-2 flex items-center justify-between px-1 font-bp-mono text-[11px] text-white/50">
                  <span>Free spin {freeIndex + 1} / {freeTotal}</span><span className="font-bold text-[#f6d27a]">{fmtPkr(freeRunning)}</span>
                </div>
              )}
            </section>

            <div role="status" aria-live="polite" aria-label={payoutCounting ? "Win amount counting up; tap to finish" : undefined} onClick={finishCountUpSound} className={`mx-2 my-2 flex min-h-10 flex-col justify-center rounded-lg border px-2 py-1 text-center min-[380px]:mx-3 ${result?.payout ? `ns-win-banner ${turbo ? "ns-turbo" : ""} ${winTier ? `ns-tier-${winTier}` : ""} border-[#f6d27a]/40 bg-[#f6d27a]/10` : "border-[#657baf]/40 bg-[#0b152c]"}`}>
              {result?.payout ? (
                <>
                  {winTier && <div aria-hidden="true" className="ns-win-rays" />}
                  {winTier && <div aria-hidden="true" className="ns-particles">{Array.from({ length: 24 }, (_, index) => <span key={index} className="ns-coin" style={particleStyle(index)} />)}</div>}
                  {celebration && <div className="ns-win-title mb-0.5 text-[11px] font-bold uppercase tracking-[3px] text-[#f6d27a]">{celebration}{result.outcome.capped ? " · MAX WIN" : ""}</div>}
                  <div className="ns-win-amount text-[18px] font-black tracking-wide">+{fmtPkr(displayedPayout)}</div>
                  {activeWin && displayStake !== null && <div className="relative z-[2] mt-0.5 text-[10px] font-bold text-[#fff0aa]/80">Line {activeWin.line + 1} · {activeWin.count}× {activeWin.symbol} · {fmtPkr(activeWin.payout * displayStake)}</div>}
                </>
              ) : activeWin && displayStake !== null ? (
                <div className="text-[13px] font-bold text-[#fff0aa]">Line {activeWin.line + 1} · {activeWin.count}× {activeWin.symbol} · {fmtPkr(activeWin.payout * displayStake)}</div>
              ) : result ? <div className="text-xs font-semibold text-slate-300">No win this spin</div> : phase !== "idle" ? <div className="text-xs font-semibold text-slate-300">Reels spinning…</div> : <div className="text-xs font-semibold text-slate-300">Set your stake and spin</div>}
              {lineWins.length > 1 && displayStake !== null && (
                <div className="mt-2 flex justify-center gap-1.5 overflow-x-auto pb-0.5" aria-label="Winning paylines">
                  {lineWins.map((win, index) => (
                    <button key={`${win.line}-${index}`} type="button" aria-pressed={index === activeLineIndex % lineWins.length} onClick={() => setActiveLineIndex(index)} className={`min-h-7 min-w-9 rounded-lg border px-2 font-bp-mono text-[10px] font-bold ${index === activeLineIndex % lineWins.length ? "border-[#f6d27a]/70 bg-[#f6d27a]/20 text-[#fff0aa]" : "border-white/10 bg-black/20 text-white/45"} ${FOCUS}`}>L{win.line + 1}</button>
                  ))}
                </div>
              )}
            </div>
            {error && <div role="alert" className="mx-2 mb-2 rounded-lg border border-red-300/30 bg-[#361c31] px-2 py-1.5 text-center text-xs text-red-200 min-[380px]:mx-3">{error}</div>}
            <div className={`${styles.deck} px-2 py-2.5 min-[380px]:px-3`}>
              <div className="min-w-0 space-y-1">
                <label htmlFor="nex-slots-stake" className="block text-center text-[10px] font-semibold uppercase tracking-wide text-slate-300">Stake</label>
                <input id="nex-slots-stake" value={amountText} inputMode="decimal" disabled={stakeLocked} aria-label={`Stake, minimum ${MIN_BET}, maximum ${MAX_BET}`} onChange={(event) => setAmountText(event.target.value.replace(/[^\d.]/g, "").slice(0, 9))} onBlur={() => setStake(Number(amountText))} className={`w-full rounded-lg border border-[#53668e] bg-[#0b152c] px-1 py-1 text-center font-bp-mono text-base font-bold leading-tight text-amber-100 disabled:opacity-60 ${FOCUS}`} />
                <div className="grid grid-cols-2 gap-1">
                  <button type="button" aria-label="Decrease stake" disabled={stakeLocked} onClick={() => { playClick(); setStake(amount - Math.max(10, amount * 0.1)); }} className={`${styles.control} text-xl font-semibold ${FOCUS}`}>−</button>
                  <button type="button" aria-label="Increase stake" disabled={stakeLocked} onClick={() => { playClick(); setStake(amount + Math.max(10, amount * 0.1)); }} className={`${styles.control} text-xl font-semibold ${FOCUS}`}>+</button>
                </div>
              </div>
              <button type="button" disabled={stakeLocked || !amountValid} onClick={() => { if (!finishCountUpSound()) void spin(); }} className={`${styles.spin} text-xs font-black tracking-wide ${FOCUS}`}>
                <RotateCw aria-hidden size={25} className={busy ? "motion-safe:animate-spin" : undefined} />
                <span>{busy ? freeSummary ? "Finishing…" : "Spinning…" : "Spin"}</span>
              </button>
              <div className="grid min-w-0 gap-1.5">
                {autoRef.current.active ? (
                  <button type="button" onClick={stopAuto} className={`${styles.control} flex items-center justify-center gap-1 px-1 text-xs font-bold !text-rose-200 ${FOCUS}`}><Square aria-hidden size={13} /> Stop · {autoRemaining}</button>
                ) : (
                  <button type="button" disabled={busy} aria-expanded={autoOpen} aria-controls="nex-slots-auto" onClick={toggleAutoSheet} className={`${styles.control} flex items-center justify-center gap-1 px-1 text-xs font-bold ${FOCUS}`}><Repeat2 aria-hidden size={16} /> Auto</button>
                )}
                <button type="button" disabled={busy} aria-pressed={turbo} onClick={() => { playClick(); setTurbo((enabled) => !enabled); }} className={`${styles.control} flex items-center justify-center gap-1 px-1 text-xs font-bold ${FOCUS}`}><Zap aria-hidden size={15} /> Turbo</button>
              </div>
            </div>
            <div className="grid grid-cols-5 gap-1.5 border-t border-[#52618c]/60 bg-[#0c162d] px-2.5 py-2" role="group" aria-label="Stake presets">
              {PRESETS.map((preset) => <button key={preset} type="button" disabled={stakeLocked} aria-pressed={amount === preset} onClick={() => { playClick(); setAmountText(String(preset)); }} className={`${styles.control} font-bp-mono text-xs font-bold ${FOCUS}`}>{preset >= 1000 ? `${preset / 1000}k` : preset}</button>)}
            </div>
          </article>

            {history.length > 0 && (
              <ol aria-label="Last 10 spins" className="flex list-none gap-1.5 overflow-x-auto p-0 pb-1">
                {history.map((item) => <li key={item.id}><button type="button" onClick={() => setSelectedHistory(item)} aria-label={`Open spin at ${item.multiplier.toFixed(2)} times`} className={`min-h-9 min-w-[52px] rounded-xl border px-2 py-1.5 text-center font-bp-mono text-[11px] font-bold ${item.multiplier > 1 ? "border-[#f6d27a]/35 bg-[#f6d27a]/10 text-[#f6d27a]" : "border-white/[0.07] bg-black/20 text-white/35"} ${FOCUS}`}>{item.multiplier.toFixed(2)}×</button></li>)}
              </ol>
            )}

            {autoOpen && !autoRef.current.active && (
              <section id="nex-slots-auto" className="rounded-xl border border-[#52618c] bg-[#111c35] p-4">
                <h2 className="text-[11px] font-bold uppercase tracking-[2px] text-violet-200">Auto-spin</h2>
                <div className="mt-3 grid grid-cols-3 gap-2">{AUTO_COUNTS.map((count) => <button key={count} type="button" onClick={() => startAuto(count)} className={`min-h-11 rounded-xl border border-violet-400/25 bg-violet-500/10 font-bp-mono text-[13px] font-bold text-violet-200 ${FOCUS}`}>{count} spins</button>)}</div>
                <label className="mt-3 block text-[10px] text-white/45">Stop if a single win ≥<input value={autoWinText} inputMode="decimal" onChange={(event) => setAutoWinText(event.target.value.replace(/[^\d.]/g, ""))} className={`mt-1 min-h-10 w-full rounded-xl border border-white/[0.07] bg-black/25 px-3 font-bp-mono text-white ${FOCUS}`} /></label>
                <label className="mt-2 block text-[10px] text-white/45">Stop if balance drops by<input value={autoDropText} inputMode="decimal" onChange={(event) => setAutoDropText(event.target.value.replace(/[^\d.]/g, ""))} className={`mt-1 min-h-10 w-full rounded-xl border border-white/[0.07] bg-black/25 px-3 font-bp-mono text-white ${FOCUS}`} /></label>
                <p className="mt-2 text-[9px] leading-relaxed text-white/30">Auto-spin stops on any win over your limit, on free spins and when you leave the game.</p>
              </section>
            )}
          </div>
        </div>
      </GamesWrapper>

      {paytableOpen && (
        <SlotsDialog title="Paytable" subtitle={`Wins shown for your ${fmtPkr(amountValid ? amount : MIN_BET)} stake`} onClose={() => setPaytableOpen(false)}>
            <div className="space-y-1.5">
              {PAYING_SYMBOLS.map((symbol) => (
                <div key={symbol} className="grid grid-cols-[2.25rem_repeat(3,minmax(0,1fr))] items-center gap-1 rounded-lg border border-[#334364] bg-[#10192e] p-1.5 sm:gap-2">
                  <SymbolArt symbol={symbol} className="size-9" />
                  {([3, 4, 5] as const).map((count) => (
                    <div key={count} className="text-center">
                      <div className="text-[10px] text-slate-300">{count} symbols</div>
                      <div className="font-bp-mono text-[11px] font-bold text-[#f6d27a]">{fmtPkr((NEX_SLOTS_PAYTABLE[symbol][count] / NEX_SLOTS_PAYLINES.length) * (amountValid ? amount : MIN_BET))}</div>
                    </div>
                  ))}
                </div>
              ))}
            </div>
            <h3 className="mt-4 text-sm font-semibold text-white">Free spins</h3>
            <p className="mt-1 text-xs leading-5 text-slate-300">
              3 scatters award {freeSpinsForScatters(3)} free spins, 4 award {freeSpinsForScatters(4)}, and 5 or more award {freeSpinsForScatters(5)}.
            </p>
            <h3 className="mt-4 text-sm font-semibold text-white">{NEX_SLOTS_PAYLINES.length} fixed paylines</h3>
            <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-5">{NEX_SLOTS_PAYLINES.map((_, line) => <div key={line} className="rounded-xl border border-white/[0.06] bg-black/20 p-1 text-center"><PaylineDiagram line={line} /><div className="text-[9px] font-bold text-white/35">Line {line + 1}</div></div>)}</div>
        </SlotsDialog>
      )}

      {selectedHistory && (
        <SlotsDialog title="Spin details" subtitle={`${fmtPkr(selectedHistory.round.stake)} stake · ${selectedHistory.round.outcome.freeSpins.length} free spins`} onClose={() => setSelectedHistory(null)}>
            <NexSlotsReels grid={selectedHistory.round.outcome.grid} phase="idle" landingToken={0} activeWin={null} />
            <div className="mt-3 space-y-1.5">
              {selectedHistory.round.outcome.lineWins.length > 0 ? selectedHistory.round.outcome.lineWins.map((win, index) => (
                <div key={`${win.line}-${index}`} className="flex items-center justify-between rounded-xl border border-white/[0.06] bg-black/20 px-3 py-2 text-[11px]"><span className="text-white/55">Line {win.line + 1} · {win.count}× {win.symbol}</span><span className="font-bp-mono font-bold text-[#f6d27a]">{fmtPkr(win.payout * selectedHistory.round.stake)}</span></div>
              )) : <div className="rounded-xl border border-white/[0.06] bg-black/20 px-3 py-3 text-center text-[11px] text-white/35">No base-spin line wins</div>}
            </div>
            <div className="mt-3 flex items-center justify-between rounded-xl border border-blue-400/25 bg-blue-500/10 px-3 py-2 text-[11px]"><span className="text-blue-200">Total payout</span><span className="font-bp-mono font-bold text-[#f6d27a]">{fmtPkr(selectedHistory.round.payout)}</span></div>
        </SlotsDialog>
      )}

      <DepositSheet includePaddingBottom={false} open={depositOpen} onClose={async () => { setDepositOpen(false); await refreshBalance(); }} />
    </>
  );
}
