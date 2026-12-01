"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import GamesWrapper from "../games-wrapper";
import { DepositSheet } from "@/components/deposit-sheet";
import { playClick } from "@/lib/sound";
import { getSoundSettings, onSoundSettingsChange } from "@/lib/sound-settings";
import { hapticTap, hapticWin, hapticLoss } from "@/lib/haptics";
import { fireGameResultFx } from "@/components/games/game-result-fx";
import { MIN_BET, MAX_BET } from "@/lib/finance-limits";
import {
  sevenMultiplier,
  sevenWinChancePct,
  isSevenSide,
  SEVEN_SIDES,
  type SevenSide,
} from "@/lib/games/lucky-seven";
import type { DiceController } from "./dice-pair-canvas";
import { DieFace } from "./dice-faces";
import { ProbabilityBar, TotalStrip, SIDE_META } from "./odds-strips";

const DicePairCanvas = dynamic(
  () => import("./dice-pair-canvas").then((m) => m.DicePairCanvas),
  { ssr: false }
);

const PRESETS = [100, 500, 1000, 5000] as const;
const AUTO_OPTIONS = [5, 10, 25, 0] as const; // 0 = unlimited
const AUTO_GAP_MS = 900;
const HISTORY_LEN = 12;
const INITIAL_DICE: [number, number] = [3, 4];

const FOCUS =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fuchsia-400 focus-visible:ring-offset-2 focus-visible:ring-offset-black";

interface BetResponse {
  outcome: { dice: [number, number]; total: number; result: SevenSide; side: SevenSide };
  multiplier: number;
  payout: number;
  profit: number;
  won: boolean;
  newBalance: number;
}

interface RoundResult {
  dice: [number, number];
  total: number;
  result: SevenSide;
  won: boolean;
  profit: number;
  stake: number;
  side: SevenSide;
}

interface HistoryItem {
  id: number;
  total: number;
  won: boolean;
  side: SevenSide;
}

function fmtPKR(n: number) {
  return n.toLocaleString("en-PK", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null;
}

function isDie(v: unknown): v is number {
  return typeof v === "number" && Number.isInteger(v) && v >= 1 && v <= 6;
}

/** Validate the server payload before trusting any of it. */
function parseBetResponse(json: unknown): BetResponse | null {
  if (!isRecord(json) || !isRecord(json.outcome)) return null;
  const o = json.outcome;
  const dice = o.dice;
  if (!Array.isArray(dice) || dice.length !== 2 || !isDie(dice[0]) || !isDie(dice[1])) return null;
  if (typeof json.won !== "boolean" || typeof json.newBalance !== "number") return null;
  if (typeof json.profit !== "number" || typeof json.multiplier !== "number") return null;
  const d1: number = dice[0];
  const d2: number = dice[1];
  const total = d1 + d2;
  // the server's dice are the single source of truth; derive the rest from them
  const result: SevenSide = total < 7 ? "under" : total > 7 ? "over" : "seven";
  return {
    outcome: { dice: [d1, d2], total, result, side: isSevenSide(o.side) ? o.side : result },
    multiplier: json.multiplier,
    payout: typeof json.payout === "number" ? json.payout : 0,
    profit: json.profit,
    won: json.won,
    newBalance: json.newBalance,
  };
}

function maxBetFor(balance: number) {
  return balance >= MIN_BET ? Math.min(MAX_BET, Math.floor(balance)) : MAX_BET;
}

function clampBet(n: number, balance: number) {
  const v = Number.isFinite(n) ? n : MIN_BET;
  return Math.min(maxBetFor(balance), Math.max(MIN_BET, Math.round(v * 100) / 100));
}

function parseAmount(s: string) {
  const n = parseFloat(s);
  return Number.isFinite(n) ? n : NaN;
}

function isTypingTarget(t: EventTarget | null) {
  if (!(t instanceof HTMLElement)) return false;
  return t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable;
}

const STYLES = `
@keyframes ls-rise{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}
@keyframes ls-shake{0%,100%{transform:translateX(0)}15%{transform:translateX(-7px)}30%{transform:translateX(6px)}45%{transform:translateX(-5px)}60%{transform:translateX(4px)}75%{transform:translateX(-2px)}}
@keyframes ls-glow{from{opacity:0;scale:.55}to{opacity:1;scale:1}}
@keyframes ls-pop{0%{opacity:0;scale:.8}60%{opacity:1;scale:1.07}100%{opacity:1;scale:1}}
.ls-rise{animation:ls-rise .55s cubic-bezier(.2,.8,.2,1) both}
.ls-shake{animation:ls-shake .45s ease-in-out}
.ls-glow{animation:ls-glow .7s ease-out both}
.ls-pop{animation:ls-pop .4s ease-out both}
@media (prefers-reduced-motion: reduce){.ls-rise,.ls-shake,.ls-glow,.ls-pop{animation:none!important}}
`;

function Panel({
  children,
  className = "",
  delay = 0,
}: {
  children: React.ReactNode;
  className?: string;
  delay?: number;
}) {
  return (
    <div
      style={{ animationDelay: `${delay}ms` }}
      className={`ls-rise flex-shrink-0 rounded-[22px] border border-fuchsia-300/[0.09] bg-[linear-gradient(145deg,rgba(255,255,255,0.055),rgba(255,255,255,0.018))] p-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)] sm:p-4 ${className}`}
    >
      {children}
    </div>
  );
}

function PanelTitle({ children }: { children: React.ReactNode }) {
  return <div className="mb-2.5 text-[12px] uppercase tracking-[2px] text-white/45">{children}</div>;
}

export function LuckySevenGame({ initialBalance }: { initialBalance: number }) {
  const [depositOpen, setDepositOpen] = useState(false);
  const [side, setSide] = useState<SevenSide>("under");
  const [amountStr, setAmountStr] = useState("100");
  const [busy, setBusy] = useState(false);
  const [revealed, setRevealed] = useState<RoundResult | null>(null);
  const [balance, setBalance] = useState(initialBalance);
  const [error, setError] = useState<string | null>(null);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [stats, setStats] = useState({ rounds: 0, wins: 0, net: 0 });
  const [autoRounds, setAutoRounds] = useState<number>(10);
  const [autoActive, setAutoActive] = useState(false);
  const [autoLeft, setAutoLeft] = useState<number | null>(null);
  const [shake, setShake] = useState(false);

  const amount = parseAmount(amountStr);
  const amountOk = Number.isFinite(amount) && amount >= MIN_BET && amount <= MAX_BET;
  const multiplier = sevenMultiplier(side);
  const profitOnWin = amountOk ? parseFloat((amount * multiplier - amount).toFixed(2)) : 0;
  const locked = busy || autoActive;

  // ─── refs (guards, latest values for async/auto/keyboard callbacks) ─────────
  const inFlight = useRef(false);
  const abortRef = useRef<AbortController | null>(null);
  const pendingRef = useRef<{ data: BetResponse; stake: number; side: SevenSide } | null>(null);
  const controllerRef = useRef<DiceController | null>(null);
  const autoRef = useRef<{ active: boolean; left: number }>({ active: false, left: 0 });
  const autoTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const historyId = useRef(0);
  const unmounted = useRef(false);
  const live = useRef({ amount, side, balance, busy, autoActive, depositOpen });
  const rollRef = useRef<(fromAuto: boolean) => Promise<void>>(async () => { });

  useEffect(() => {
    live.current = { amount, side, balance, busy, autoActive, depositOpen };
  });

  // ─── audio ────────────────────────────────────────────────────────────────
  const rollAudio = useRef<HTMLAudioElement | null>(null);
  const bgAudio = useRef<HTMLAudioElement | null>(null);
  const winAudio = useRef<HTMLAudioElement | null>(null);
  const loseAudio = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    const s = getSoundSettings();
    const roll = new Audio("/sounds/dice-roll/dice-roll.mp3");
    const win = new Audio("/sounds/win.mp3");
    const lose = new Audio("/sounds/loss.mp3");
    roll.volume = s.sfx;
    win.volume = s.sfx;
    lose.volume = s.sfx;
    rollAudio.current = roll;
    winAudio.current = win;
    loseAudio.current = lose;
    const bg = new Audio("/sounds/dice-roll/bg-sound.mp3");
    bg.loop = true;
    bg.volume = s.bgMusic;
    bg.play().catch(() => { });
    bgAudio.current = bg;

    const onVis = () => {
      if (document.hidden) bg.pause();
      else bg.play().catch(() => { });
    };
    document.addEventListener("visibilitychange", onVis);
    const off = onSoundSettingsChange((n) => {
      roll.volume = n.sfx;
      win.volume = n.sfx;
      lose.volume = n.sfx;
      bg.volume = n.bgMusic;
    });
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      off();
      roll.pause();
      win.pause();
      lose.pause();
      bg.pause();
      bg.src = "";
    };
  }, []);

  // ─── balance ──────────────────────────────────────────────────────────────
  const refreshBalance = useCallback(async () => {
    try {
      const res = await fetch("/api/wallet/summary", { cache: "no-store" });
      if (res.ok && !unmounted.current) {
        const data: unknown = await res.json();
        if (isRecord(data) && typeof data.balance === "number") setBalance(data.balance);
      }
    } catch {
      /* a stale balance beats a crash */
    }
  }, []);

  // ─── auto-play control ────────────────────────────────────────────────────
  const stopAuto = useCallback((message?: string) => {
    autoRef.current = { active: false, left: 0 };
    if (autoTimer.current) {
      clearTimeout(autoTimer.current);
      autoTimer.current = null;
    }
    if (unmounted.current) return;
    setAutoActive(false);
    setAutoLeft(null);
    if (message) setError(message);
  }, []);

  const stopAutoFromWrapper = useCallback(() => stopAuto(), [stopAuto]);

  // ─── settle: runs when the dice have actually landed ──────────────────────
  const settle = useCallback(() => {
    const p = pendingRef.current;
    if (!p) return;
    pendingRef.current = null;
    const { data, stake, side: betSide } = p;

    rollAudio.current?.pause();
    const sfx = data.won ? winAudio.current : loseAudio.current;
    if (sfx) {
      sfx.currentTime = 0;
      sfx.play().catch(() => { });
    }
    if (data.won) {
      hapticWin();
    } else {
      hapticLoss();
      setShake(true);
    }
    fireGameResultFx("lucky-seven", data.won);

    const [d1, d2] = data.outcome.dice;
    setRevealed({
      dice: [d1, d2],
      total: data.outcome.total,
      result: data.outcome.result,
      won: data.won,
      profit: data.profit,
      stake,
      side: betSide,
    });
    setBalance(data.newBalance);
    setHistory((h) =>
      [{ id: ++historyId.current, total: data.outcome.total, won: data.won, side: betSide }, ...h].slice(0, HISTORY_LEN)
    );
    setStats((s) => ({
      rounds: s.rounds + 1,
      wins: s.wins + (data.won ? 1 : 0),
      net: parseFloat((s.net + (data.won ? data.profit : -stake)).toFixed(2)),
    }));
    inFlight.current = false;
    setBusy(false);

    const auto = autoRef.current;
    if (auto.active) {
      if (Number.isFinite(auto.left)) {
        auto.left -= 1;
        setAutoLeft(auto.left);
      }
      if (auto.left <= 0) stopAuto();
      else if (data.newBalance < live.current.amount) stopAuto("Auto-play stopped: insufficient balance.");
      else {
        autoTimer.current = setTimeout(() => {
          autoTimer.current = null;
          if (autoRef.current.active) void rollRef.current(true);
        }, AUTO_GAP_MS);
      }
    }
  }, [stopAuto]);

  // ─── roll ─────────────────────────────────────────────────────────────────
  const roll = useCallback(
    async (fromAuto: boolean) => {
      if (inFlight.current) return;
      const { amount: amt, side: betSide, balance: bal } = live.current;

      if (!Number.isFinite(amt) || amt < MIN_BET || amt > MAX_BET) {
        const msg = `Bet must be between ${MIN_BET.toLocaleString("en-PK")} and ${MAX_BET.toLocaleString("en-PK")}.`;
        if (fromAuto) stopAuto(msg);
        else setError(msg);
        return;
      }
      if (amt > bal) {
        if (fromAuto) stopAuto("Auto-play stopped: insufficient balance.");
        else {
          setError(null);
          setDepositOpen(true);
        }
        return;
      }

      inFlight.current = true;
      setBusy(true);
      setError(null);
      setRevealed(null);
      hapticTap();
      if (!fromAuto) playClick();
      const ra = rollAudio.current;
      if (ra) {
        ra.currentTime = 0;
        ra.play().catch(() => { });
      }
      controllerRef.current?.roll();

      const ac = new AbortController();
      abortRef.current = ac;
      try {
        const res = await fetch("/api/games/bet", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ gameType: "lucky-seven", amount: amt, choice: { side: betSide } }),
          signal: ac.signal,
        });
        const text = await res.text();
        let json: unknown = null;
        try {
          json = JSON.parse(text);
        } catch {
          json = null;
        }
        if (!res.ok) {
          const msg = isRecord(json) && typeof json.error === "string" ? json.error : null;
          throw new Error(msg ?? `Server error (${res.status}). Please try again.`);
        }
        const data = parseBetResponse(json);
        if (!data) throw new Error("Unexpected response from the server.");

        pendingRef.current = { data, stake: amt, side: betSide };
        const c = controllerRef.current;
        if (c) c.reveal(data.outcome.dice);
        else settle(); // canvas not mounted yet: nothing to wait for
      } catch (e) {
        if (ac.signal.aborted || unmounted.current) return;
        controllerRef.current?.cancel();
        rollAudio.current?.pause();
        pendingRef.current = null;
        stopAuto();
        setError(e instanceof Error && e.message ? e.message : "Could not place the bet.");
        setBusy(false);
        inFlight.current = false;
      } finally {
        if (abortRef.current === ac) abortRef.current = null;
      }
    },
    [settle, stopAuto]
  );

  useEffect(() => {
    rollRef.current = roll;
  }, [roll]);

  const startAuto = useCallback(() => {
    if (live.current.busy || autoRef.current.active) return;
    playClick();
    const left = autoRounds === 0 ? Infinity : autoRounds;
    autoRef.current = { active: true, left };
    setAutoActive(true);
    setAutoLeft(left);
    void rollRef.current(true);
  }, [autoRounds]);

  // unmount: abort request, stop timers
  useEffect(() => {
    unmounted.current = false;
    return () => {
      unmounted.current = true;
      abortRef.current?.abort();
      autoRef.current = { active: false, left: 0 };
      if (autoTimer.current) clearTimeout(autoTimer.current);
    };
  }, []);

  // ─── bet controls ─────────────────────────────────────────────────────────
  const setAmt = (n: number) => setAmountStr(String(clampBet(n, balance)));
  const pickSide = useCallback((s: SevenSide) => {
    if (live.current.busy || live.current.autoActive) return;
    playClick();
    setSide(s);
  }, []);

  const half = () => {
    playClick();
    setAmt((Number.isFinite(amount) ? amount : MIN_BET) / 2);
  };
  const double = () => {
    playClick();
    setAmt((Number.isFinite(amount) ? amount : MIN_BET) * 2);
  };
  const max = () => {
    playClick();
    setAmt(maxBetFor(balance));
  };

  // ─── keyboard ─────────────────────────────────────────────────────────────
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      if (isTypingTarget(e.target)) return;
      const l = live.current;
      if (l.depositOpen || document.querySelector('[role="dialog"][aria-modal="true"]')) return;
      const k = e.key;
      const onButton = e.target instanceof HTMLElement && (e.target.tagName === "BUTTON" || e.target.tagName === "A");

      if (k === " " || k === "Enter") {
        if (onButton) return; // let the focused button handle its own activation
        e.preventDefault();
        if (l.autoActive) stopAuto();
        else void rollRef.current(false);
        return;
      }
      if (l.busy || l.autoActive) return;
      if (k === "1" || k === "2" || k === "3") {
        pickSide(SEVEN_SIDES[Number(k) - 1]);
      } else if (k === "ArrowUp" || k === "ArrowDown") {
        e.preventDefault();
        const cur = Number.isFinite(l.amount) ? l.amount : MIN_BET;
        let next: number = cur;
        if (k === "ArrowUp") next = PRESETS.find((p) => p > cur) ?? PRESETS[PRESETS.length - 1];
        else next = [...PRESETS].reverse().find((p) => p < cur) ?? PRESETS[0];
        playClick();
        setAmountStr(String(next));
      } else if (k === "h" || k === "H") {
        playClick();
        setAmountStr(String(clampBet((Number.isFinite(l.amount) ? l.amount : MIN_BET) / 2, l.balance)));
      } else if (k === "d" || k === "D") {
        playClick();
        setAmountStr(String(clampBet((Number.isFinite(l.amount) ? l.amount : MIN_BET) * 2, l.balance)));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [pickSide, stopAuto]);

  // ─── render ───────────────────────────────────────────────────────────────
  const resultText = revealed
    ? `Rolled ${revealed.dice[0]} and ${revealed.dice[1]}, total ${revealed.total}. ${
        revealed.won
          ? `You win ${fmtPKR(revealed.profit)}.`
          : `You lose ${fmtPKR(revealed.stake)}.`
      }`
    : "";

  const rollLabel = busy
    ? "Rolling…"
    : autoActive
      ? "Auto-play running"
      : "Roll dice";

  return (
    <>
      <style>{STYLES}</style>
      <GamesWrapper
        balance={balance}
        name="Lucky Seven"
        subtitle="2.35× · 5.88× · 2.35×"
        gameType="lucky-seven"
        headerTheme="royal-seven"
        isPlaying={busy}
        stopAutoPlay={stopAutoFromWrapper}
        onDepositClose={refreshBalance}
        autoPlay={autoActive}
      >
        {/* Stage */}
        <div className="relative min-h-[300px] flex-1 overflow-hidden bg-[radial-gradient(ellipse_70%_62%_at_50%_58%,rgba(217,70,239,0.28)_0%,transparent_68%),radial-gradient(circle_at_82%_15%,rgba(124,58,237,0.22),transparent_28%),linear-gradient(180deg,#15101f_0%,#09080e_100%)]">
          <div aria-hidden className="pointer-events-none absolute inset-0 opacity-25 [background-image:linear-gradient(rgba(255,255,255,.05)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,.05)_1px,transparent_1px)] [background-size:34px_34px] [mask-image:linear-gradient(to_bottom,black,transparent_72%)]" />
          <div className="absolute left-4 top-4 z-[4] rounded-lg border border-fuchsia-300/15 bg-fuchsia-300/10 px-2.5 py-1 font-bp-mono text-[9px] font-black uppercase tracking-[0.16em] text-fuchsia-200">Live dice</div>
          <div
            className={`absolute inset-0 ${shake ? "ls-shake" : ""}`}
            onAnimationEnd={() => setShake(false)}
          >
            <DicePairCanvas
              initial={INITIAL_DICE}
              onSettled={settle}
              controllerRef={controllerRef}
            />
          </div>

          {revealed?.won && (
            <div
              key={`glow-${historyId.current}`}
              className="ls-glow pointer-events-none absolute left-1/2 top-1/2 h-72 w-72 -translate-x-1/2 -translate-y-1/2 rounded-full bg-bp-win/20 blur-3xl"
              aria-hidden="true"
            />
          )}

          {/* History */}
          <ol
            aria-label="Last rolls"
            className="absolute left-4 right-3 top-12 z-[3] flex h-6 list-none items-center gap-1 overflow-hidden p-0"
          >
            {history.map((h) => (
              <li
                key={h.id}
                title={`${h.total} — ${h.won ? "win" : "loss"} (${SIDE_META[h.side].label})`}
                className={`ls-pop flex h-6 min-w-6 flex-shrink-0 items-center justify-center rounded-full border px-1 font-bp-mono text-[11px] font-bold tabular-nums ${
                  h.won
                    ? "border-bp-win/40 bg-bp-win/15 text-bp-win"
                    : "border-bp-lose/40 bg-bp-lose/15 text-bp-lose"
                }`}
              >
                {h.total}
              </li>
            ))}
          </ol>

          {/* Result banner */}
          <div className="pointer-events-none absolute inset-x-0 bottom-3 z-[3] flex h-[96px] flex-col items-center justify-end gap-1.5">
            <div role="status" aria-live="polite" aria-atomic="true" className="sr-only">
              {resultText}
            </div>
            <div aria-hidden="true" className="flex flex-col items-center gap-1.5">
              {revealed ? (
                <>
                  <div key={`total-${historyId.current}`} className="ls-pop flex items-center gap-3">
                    <DieFace value={revealed.dice[0]} size={30} />
                    <span
                      className={`min-w-[2ch] text-center font-bp-mono text-[48px] font-bold leading-none tabular-nums ${
                        revealed.won ? "text-bp-win" : "text-bp-lose"
                      }`}
                    >
                      {revealed.total}
                    </span>
                    <DieFace value={revealed.dice[1]} size={30} />
                  </div>
                  <div
                    className={`rounded-full border px-4 py-1.5 font-bp-mono text-[14px] font-bold tabular-nums ${
                      revealed.won
                        ? "border-bp-win/40 bg-bp-win/15 text-bp-win"
                        : "border-bp-lose/40 bg-bp-lose/15 text-bp-lose"
                    }`}
                  >
                    {revealed.won
                      ? `${SIDE_META[revealed.result].label} · +${fmtPKR(revealed.profit)}`
                      : `${SIDE_META[revealed.result].label} · -${fmtPKR(revealed.stake)}`}
                  </div>
                </>
              ) : (
                <>
                  <div className="font-bp-mono text-[40px] font-bold leading-none text-white/25">
                    {busy ? "…" : "?"}
                  </div>
                  <div className="text-[13px] uppercase tracking-[3px] text-white/35">
                    {busy ? "Rolling" : `Bet on ${SIDE_META[side].label}`}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Controls */}
        <div
          className="flex w-full flex-shrink-0 flex-col gap-3 overflow-y-auto bg-[linear-gradient(180deg,#17131f,#0d0c12)] px-3 py-3 sm:px-6 sm:py-5 lg:w-[420px] lg:flex-1"
          style={{ paddingBottom: "max(1.25rem, env(safe-area-inset-bottom))" }}
        >
          <Panel delay={0}>
            <PanelTitle>Your Pick</PanelTitle>
            <div className="grid grid-cols-3 gap-2" role="group" aria-label="Choose a side">
              {SEVEN_SIDES.map((s) => {
                const m = SIDE_META[s];
                const mult = sevenMultiplier(s);
                const pct = sevenWinChancePct(s);
                const selected = side === s;
                return (
                  <button
                    key={s}
                    type="button"
                    onClick={() => pickSide(s)}
                    disabled={locked}
                    aria-pressed={selected}
                    aria-label={`${m.label}, totals ${m.range}, pays ${mult.toFixed(2)} times, ${pct.toFixed(1)} percent chance`}
                    className={`relative flex min-h-[88px] flex-col items-center justify-center gap-0.5 rounded-2xl border px-1 py-2 transition-all disabled:cursor-not-allowed ${FOCUS} ${
                      selected
                        ? "border-fuchsia-400/70 bg-fuchsia-400/15 shadow-lg shadow-fuchsia-500/20"
                        : "border-white/[0.08] bg-black/25 hover:bg-black/40 disabled:opacity-60"
                    }`}
                  >
                    <span aria-hidden="true" className="absolute right-1.5 top-1 hidden font-bp-mono text-[10px] text-white/30 sm:block">
                      {m.key}
                    </span>
                    <span className={`text-[13px] font-extrabold uppercase tracking-wide ${selected ? "text-white" : m.text}`}>
                      {m.label}
                    </span>
                    <span className="font-bp-mono text-[11px] tabular-nums text-white/45">{m.range}</span>
                    <span className={`font-bp-mono text-[18px] font-bold tabular-nums ${selected ? "text-fuchsia-300" : "text-white/85"}`}>
                      {mult.toFixed(2)}×
                    </span>
                    <span className="font-bp-mono text-[11px] tabular-nums text-white/45">{pct.toFixed(1)}%</span>
                  </button>
                );
              })}
            </div>
            <div className="mt-3 flex flex-col gap-2.5">
              <ProbabilityBar picked={side} landed={revealed ? revealed.result : null} />
              <TotalStrip picked={side} landedTotal={revealed ? revealed.total : null} />
            </div>
          </Panel>

          <Panel delay={70}>
            <PanelTitle>Bet Amount</PanelTitle>
            <div className="grid grid-cols-4 gap-2">
              {PRESETS.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => {
                    playClick();
                    setAmountStr(String(p));
                  }}
                  disabled={locked}
                  aria-pressed={amount === p}
                  aria-label={`Bet ${p.toLocaleString("en-PK")}`}
                  className={`min-h-[44px] rounded-2xl border py-2 font-bp-mono text-[16px] font-bold tabular-nums transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${FOCUS} ${
                    amount === p
                      ? "border-fuchsia-400/50 bg-fuchsia-400/15 text-fuchsia-300"
                      : "border-white/[0.06] bg-black/25 text-white/75 hover:bg-black/40"
                  }`}
                >
                  {p >= 1000 ? `${p / 1000}k` : p}
                </button>
              ))}
            </div>

            <div className="mt-2.5 flex gap-2">
              <div className="relative min-w-0 flex-1">
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[12px] text-white/40">
                  Bet
                </span>
                <input
                  type="text"
                  inputMode="decimal"
                  autoComplete="off"
                  aria-label={`Bet amount, ${MIN_BET} to ${MAX_BET}`}
                  value={amountStr}
                  disabled={locked}
                  onChange={(e) => setAmountStr(e.target.value.replace(/[^\d.]/g, "").slice(0, 9))}
                  onBlur={() => setAmountStr(String(clampBet(amount, balance)))}
                  className={`min-h-[44px] w-full rounded-2xl border border-white/[0.06] bg-black/30 py-2.5 pl-11 pr-2 font-bp-mono text-[16px] font-bold tabular-nums text-white disabled:cursor-not-allowed disabled:opacity-60 ${FOCUS}`}
                />
              </div>
              {[
                { label: "½", aria: "Halve bet", fn: half },
                { label: "2×", aria: "Double bet", fn: double },
                { label: "Max", aria: "Maximum bet", fn: max },
              ].map((b) => (
                <button
                  key={b.label}
                  type="button"
                  onClick={b.fn}
                  disabled={locked}
                  aria-label={b.aria}
                  className={`min-h-[44px] min-w-[48px] rounded-2xl border border-white/[0.06] bg-black/30 px-2.5 font-bp-mono text-[15px] font-bold text-white/85 hover:bg-black/40 disabled:cursor-not-allowed disabled:opacity-60 ${FOCUS}`}
                >
                  {b.label}
                </button>
              ))}
            </div>

            <div className="mt-2.5 flex items-center justify-between rounded-2xl bg-black/25 px-3 py-2.5 font-bp-mono text-[13px] tabular-nums">
              <span className="text-white/45">Profit on win</span>
              <span className="font-bold text-bp-win">+{fmtPKR(profitOnWin)}</span>
            </div>
          </Panel>

          <div className="min-h-[20px] text-center text-[13px] leading-snug text-bp-lose" role="alert">
            {error}
          </div>

          <div className="ls-rise flex gap-2.5" style={{ animationDelay: "140ms" }}>
            <button
              type="button"
              onClick={() => void roll(false)}
              disabled={locked}
              aria-label={rollLabel}
              className={`flex min-h-[56px] flex-1 items-center justify-center gap-2 rounded-2xl bg-[linear-gradient(135deg,#d946ef,#7c3aed)] py-4 font-bp-ui text-[16px] font-black uppercase tracking-[2px] text-white shadow-lg shadow-fuchsia-500/25 transition-all hover:brightness-110 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50 ${FOCUS}`}
            >
              {busy && (
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-[#1b1305]/30 border-t-[#1b1305]" />
              )}
              <span>{busy ? "Rolling…" : autoActive ? "Auto…" : "Roll Dice"}</span>
            </button>
          </div>

          <Panel delay={200}>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[12px] uppercase tracking-[2px] text-white/45">Auto-play</span>
              <div className="flex gap-1.5" role="group" aria-label="Auto-play rounds">
                {AUTO_OPTIONS.map((n) => (
                  <button
                    key={n}
                    type="button"
                    disabled={autoActive}
                    aria-pressed={autoRounds === n}
                    aria-label={n === 0 ? "Unlimited rounds" : `${n} rounds`}
                    onClick={() => {
                      playClick();
                      setAutoRounds(n);
                    }}
                    className={`min-h-[44px] min-w-[44px] rounded-xl border px-2 font-bp-mono text-[14px] font-bold tabular-nums disabled:cursor-not-allowed disabled:opacity-50 ${FOCUS} ${
                      autoRounds === n
                        ? "border-fuchsia-400/50 bg-fuchsia-400/15 text-fuchsia-300"
                        : "border-white/[0.06] bg-black/25 text-white/70 hover:bg-black/40"
                    }`}
                  >
                    {n === 0 ? "∞" : n}
                  </button>
                ))}
              </div>
            </div>
            <button
              type="button"
              onClick={() => (autoActive ? stopAuto() : startAuto())}
              disabled={!autoActive && (busy || !amountOk)}
              aria-label={autoActive ? "Stop auto-play" : "Start auto-play"}
              className={`mt-2.5 min-h-[48px] w-full rounded-2xl border font-bp-ui text-[14px] font-black uppercase tracking-[1.5px] transition-all disabled:cursor-not-allowed disabled:opacity-40 ${FOCUS} ${
                autoActive
                  ? "border-bp-lose/50 bg-bp-lose/15 text-bp-lose"
                  : "border-white/[0.1] bg-white/[0.04] text-white/70 hover:text-white"
              }`}
            >
              <span className="tabular-nums">
                {autoActive
                  ? `Stop${autoLeft !== null ? ` · ${Number.isFinite(autoLeft) ? `${autoLeft} left` : "∞"}` : ""}`
                  : "Start Auto"}
              </span>
            </button>
          </Panel>

          <div className="ls-rise grid grid-cols-3 gap-2" style={{ animationDelay: "260ms" }}>
            {[
              { label: "Rounds", value: String(stats.rounds), cls: "text-white" },
              { label: "Wins", value: String(stats.wins), cls: "text-white" },
              {
                label: "Net result",
                value: `${stats.net > 0 ? "+" : stats.net < 0 ? "-" : ""}${Math.abs(stats.net).toLocaleString("en-PK", { maximumFractionDigits: 2 })}`,
                cls: stats.net > 0 ? "text-bp-win" : stats.net < 0 ? "text-bp-lose" : "text-white",
              },
            ].map((s) => (
              <div key={s.label} className="rounded-2xl border border-white/[0.06] bg-white/[0.03] px-2 py-2.5 text-center">
                <div className="text-[11px] uppercase tracking-wider text-white/40">{s.label}</div>
                <div className={`mt-0.5 truncate font-bp-mono text-[17px] font-bold tabular-nums ${s.cls}`}>{s.value}</div>
              </div>
            ))}
          </div>
        </div>
      </GamesWrapper>
      <DepositSheet
        includePaddingBottom={false}
        open={depositOpen}
        onClose={async () => {
          setDepositOpen(false);
          await refreshBalance();
        }}
      />
    </>
  );
}
