"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { GameToolbar } from "./GameToolbar";
import { createGameAudio } from "../lib/game-audio";
import { newRequestKey, playerPost, type CatalogueGame } from "../lib/api/player";
import { fireGameResultFx } from "./game-result-fx";
import {
  WHEEL_COUNTS,
  WHEEL_COLORS,
  WHEEL_SLOTS,
  wheelMultiplier,
  wheelSlotColor,
  wheelWinChancePct,
  type WheelColor,
  isWheelColor,
} from "../lib/games/lucky-wheel";
import { WheelCanvas, type WheelHandle } from "./lucky-wheel/wheel-canvas";
import { TickSynth } from "./lucky-wheel/wheel-audio";
import { COLOR_LABEL, SLOT_PALETTE } from "./lucky-wheel/wheel-theme";
import type { WheelPhase } from "./lucky-wheel/wheel-engine";

const MIN_BET = 10;
const MAX_BET = 20000;
const PRESETS = [100, 500, 1000, 5000] as const;
const AUTO_ROUNDS = [5, 10, 25, null] as const; // null = unlimited
const HISTORY_MAX = 20;
const AUTO_GAP_MS = 1100;
const FETCH_TIMEOUT_MS = 15000;
const SETTLE_WATCHDOG_MS = 14000;

interface BetOk {
  outcome: { slot: number; color: WheelColor; pick: WheelColor };
  multiplier: number;
  payout: number;
  profit: number;
  won: boolean;
  newBalance: number;
}

interface RoundResult {
  id: number;
  slot: number;
  color: WheelColor;
  won: boolean;
  amount: number;
  profit: number;
}

function fmtPKR(n: number) {
  return n.toLocaleString("en-PK", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function fmtSigned(n: number) {
  const s = Math.abs(n).toLocaleString("en-PK", { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  return `${n >= 0 ? "+" : "−"}${s}`;
}

function parseBet(v: unknown): BetOk | null {
  if (!v || typeof v !== "object") return null;
  const d = v as Record<string, unknown>;
  const o = d.outcome as Record<string, unknown> | undefined;
  if (!o || typeof o.slot !== "number") return null;
  if (!Number.isInteger(o.slot) || o.slot < 0 || o.slot >= 20) return null;
  if (!isWheelColor(o.color) || !isWheelColor(o.pick) || typeof d.won !== "boolean") return null;
  const newBalance = Number(d.newBalance);
  const multiplier = Number(d.multiplier);
  const payout = Number(d.payout);
  const profit = Number(d.profit);
  if (!Number.isFinite(newBalance) || !Number.isFinite(multiplier) || !Number.isFinite(payout) || !Number.isFinite(profit)) return null;
  const engineSlot = toEngineSlot(o.slot, o.color);
  return {
    outcome: {
      slot: engineSlot,
      color: o.color,
      pick: o.pick,
    },
    multiplier,
    payout,
    profit,
    won: d.won,
    newBalance,
  };
}

function toEngineSlot(serverSlot: number, color: WheelColor): number {
  if (color === "green") return 0;
  const redSlots = [1, 3, 5, 7, 9, 11, 14, 16, 18, 20, 22];
  const blackSlots = [2, 4, 6, 8, 10, 13, 15, 17, 19, 21, 23];
  if (color === "red") return redSlots[Math.floor(serverSlot / 2) - 1] ?? 1;
  return blackSlots[Math.floor((serverSlot - 1) / 2)] ?? 2;
}

const clampBet = (n: number) =>
  Math.min(MAX_BET, Math.max(MIN_BET, Math.round(n * 100) / 100));

const CARD = "flex-shrink-0 rounded-[22px] border border-violet-300/[0.09] bg-[linear-gradient(145deg,rgba(255,255,255,0.055),rgba(255,255,255,0.018))] p-2 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)] sm:p-4";
const LABEL = "mb-1 text-[10px] uppercase tracking-[2px] text-white/45 sm:mb-3 sm:text-[12px]";
const FOCUS =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0d0c12]";

export function LuckyWheelRoom({ game, token, currency, onBalance, onBack, balance: initialBalance, onDeposit }: {
  game: CatalogueGame; token: string; currency: string; onBalance: () => Promise<void>; onBack: () => void;
  balance?: string; onDeposit: () => void
}) {
  const [balance, setBalance] = useState(Number(initialBalance ?? 0));
  const [pick, setPick] = useState<WheelColor>("red");
  const [amountStr, setAmountStr] = useState("100");
  const [quick, setQuick] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<RoundResult | null>(null);
  const [history, setHistory] = useState<RoundResult[]>([]);
  const [stats, setStats] = useState({ rounds: 0, wins: 0, net: 0 });
  const [fx, setFx] = useState<"win" | "loss" | null>(null);
  const [wheelState, setWheelState] = useState<{ phase: WheelPhase; slot: number | null }>({
    phase: "idle",
    slot: null,
  });
  const [autoOn, setAutoOn] = useState(false);
  const [autoRounds, setAutoRounds] = useState<number | null>(10);
  const [autoLeft, setAutoLeft] = useState<number | null>(null);

  const amount = useMemo(() => {
    const n = parseFloat(amountStr);
    return Number.isFinite(n) ? n : 0;
  }, [amountStr]);
  const amountValid = amount >= MIN_BET && amount <= MAX_BET;

  // ── refs: stable handles for timers / listeners / async code ────────────────
  const handleRef = useRef<WheelHandle>(null);
  const synthRef = useRef<TickSynth | null>(null);
  const inFlight = useRef(false);
  const pendingRef = useRef<{ id: number; data: BetOk; amount: number } | null>(null);
  const roundIdRef = useRef(0);
  const autoOnRef = useRef(false);
  const autoLeftRef = useRef<number | null>(null);
  const autoTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const watchdog = useRef<ReturnType<typeof setTimeout> | null>(null);
  const aliveRef = useRef(true);
  const spinRef = useRef<(auto?: boolean) => Promise<void>>(async () => { });
  const audioRef = useRef<ReturnType<typeof createGameAudio> | null>(null);
  const [muted, setMuted] = useState(() => localStorage.getItem("nex11-muted") === "true");
  const live = useRef({ balance, amount, pick, quick, busy, autoOn });

  useEffect(() => {
    live.current = { balance, amount, pick, quick, busy, autoOn };
  });

  useEffect(() => {
    setBalance(Number(initialBalance ?? 0));
  }, [initialBalance]);

  function playClick() {
    audioRef.current?.action();
  }

  function toggleSound() {
    const next = !muted;
    setMuted(next);
    localStorage.setItem("nex11-muted", String(next));
    window.dispatchEvent(new Event("nex11-sound-settings"));
    if (!next) audioRef.current?.activate();
  }

  // ── audio ────────────────────────────────────────────────────────────────
  useEffect(() => {
    aliveRef.current = true;
    const synth = new TickSynth();
    synthRef.current = synth;
    audioRef.current = createGameAudio("lucky-wheel");
    return () => {
      aliveRef.current = false;
      synth.close();
      synthRef.current = null;
      audioRef.current?.dispose();
      audioRef.current = null;
      if (autoTimer.current) clearTimeout(autoTimer.current);
      if (watchdog.current) clearTimeout(watchdog.current);
      autoOnRef.current = false;
      inFlight.current = false;
    };
  }, []);

  const stopAuto = useCallback(() => {
    autoOnRef.current = false;
    autoLeftRef.current = null;
    if (autoTimer.current) {
      clearTimeout(autoTimer.current);
      autoTimer.current = null;
    }
    if (aliveRef.current) {
      setAutoOn(false);
      setAutoLeft(null);
    }
  }, []);

  // ── the wheel has physically stopped: reveal ────────────────────────────────
  const handleSettled = useCallback(
    (id: number) => {
      if (!aliveRef.current) return;
      if (watchdog.current) {
        clearTimeout(watchdog.current);
        watchdog.current = null;
      }
      const p = pendingRef.current;
      inFlight.current = false;
      setBusy(false);
      if (id < 0 || !p || p.id !== id) {
        pendingRef.current = null;
        return;
      }
      pendingRef.current = null;
      const { data } = p;
      const round: RoundResult = {
        id: p.id,
        slot: data.outcome.slot,
        color: data.outcome.color,
        won: data.won,
        amount: p.amount,
        profit: data.won ? data.profit : -p.amount,
      };
      audioRef.current?.result(data.won);
      fireGameResultFx("lucky-wheel", data.won);
      setBalance(data.newBalance);
      void onBalance().catch(() => {});
      setResult(round);
      setFx(data.won ? "win" : "loss");
      setHistory((h) => [round, ...h].slice(0, HISTORY_MAX));
      setStats((s) => ({
        rounds: s.rounds + 1,
        wins: s.wins + (data.won ? 1 : 0),
        net: s.net + round.profit,
      }));

      if (autoOnRef.current) {
        let left = autoLeftRef.current;
        if (left !== null) {
          left -= 1;
          autoLeftRef.current = left;
          setAutoLeft(left);
        }
        if (left === 0) {
          stopAuto();
        } else if (data.newBalance < p.amount) {
          stopAuto();
          setError("Auto-play stopped: not enough balance for the next round.");
        } else {
          autoTimer.current = setTimeout(() => {
            autoTimer.current = null;
            if (autoOnRef.current) void spinRef.current(true);
          }, AUTO_GAP_MS);
        }
      }
    },
    [onBalance, stopAuto],
  );

  // ── place a bet ───────────────────────────────────────────────────────────
  const spin = useCallback(
    async (fromAuto = false) => {
      if (inFlight.current || !aliveRef.current) return;
      const { balance: bal, amount: amt, pick: pk, quick: q } = live.current;

      if (!Number.isFinite(amt) || amt < MIN_BET || amt > MAX_BET) {
        stopAuto();
        setError(`Bet must be between PKR ${MIN_BET.toLocaleString()} and PKR ${MAX_BET.toLocaleString()}.`);
        return;
      }
      if (amt > bal) {
        stopAuto();
        onDeposit();
        return;
      }

      inFlight.current = true;
      if (!fromAuto) playClick();
      synthRef.current?.unlock();
      setError(null);
      setResult(null);
      setFx(null);
      setBusy(true);

      const id = ++roundIdRef.current;
      handleRef.current?.start(q);

      let timeout = 0;
      try {
        const response = Promise.race([
          playerPost<unknown>("/games/bet", token, {
            gameType: "lucky-wheel",
            amount: amt,
            choice: { pick: pk },
          }, newRequestKey()),
          new Promise<never>((_, reject) => {
            timeout = window.setTimeout(() => reject(new Error("The request timed out. Check your connection and try again.")), FETCH_TIMEOUT_MS);
          }),
        ]);
        const data = parseBet(await response);
        if (!data) throw new Error("Unexpected response from the server.");
        if (!aliveRef.current) return;
        pendingRef.current = { id, data, amount: amt };
        handleRef.current?.resolve(data.outcome.slot, id);
        // Safety net in case the canvas is unavailable and never settles.
        watchdog.current = setTimeout(() => handleSettled(id), SETTLE_WATCHDOG_MS);
      } catch (e: unknown) {
        if (!aliveRef.current) return;
        pendingRef.current = null;
        stopAuto();
        setError(
          e instanceof Error
              ? e.message
              : "Could not place the bet.",
        );
        if (handleRef.current) handleRef.current.cancel();
        else {
          inFlight.current = false;
          setBusy(false);
        }
      } finally {
        if (timeout) window.clearTimeout(timeout);
      }
    },
    [handleSettled, onDeposit, stopAuto, token],
  );

  useEffect(() => {
    spinRef.current = spin;
  }, [spin]);

  const toggleAuto = useCallback(() => {
    playClick();
    if (autoOnRef.current) {
      stopAuto();
      return;
    }
    if (inFlight.current) return;
    autoOnRef.current = true;
    autoLeftRef.current = autoRounds;
    setAutoOn(true);
    setAutoLeft(autoRounds);
    void spin(true);
  }, [autoRounds, spin, stopAuto]);

  // ── amount helpers ──────────────────────────────────────────────────────
  const locked = busy || autoOn;

  const applyAmount = useCallback((n: number) => {
    const v = clampBet(n);
    setAmountStr(String(v));
  }, []);

  const onAmountChange = (raw: string) => {
    if (/^\d{0,6}(\.\d{0,2})?$/.test(raw)) setAmountStr(raw);
  };
  const onAmountBlur = () => {
    applyAmount(amount > 0 ? amount : MIN_BET);
  };

  const maxAmount = Math.max(MIN_BET, Math.min(MAX_BET, Math.floor(balance)));

  // ── keyboard ───────────────────────────────────────────────────────────────
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      const t = e.target as HTMLElement | null;
      const tag = t?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || t?.isContentEditable) return;
      const L = live.current;
      const k = e.key;

      if (k === "Enter" || k === " ") {
        if (tag === "BUTTON" || tag === "A") return; // native activation
        e.preventDefault();
        if (!L.busy && !L.autoOn) void spinRef.current(false);
        return;
      }
      if (L.busy || L.autoOn) return;
      const colorKeys: Record<string, WheelColor> = { "1": "red", "2": "black", "3": "green" };
      if (colorKeys[k]) {
        e.preventDefault();
        playClick();
        setPick(colorKeys[k]);
      } else if (k === "ArrowUp" || k === "ArrowDown") {
        e.preventDefault();
        const cur = L.amount;
        const next =
          k === "ArrowUp"
            ? PRESETS.find((p) => p > cur) ?? PRESETS[PRESETS.length - 1]
            : [...PRESETS].reverse().find((p) => p < cur) ?? PRESETS[0];
        playClick();
        setAmountStr(String(clampBet(next)));
      } else if (k === "h" || k === "H") {
        playClick();
        setAmountStr(String(clampBet(L.amount / 2)));
      } else if (k === "d" || k === "D") {
        playClick();
        setAmountStr(String(clampBet(L.amount * 2)));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // ── derived view data ──────────────────────────────────────────────────────
  const mult = wheelMultiplier(pick);
  const profitOnWin = parseFloat((amount * mult - amount).toFixed(2));

  const lastCounts = useMemo(() => {
    const c: Record<WheelColor, number> = { red: 0, black: 0, green: 0 };
    history.forEach((h) => {
      c[h.color] += 1;
    });
    return c;
  }, [history]);
  const hotCold = useMemo(() => {
    if (history.length < 5) return null;
    const sorted = [...WHEEL_COLORS].sort((a, b) => lastCounts[b] - lastCounts[a]);
    return { hot: sorted[0], cold: sorted[sorted.length - 1] };
  }, [history.length, lastCounts]);

  const ariaLabel =
    wheelState.phase === "anticipation" || wheelState.phase === "decel"
      ? "Lucky Wheel is spinning."
      : wheelState.phase === "settled" && wheelState.slot !== null
        ? `Lucky Wheel stopped on ${wheelState.slot}, ${COLOR_LABEL[wheelSlotColor(wheelState.slot)]}.`
        : "Lucky Wheel, 24 slots: 11 red, 11 black, 2 green. Ready to spin.";

  const onWheelPhase = useCallback((phase: WheelPhase, slot: number | null) => {
    setWheelState({ phase, slot });
  }, []);
  const onWheelTick = useCallback((speed: number) => synthRef.current?.tick(speed), []);

  const spinLabel = busy ? (autoOn ? "Auto…" : "Spinning…") : "Spin";

  return (
    <>
      <style>{`
        @keyframes lw-shake{0%,100%{transform:translateX(0)}15%{transform:translateX(-7px)}35%{transform:translateX(6px)}55%{transform:translateX(-4px)}75%{transform:translateX(3px)}}
        @keyframes lw-rise{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}
        @keyframes lw-flash{0%{opacity:.95}100%{opacity:0}}
        @keyframes lw-pop{0%{transform:scale(.85);opacity:0}100%{transform:scale(1);opacity:1}}
        @media (prefers-reduced-motion:no-preference){
          .lw-shake{animation:lw-shake .5s ease-in-out}
          .lw-rise{animation:lw-rise .55s cubic-bezier(.2,.8,.2,1) both}
          .lw-pop{animation:lw-pop .35s cubic-bezier(.2,.9,.3,1.2) both}
        }
        .lw-flash{animation:lw-flash 1.2s ease-out forwards}
        .lw-nums{font-variant-numeric:tabular-nums}
      `}</style>

      <div className="lucky-wheel-room flex min-h-[calc(100dvh-56px)] flex-col bg-[#080f1d]">
        <GameToolbar game={game} token={token} muted={muted} toggleSound={toggleSound} onBack={onBack}
          wide balance={balance.toLocaleString("en-PK", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          currency={currency} onDeposit={onDeposit} />
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden lg:flex-row">
        {/* Stage */}
        <div className="lw-rise relative flex min-h-[240px] flex-1 flex-col overflow-hidden bg-[radial-gradient(circle_at_50%_42%,rgba(124,58,237,0.25),transparent_42%),radial-gradient(circle_at_82%_12%,rgba(14,165,233,0.18),transparent_28%),linear-gradient(180deg,#151321,#090a10)] sm:min-h-[350px]">
          <div aria-hidden className="pointer-events-none absolute inset-0 opacity-20 [background-image:radial-gradient(circle,rgba(255,255,255,.22)_1px,transparent_1px)] [background-size:24px_24px] [mask-image:linear-gradient(to_bottom,black,transparent_78%)]" />
          <div className="absolute left-4 top-4 z-[4] rounded-lg border border-violet-300/15 bg-violet-300/10 px-2.5 py-1 font-bp-mono text-[9px] font-black uppercase tracking-[0.16em] text-violet-200">Live wheel</div>
          <div
            aria-hidden
            className="pointer-events-none absolute left-1/2 top-[42%] h-[70%] w-[70%] -translate-x-1/2 -translate-y-1/2 rounded-full bg-violet-500/15 blur-3xl"
          />
          {fx && (
            <div
              key={result?.id ?? 0}
              aria-hidden
              className={`lw-flash pointer-events-none absolute inset-0 z-[2] ring-2 ring-inset ${fx === "win" ? "ring-bp-win/70" : "ring-bp-lose/50"
                }`}
            />
          )}

          <div
            className={`relative min-h-0 flex-1 ${fx === "loss" ? "lw-shake" : ""}`}
            onAnimationEnd={(e) => {
              if (e.animationName === "lw-shake") setFx(null);
            }}
          >
            <div className="absolute inset-x-3 bottom-1 top-3">
              <WheelCanvas
                ref={handleRef}
                ariaLabel={ariaLabel}
                onTick={onWheelTick}
                onSettled={handleSettled}
                onPhase={onWheelPhase}
              />
            </div>
          </div>

          {/* Result banner: fixed height so nothing shifts */}
          <div
            aria-live="polite"
            aria-atomic="true"
            className="relative z-[3] flex h-0 flex-shrink-0 flex-col items-center justify-center gap-1.5 overflow-hidden px-4 pb-2 sm:h-[84px] sm:overflow-visible"
          >
            {busy ? (
              <div className="lw-nums font-bp-mono text-[15px] uppercase tracking-[4px] text-white/45">
                Spinning<span className="animate-pulse">&hellip;</span>
              </div>
            ) : result ? (
              <div key={result.id} className="lw-pop flex flex-col items-center gap-1.5">
                <div className="flex items-center gap-3">
                  <span
                    className="lw-nums flex h-10 min-w-10 items-center justify-center rounded-full border-2 border-white/30 px-2 font-bp-mono text-[18px] font-bold text-white"
                    style={{
                      backgroundColor: SLOT_PALETTE[result.color].base,
                      boxShadow: `0 0 18px ${SLOT_PALETTE[result.color].glow}66`,
                    }}
                  >
                    {result.slot}
                  </span>
                  <span
                    className={`font-bp-mono text-[26px] font-bold uppercase leading-none tracking-tight ${result.won ? "text-bp-win" : "text-bp-lose"
                      }`}
                  >
                    {COLOR_LABEL[result.color]} &middot; {result.won ? "Win" : "Lose"}
                  </span>
                </div>
                <div
                  className={`lw-nums rounded-full border px-4 py-1 font-bp-mono text-[14px] font-bold ${result.won
                    ? "border-bp-win/40 bg-bp-win/15 text-bp-win"
                    : "border-bp-lose/40 bg-bp-lose/15 text-bp-lose"
                    }`}
                >
                  {result.won ? "+" : "−"}PKR {fmtPKR(Math.abs(result.profit))}
                </div>
              </div>
            ) : (
              <div className="hidden text-[13px] uppercase tracking-[3px] text-white/35 sm:block">
                Bet on {COLOR_LABEL[pick]} &middot; press Spin
              </div>
            )}
          </div>
        </div>

        {/* Controls */}
        <div
          className="flex min-h-0 w-full max-h-[65%] flex-none flex-col gap-2 overflow-y-auto bg-[linear-gradient(180deg,#17131f,#0d0c12)] px-3 py-3 sm:px-6 sm:py-4 lg:max-h-none lg:w-[440px]"
          style={{ paddingBottom: "max(1.25rem, env(safe-area-inset-bottom))" }}
        >
          {/* Colour picker */}
          <section className={`lw-rise ${CARD}`} aria-label="Pick a colour">
            <div className={LABEL}>Your Pick</div>
            <div className="grid grid-cols-3 gap-2" role="group" aria-label="Bet colour">
              {WHEEL_COLORS.map((c, i) => {
                const p = SLOT_PALETTE[c];
                const sel = pick === c;
                const m = wheelMultiplier(c);
                const chance = wheelWinChancePct(c);
                return (
                  <button
                    key={c}
                    type="button"
                    aria-pressed={sel}
                    aria-label={`Bet on ${p.label}, pays ${m.toFixed(2)} times, ${chance.toFixed(2)} percent chance. Shortcut ${i + 1}.`}
                    disabled={locked}
                    onClick={() => {
                      playClick();
                      setPick(c);
                    }}
                    className={`relative flex min-h-[52px] flex-col items-center justify-center gap-0.5 rounded-2xl border-2 px-1 py-1.5 text-white transition-all disabled:cursor-not-allowed sm:min-h-[88px] sm:py-3 ${FOCUS} ${sel
                      ? "scale-[1.03] border-white/80 shadow-[0_0_0_3px_rgba(255,255,255,0.1)]"
                      : "border-white/10 opacity-80 hover:opacity-100"
                      } ${locked && !sel ? "opacity-40" : ""}`}
                    style={{
                      background: `linear-gradient(180deg, ${p.hi} 0%, ${p.base} 55%, ${p.lo} 100%)`,
                      boxShadow: sel ? `0 6px 22px ${p.glow}55` : undefined,
                    }}
                  >
                    <span className="font-bp-ui text-[13px] font-black uppercase tracking-[2px] sm:text-[15px]">
                      {p.label}
                    </span>
                    <span className="lw-nums font-bp-mono text-[18px] font-bold leading-none sm:text-[22px]">
                      {m.toFixed(2)}&times;
                    </span>
                    <span className="lw-nums font-bp-mono text-[10px] text-white/75 sm:text-[12px]">
                      {chance.toFixed(2)}%
                    </span>
                    <span
                      aria-hidden
                      className="absolute right-1.5 top-1.5 font-bp-mono text-[10px] text-white/45"
                    >
                      {i + 1}
                    </span>
                  </button>
                );
              })}
            </div>

            <div
              role="img"
              aria-label={`Probability: ${WHEEL_COUNTS.red} red, ${WHEEL_COUNTS.black} black, ${WHEEL_COUNTS.green} green out of ${WHEEL_SLOTS} slots`}
              className="mt-1.5 flex h-2 overflow-hidden rounded-full border border-white/10 sm:mt-3 sm:h-3"
            >
              {WHEEL_COLORS.map((c) => (
                <div
                  key={c}
                  className={`transition-opacity ${pick === c ? "opacity-100" : "opacity-45"}`}
                  style={{
                    width: `${(WHEEL_COUNTS[c] / WHEEL_SLOTS) * 100}%`,
                    background: SLOT_PALETTE[c].base,
                    borderRight: c === "green" ? undefined : "1px solid rgba(0,0,0,0.5)",
                  }}
                />
              ))}
            </div>
            <div className="lw-nums mt-0.5 flex justify-between font-bp-mono text-[9px] text-white/40 sm:mt-1 sm:text-[11px]">
              <span>11 red</span>
              <span>11 black</span>
              <span>2 green</span>
            </div>
          </section>

          {/* Bet */}
          <section className={`lw-rise ${CARD}`} aria-label="Bet amount">
            <div className={LABEL}>Bet Amount</div>
            <div className="grid grid-cols-4 gap-2">
              {PRESETS.map((p) => (
                <button
                  key={p}
                  type="button"
                  aria-pressed={amount === p}
                  aria-label={`Set bet to ${p} rupees`}
                  disabled={locked}
                  onClick={() => {
                    playClick();
                    applyAmount(p);
                  }}
                  className={`lw-nums min-h-[34px] rounded-2xl border py-1 font-bp-mono text-[14px] font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-60 sm:min-h-[44px] sm:py-2 sm:text-[17px] ${FOCUS} ${amount === p
                    ? "border-violet-400/50 bg-violet-400/15 text-violet-300"
                    : "border-white/[0.06] bg-black/25 text-white/75 hover:bg-black/40"
                    }`}
                >
                  {p >= 1000 ? `${p / 1000}k` : p}
                </button>
              ))}
            </div>

            <div className="mt-2 flex gap-2 sm:mt-3">
              <div className="relative min-w-0 flex-1">
                <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[13px] text-white/40">
                  PKR
                </span>
                <input
                  type="text"
                  inputMode="decimal"
                  autoComplete="off"
                  aria-label={`Bet amount in PKR, ${MIN_BET} to ${MAX_BET}`}
                  aria-invalid={!amountValid}
                  value={amountStr}
                  onChange={(e) => onAmountChange(e.target.value)}
                  onBlur={onAmountBlur}
                  disabled={locked}
                  className={`lw-nums min-h-[36px] w-full rounded-2xl border bg-black/30 py-2 pl-14 pr-3 font-bp-mono text-[14px] font-bold text-white outline-none focus-visible:ring-2 focus-visible:ring-violet-400 disabled:cursor-not-allowed disabled:opacity-60 sm:min-h-[44px] sm:py-3 sm:text-[17px] ${amountValid ? "border-white/[0.06]" : "border-bp-lose/60"
                    }`}
                />
              </div>
              {[
                { label: "½", aria: "Halve bet", fn: () => applyAmount(amount / 2), dis: false },
                { label: "2×", aria: "Double bet", fn: () => applyAmount(amount * 2), dis: false },
                { label: "Max", aria: "Maximum bet", fn: () => applyAmount(maxAmount), dis: false },
              ].map((b) => (
                <button
                  key={b.label}
                  type="button"
                  aria-label={b.aria}
                  disabled={locked || b.dis}
                  onClick={() => {
                    playClick();
                    b.fn();
                  }}
                  className={`min-h-[36px] min-w-[42px] rounded-2xl border border-white/[0.06] bg-black/30 px-2 font-bp-mono text-[13px] font-bold text-white/85 hover:bg-black/40 disabled:cursor-not-allowed disabled:opacity-60 sm:min-h-[44px] sm:min-w-[48px] sm:px-3 sm:text-[15px] ${FOCUS}`}
                >
                  {b.label}
                </button>
              ))}
            </div>

            <div className="lw-nums mt-1.5 flex items-center justify-between font-bp-mono text-[11px] sm:mt-3 sm:text-[13px]">
              <span className="text-white/45">
                Profit on win ({mult.toFixed(2)}&times;)
              </span>
              <span className="font-bold text-bp-win">
                +PKR {fmtPKR(amountValid ? profitOnWin : 0)}
              </span>
            </div>
          </section>

          {error && (
            <div
              role="alert"
              className="rounded-2xl border border-bp-lose/30 bg-bp-lose/10 px-4 py-3 text-center text-sm text-bp-lose sm:text-[15px]"
            >
              {error}
            </div>
          )}

          {/* Actions */}
          <section className={`lw-rise ${CARD} flex flex-col gap-1.5 sm:gap-3`} aria-label="Spin controls">
            <div className="flex items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => void spin(false)}
                disabled={locked}
                aria-label="Spin the wheel. Shortcut Space or Enter."
                className={`mx-auto block min-h-[48px] w-full self-center rounded-2xl bg-[linear-gradient(135deg,#8b5cf6,#6d28d9)] py-2.5 font-bp-ui text-[14px] font-black uppercase tracking-[2px] text-white shadow-lg shadow-violet-500/25 transition-all hover:brightness-110 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50 sm:min-h-[56px] sm:w-auto sm:flex-1 sm:py-4 sm:text-[17px] ${FOCUS}`}
              >
                {busy ? (
                  <span className="flex items-center justify-center gap-2">
                    <span className="h-4 w-4 animate-spin rounded-full border-2 border-bp-bg/30 border-t-bp-bg motion-reduce:animate-none" />
                    {spinLabel}
                  </span>
                ) : autoOn ? (
                  <span className="flex items-center justify-center gap-2">
                    <span className="h-2 w-2 animate-pulse rounded-full bg-bp-bg/70" />
                    Next round&hellip;
                  </span>
                ) : (
                  "Spin"
                )}
              </button>
              <button
                type="button"
                aria-pressed={quick}
                aria-label="Quick spin"
                disabled={busy}
                onClick={() => {
                  playClick();
                  setQuick((v) => !v);
                }}
                className={`hidden min-h-[40px] min-w-[64px] rounded-3xl border px-3 font-bp-ui text-[10px] font-black uppercase tracking-[1.5px] transition-colors disabled:cursor-not-allowed disabled:opacity-50 sm:block sm:min-h-[56px] sm:min-w-[84px] sm:text-[12px] ${FOCUS} ${quick
                  ? "border-violet-400/60 bg-violet-400/20 text-violet-300"
                  : "border-white/[0.08] bg-white/[0.04] text-white/55 hover:text-white"
                  }`}
              >
                Quick
              </button>
            </div>

            <div className="flex items-center gap-2">
              <div
                role="group"
                aria-label="Auto-play rounds"
                className="grid flex-1 grid-cols-4 gap-1.5"
              >
                {AUTO_ROUNDS.map((r) => (
                  <button
                    key={String(r)}
                    type="button"
                    aria-pressed={autoRounds === r}
                    aria-label={r === null ? "Unlimited rounds" : `${r} rounds`}
                    disabled={locked}
                    onClick={() => {
                      playClick();
                      setAutoRounds(r);
                    }}
                    className={`lw-nums min-h-[34px] rounded-xl border font-bp-mono text-[12px] font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-50 sm:min-h-[44px] sm:text-[14px] ${FOCUS} ${autoRounds === r
                      ? "border-violet-400/50 bg-violet-400/15 text-violet-300"
                      : "border-white/[0.06] bg-black/25 text-white/65 hover:bg-black/40"
                      }`}
                  >
                    {r === null ? "∞" : r}
                  </button>
                ))}
              </div>
              <button
                type="button"
                aria-pressed={quick}
                aria-label="Quick spin"
                disabled={busy}
                onClick={() => {
                  playClick();
                  setQuick((v) => !v);
                }}
                className={`min-h-[34px] min-w-[58px] rounded-xl border px-2 font-bp-ui text-[9px] font-black uppercase tracking-[1px] transition-colors disabled:cursor-not-allowed disabled:opacity-50 sm:hidden ${FOCUS} ${quick
                  ? "border-violet-400/60 bg-violet-400/20 text-violet-300"
                  : "border-white/[0.08] bg-white/[0.04] text-white/55"
                  }`}
              >
                Quick
              </button>
              <button
                type="button"
                onClick={toggleAuto}
                disabled={!autoOn && (busy || !amountValid)}
                aria-label={autoOn ? "Stop auto-play" : "Start auto-play"}
                className={`lw-nums min-h-[34px] min-w-[72px] rounded-2xl border px-3 font-bp-ui text-[10px] font-black uppercase tracking-[1.5px] transition-all disabled:cursor-not-allowed disabled:opacity-40 sm:min-h-[44px] sm:min-w-[104px] sm:text-[13px] ${FOCUS} ${autoOn
                  ? "border-bp-lose/60 bg-bp-lose/15 text-bp-lose"
                  : "border-white/[0.08] bg-white/[0.04] text-white/70 hover:border-white/20 hover:text-white"
                  }`}
              >
                {autoOn ? `Stop${autoLeft !== null ? ` (${autoLeft})` : ""}` : "Auto"}
              </button>
            </div>
            <div className="hidden text-center text-[11px] text-white/30 lg:block">
              Space spin &middot; 1/2/3 colour &middot; &uarr;&darr; stake &middot; H/D &frac12;/2&times;
            </div>
          </section>

          {/* History */}
          <section className={`lw-rise ${CARD}`} aria-label="Recent results">
            <div className="mb-2 flex items-center justify-between">
              <div className="text-[12px] uppercase tracking-[2px] text-white/45">
                Last {HISTORY_MAX}
              </div>
              <div className="lw-nums font-bp-mono text-[11px] text-white/40">
                {hotCold
                  ? `Hot ${COLOR_LABEL[hotCold.hot]} · Cold ${COLOR_LABEL[hotCold.cold]}`
                  : "Play a few rounds"}
              </div>
            </div>
            <ol className="flex min-h-[32px] flex-wrap gap-1.5" aria-label="Most recent first">
              {history.length === 0 ? (
                <li className="self-center text-[12px] text-white/25">No spins yet</li>
              ) : (
                history.map((h, i) => (
                  <li
                    key={h.id}
                    title={`${COLOR_LABEL[h.color]} ${h.slot}`}
                    aria-label={`${COLOR_LABEL[h.color]} ${h.slot}, ${h.won ? "won" : "lost"}`}
                    className={`lw-nums flex h-8 w-8 items-center justify-center rounded-full border font-bp-mono text-[12px] font-bold text-white ${i === 0 ? "border-white/80 ring-2 ring-white/20" : "border-white/20"
                      }`}
                    style={{ backgroundColor: SLOT_PALETTE[h.color].base }}
                  >
                    {h.slot}
                  </li>
                ))
              )}
            </ol>

            <div className="mt-3 grid grid-cols-3 gap-2" aria-label="Colour counts, last 20">
              {WHEEL_COLORS.map((c) => (
                <div
                  key={c}
                  className="lw-nums flex items-center justify-between rounded-xl border border-white/[0.06] bg-black/25 px-2.5 py-1.5"
                >
                  <span className="flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-white/45">
                    <span
                      aria-hidden
                      className="h-2.5 w-2.5 rounded-full border border-white/30"
                      style={{ backgroundColor: SLOT_PALETTE[c].base }}
                    />
                    {COLOR_LABEL[c]}
                  </span>
                  <span className="font-bp-mono text-[14px] font-bold text-white">{lastCounts[c]}</span>
                </div>
              ))}
            </div>

            <div className="mt-3 grid grid-cols-3 gap-2">
              {[
                { l: "Rounds", v: String(stats.rounds), c: "text-white" },
                { l: "Wins", v: String(stats.wins), c: "text-white" },
                {
                  l: "Net PKR",
                  v: fmtSigned(stats.net),
                  c: stats.net > 0 ? "text-bp-win" : stats.net < 0 ? "text-bp-lose" : "text-white",
                },
              ].map((s) => (
                <div
                  key={s.l}
                  className="rounded-2xl border border-white/[0.06] bg-white/[0.03] px-2 py-2.5 text-center"
                >
                  <div className="text-[11px] uppercase tracking-wider text-white/40">{s.l}</div>
                  <div className={`lw-nums mt-1 font-bp-mono text-[17px] font-bold ${s.c}`}>{s.v}</div>
                </div>
              ))}
            </div>
          </section>
        </div>
        </div>
      </div>
    </>
  );
}

