"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check, Clipboard, Loader2, Minus, Plus, ShieldCheck } from "lucide-react";

import { fireGameResultFx } from "@/components/games/game-result-fx";
import GamesWrapper from "@/components/games/games-wrapper";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { useToast } from "@/components/ui/toast-provider";
import { fireGoldConfetti } from "@/lib/confetti";
import { MAX_BET, MIN_BET } from "@/lib/finance-limits";
import {
  COLOUR_MODES,
  isColourMode,
  isColourSelection,
  type ColourMode,
  type ColourSelection,
  type DrawColour,
} from "@/lib/games/colour-prediction";
import { hapticLoss, hapticTap, hapticWin } from "@/lib/haptics";
import { getSoundSettings, onSoundSettingsChange } from "@/lib/sound-settings";

const AMOUNT_PRESETS = [10, 100, 1_000, 10_000] as const;
const QUANTITIES = [1, 5, 10, 20, 50, 100] as const;
const MODE_LABEL: Record<ColourMode, string> = { "1m": "1 Min", "3m": "3 Min", "5m": "5 Min" };
const FOCUS = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0c0d11]";
const BET_TIMEOUT_MS = 30_000;

type CurrentPeriod = {
  periodNumber: string;
  startsAt: string;
  endsAt: string;
  locksAt: string;
  seedHash: string;
};

type RecentResult = {
  periodNumber: string;
  number: number;
  colours: DrawColour[];
  big: boolean;
  seed: string;
  seedHash: string;
  settledAt: string | null;
};

type ColourBet = {
  id: string;
  amount: number;
  choice: { selection: ColourSelection; mode: ColourMode; periodNumber: string };
  payout: number;
  profit: number;
  status: string;
  createdAt: string;
};

type ColourState = {
  current: CurrentPeriod;
  recent: RecentResult[];
  myOpenBets: ColourBet[];
  myRecentBets: ColourBet[];
};

type Verification = { hashMatches: boolean; derivedNumber: number; resultMatches: boolean };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function parseBet(value: unknown): ColourBet | null {
  if (!isRecord(value) || !isRecord(value.choice)) return null;
  const choice = value.choice;
  if (typeof value.id !== "string" || typeof value.amount !== "number" || typeof value.payout !== "number"
    || typeof value.profit !== "number" || typeof value.status !== "string" || typeof value.createdAt !== "string"
    || !isColourSelection(choice.selection) || !isColourMode(choice.mode) || typeof choice.periodNumber !== "string") return null;
  return {
    id: value.id,
    amount: value.amount,
    choice: { selection: choice.selection, mode: choice.mode, periodNumber: choice.periodNumber },
    payout: value.payout,
    profit: value.profit,
    status: value.status,
    createdAt: value.createdAt,
  };
}

function parseState(value: unknown): ColourState | null {
  if (!isRecord(value) || !isRecord(value.current) || !Array.isArray(value.recent)
    || !Array.isArray(value.myOpenBets) || !Array.isArray(value.myRecentBets)) return null;
  const current = value.current;
  if (typeof current.periodNumber !== "string" || typeof current.startsAt !== "string"
    || typeof current.endsAt !== "string" || typeof current.locksAt !== "string"
    || typeof current.seedHash !== "string") return null;
  const recent: RecentResult[] = [];
  for (const item of value.recent) {
    if (!isRecord(item) || typeof item.periodNumber !== "string" || typeof item.number !== "number"
      || !Number.isInteger(item.number) || item.number < 0 || item.number > 9 || !Array.isArray(item.colours)
      || !item.colours.every((colour) => colour === "green" || colour === "red" || colour === "violet")
      || typeof item.big !== "boolean" || typeof item.seed !== "string" || typeof item.seedHash !== "string"
      || (item.settledAt !== null && typeof item.settledAt !== "string")) return null;
    recent.push({
      periodNumber: item.periodNumber,
      number: item.number,
      colours: [...item.colours],
      big: item.big,
      seed: item.seed,
      seedHash: item.seedHash,
      settledAt: item.settledAt,
    });
  }
  const open = value.myOpenBets.map(parseBet);
  const settled = value.myRecentBets.map(parseBet);
  if (open.some((item) => item === null) || settled.some((item) => item === null)) return null;
  return {
    current: {
      periodNumber: current.periodNumber,
      startsAt: current.startsAt,
      endsAt: current.endsAt,
      locksAt: current.locksAt,
      seedHash: current.seedHash,
    },
    recent,
    myOpenBets: open.filter((item): item is ColourBet => item !== null),
    myRecentBets: settled.filter((item): item is ColourBet => item !== null),
  };
}

function fmtPkr(value: number): string {
  return value.toLocaleString("en-PK", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function selectionLabel(selection: ColourSelection): string {
  if (/^\d$/.test(selection)) return `Number ${selection}`;
  return selection[0].toUpperCase() + selection.slice(1);
}

function selectionMaxMultiplier(selection: ColourSelection): number {
  if (selection === "green" || selection === "red") return 2;
  if (selection === "violet") return 4.5;
  if (selection === "big" || selection === "small") return 1.96;
  return 9;
}

function colourDotClass(colour: DrawColour): string {
  if (colour === "green") return "bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,.7)]";
  if (colour === "red") return "bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,.7)]";
  return "bg-violet-500 shadow-[0_0_8px_rgba(139,92,246,.7)]";
}

function numberBackground(number: number): string {
  if (number === 0) return "linear-gradient(135deg,#ef4444 0 50%,#8b5cf6 50% 100%)";
  if (number === 5) return "linear-gradient(135deg,#10b981 0 50%,#8b5cf6 50% 100%)";
  return number % 2 === 0
    ? "linear-gradient(145deg,#fb7185,#be123c)"
    : "linear-gradient(145deg,#34d399,#047857)";
}

function formatCountdown(ms: number): string {
  const seconds = Math.max(0, Math.ceil(ms / 1_000));
  return `${Math.floor(seconds / 60).toString().padStart(2, "0")}:${(seconds % 60).toString().padStart(2, "0")}`;
}

async function verifyResult(result: RecentResult, mode: ColourMode): Promise<Verification> {
  const encoder = new TextEncoder();
  const seedBytes = encoder.encode(result.seed);
  const hash = await crypto.subtle.digest("SHA-256", seedBytes);
  const hashHex = Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, "0")).join("");
  const key = await crypto.subtle.importKey("raw", seedBytes, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const baseMessage = `${mode}:${result.periodNumber}`;
  let derivedNumber = -1;
  for (let block = 0; derivedNumber < 0; block += 1) {
    const message = block === 0 ? baseMessage : `${baseMessage}:retry:${block}`;
    const signature = await crypto.subtle.sign("HMAC", key, encoder.encode(message));
    const view = new DataView(signature);
    for (let offset = 0; offset < view.byteLength; offset += 4) {
      const candidate = view.getUint32(offset);
      if (candidate < 0xfffffffa) { derivedNumber = candidate % 10; break; }
    }
  }
  return { hashMatches: hashHex === result.seedHash, derivedNumber, resultMatches: derivedNumber === result.number };
}

function playAudio(audio: HTMLAudioElement | null) {
  if (!audio || audio.volume <= 0) return;
  audio.currentTime = 0;
  audio.play().catch(() => undefined);
}

export function ColourPredictionGame({ initialBalance }: { initialBalance: number }) {
  const { toast } = useToast();
  const [mode, setMode] = useState<ColourMode>("1m");
  const [state, setState] = useState<ColourState | null>(null);
  const [balance, setBalance] = useState(initialBalance);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [remainingMs, setRemainingMs] = useState(0);
  const [serverOffsetMs, setServerOffsetMs] = useState(0);
  const [selection, setSelection] = useState<ColourSelection | null>(null);
  const [betSheetOpen, setBetSheetOpen] = useState(false);
  const [amount, setAmount] = useState(100);
  const [quantity, setQuantity] = useState(1);
  const [betting, setBetting] = useState(false);
  const [betError, setBetError] = useState<string | null>(null);
  const [historyTab, setHistoryTab] = useState<"history" | "bets">("history");
  const [verifyOpen, setVerifyOpen] = useState(false);
  const [verifyTarget, setVerifyTarget] = useState<RecentResult | null>(null);
  const [verification, setVerification] = useState<Verification | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [revealed, setRevealed] = useState<RecentResult | null>(null);
  const [pendingRevealPeriod, setPendingRevealPeriod] = useState<string | null>(null);

  const stateRef = useRef<ColourState | null>(null);
  const modeRef = useRef<ColourMode>(mode);
  const visibleRef = useRef(true);
  const requestRef = useRef(false);
  const retryKeyRef = useRef<string | null>(null);
  const retryPeriodRef = useRef<string | null>(null);
  const lastTickRef = useRef<number | null>(null);

  // A retry key may only replay the exact bet it was minted for. If the player
  // edits the bet after a network error, the server would otherwise return the
  // original bet as a "replay" and silently ignore the new one.
  useEffect(() => {
    retryKeyRef.current = null;
    retryPeriodRef.current = null;
  }, [mode, selection, amount, quantity]);
  const endedPeriodsRef = useRef(new Set<string>());
  const revealTokenRef = useRef(0);
  const unmountedRef = useRef(false);
  const tickAudio = useRef<HTMLAudioElement | null>(null);
  const winAudio = useRef<HTMLAudioElement | null>(null);
  const lossAudio = useRef<HTMLAudioElement | null>(null);

  useEffect(() => { stateRef.current = state; }, [state]);

  useEffect(() => {
    const settings = getSoundSettings();
    const tick = new Audio("/sounds/button-click.mp3");
    const win = new Audio("/sounds/win.mp3");
    const loss = new Audio("/sounds/loss.mp3");
    tick.volume = settings.sfx * 0.55;
    win.volume = settings.sfx;
    loss.volume = settings.sfx;
    tickAudio.current = tick;
    winAudio.current = win;
    lossAudio.current = loss;
    const unsubscribe = onSoundSettingsChange((next) => {
      tick.volume = next.sfx * 0.55;
      win.volume = next.sfx;
      loss.volume = next.sfx;
    });
    return () => { unsubscribe(); tick.pause(); win.pause(); loss.pause(); };
  }, []);

  const refreshBalance = useCallback(async () => {
    try {
      const response = await fetch("/api/wallet/summary", { cache: "no-store" });
      const payload: unknown = await response.json();
      if (response.ok && isRecord(payload) && typeof payload.balance === "number" && !unmountedRef.current) {
        setBalance(payload.balance);
      }
    } catch {
      // The next successful bet or wallet refresh will reconcile the balance.
    }
  }, []);

  const loadState = useCallback(async (force = false): Promise<ColourState | null> => {
    if (requestRef.current && !force) return null;
    requestRef.current = true;
    const startedAt = Date.now();
    try {
      const response = await fetch(`/api/games/colour-prediction/state?mode=${mode}`, { cache: "no-store" });
      const receivedAt = Date.now();
      const serverDate = response.headers.get("date");
      if (serverDate) {
        const serverMs = Date.parse(serverDate);
        if (Number.isFinite(serverMs)) setServerOffsetMs(serverMs + (receivedAt - startedAt) / 2 - receivedAt);
      }
      const payload: unknown = await response.json();
      if (!response.ok) {
        const message = isRecord(payload) && typeof payload.error === "string" ? payload.error : "Unable to load the game.";
        throw new Error(message);
      }
      const parsed = parseState(payload);
      if (!parsed) throw new Error("Unexpected game state received.");
      if (modeRef.current !== mode) return null;
      if (!unmountedRef.current) {
        const previous = stateRef.current;
        if (previous && previous.current.periodNumber !== parsed.current.periodNumber
          && !endedPeriodsRef.current.has(previous.current.periodNumber)) {
          setPendingRevealPeriod(previous.current.periodNumber);
        }
        stateRef.current = parsed;
        setState(parsed);
        setError(null);
        setLoading(false);
      }
      return parsed;
    } catch (reason) {
      if (!unmountedRef.current) {
        setError(reason instanceof Error ? reason.message : "Unable to load the game.");
        setLoading(false);
      }
      return null;
    } finally {
      requestRef.current = false;
    }
  }, [mode]);

  useEffect(() => {
    modeRef.current = mode;
    setLoading(true);
    setState(null);
    stateRef.current = null;
    endedPeriodsRef.current.clear();
    revealTokenRef.current += 1;
    lastTickRef.current = null;
    setPendingRevealPeriod(null);
    void loadState(true);
  }, [loadState, mode]);

  useEffect(() => {
    const onVisibility = () => {
      visibleRef.current = document.visibilityState === "visible";
      if (visibleRef.current) void loadState();
    };
    document.addEventListener("visibilitychange", onVisibility);
    const interval = window.setInterval(() => {
      if (visibleRef.current) void loadState();
    }, 5_000);
    return () => { document.removeEventListener("visibilitychange", onVisibility); window.clearInterval(interval); };
  }, [loadState]);

  useEffect(() => {
    if (!state) return;
    let frame = 0;
    let previous = -1;
    const update = () => {
      const value = Math.max(0, Date.parse(state.current.endsAt) - (Date.now() + serverOffsetMs));
      const wholeSecond = Math.ceil(value / 1_000);
      if (wholeSecond !== previous) {
        previous = wholeSecond;
        setRemainingMs(value);
      }
      frame = requestAnimationFrame(update);
    };
    frame = requestAnimationFrame(update);
    return () => cancelAnimationFrame(frame);
  }, [serverOffsetMs, state]);

  const closedSeconds = state
    ? Math.max(0, Math.ceil((Date.parse(state.current.endsAt) - (Date.now() + serverOffsetMs)) / 1_000))
    : 0;
  const bettingClosed = !!state && Date.now() + serverOffsetMs >= Date.parse(state.current.locksAt);

  useEffect(() => {
    if (!bettingClosed || closedSeconds < 1 || closedSeconds > 5 || lastTickRef.current === closedSeconds) return;
    lastTickRef.current = closedSeconds;
    playAudio(tickAudio.current);
    hapticTap();
  }, [bettingClosed, closedSeconds]);

  useEffect(() => {
    if (!state || remainingMs > 0 || endedPeriodsRef.current.has(state.current.periodNumber)) return;
    setPendingRevealPeriod(state.current.periodNumber);
  }, [remainingMs, state]);

  useEffect(() => {
    if (!pendingRevealPeriod || endedPeriodsRef.current.has(pendingRevealPeriod)) return;
    const periodNumber = pendingRevealPeriod;
    endedPeriodsRef.current.add(periodNumber);
    const token = ++revealTokenRef.current;
    const settle = async () => {
      let attempt = 0;
      while (attempt < 15) {
        if (attempt > 0) await new Promise((resolve) => window.setTimeout(resolve, 1_000));
        if (token !== revealTokenRef.current) return;
        if (!visibleRef.current) {
          await new Promise((resolve) => window.setTimeout(resolve, 500));
          continue;
        }
        attempt += 1;
        const next = await loadState(true);
        const result = next?.recent.find((item) => item.periodNumber === periodNumber);
        if (!next || !result) continue;
        setRevealed(result);
        window.setTimeout(() => setRevealed((shown) => shown?.periodNumber === periodNumber ? null : shown), 2_200);
        const periodBets = next.myRecentBets.filter((bet) => bet.choice.periodNumber === periodNumber);
        if (periodBets.length > 0) {
          const payout = periodBets.reduce((sum, bet) => sum + bet.payout, 0);
          if (payout > 0) {
            const bigWin = periodBets.some((bet) => bet.payout > 0
              && (bet.choice.selection === "violet" || /^\d$/.test(bet.choice.selection)));
            playAudio(winAudio.current);
            hapticWin();
            fireGameResultFx("colour-prediction", true);
            if (bigWin) fireGoldConfetti();
            toast(`${bigWin ? "BIG WIN · " : ""}+${fmtPkr(payout)}`, "success", { description: `Period ${periodNumber}` });
          } else {
            playAudio(lossAudio.current);
            hapticLoss();
            toast("Better luck next round", "info", { description: `Result: ${result.number}` });
          }
        }
        await refreshBalance();
        setPendingRevealPeriod(null);
        return;
      }
      toast("Result is still settling", "info", { description: "History will update automatically." });
      setPendingRevealPeriod(null);
    };
    void settle();
  }, [loadState, pendingRevealPeriod, refreshBalance, toast]);

  useEffect(() => {
    // Reset on (re)mount: React's dev double-mount would otherwise leave this
    // true and every state update after the first fetch would be dropped.
    unmountedRef.current = false;
    return () => {
      unmountedRef.current = true;
      revealTokenRef.current += 1;
    };
  }, []);

  const openBet = (next: ColourSelection) => {
    if (bettingClosed || betting) return;
    hapticTap();
    setSelection(next);
    setBetError(null);
    setQuantity(1);
    retryKeyRef.current = null;
    retryPeriodRef.current = null;
    setBetSheetOpen(true);
  };

  const total = Math.round(amount * quantity * 100) / 100;
  const totalValid = Number.isFinite(total) && total >= MIN_BET && total <= MAX_BET;
  const canAfford = total <= balance;
  const potentialWin = selection ? total * selectionMaxMultiplier(selection) : 0;

  const placeBet = async () => {
    if (!selection || betting || bettingClosed) return;
    if (!totalValid) {
      setBetError(`Total must be between ${MIN_BET.toLocaleString("en-PK")} and ${MAX_BET.toLocaleString("en-PK")}.`);
      return;
    }
    if (!canAfford) { setBetError("Insufficient balance."); return; }
    setBetting(true);
    setBetError(null);
    hapticTap();
    const idempotencyKey = retryKeyRef.current ?? crypto.randomUUID();
    const periodNumber = retryPeriodRef.current ?? stateRef.current?.current.periodNumber;
    retryKeyRef.current = idempotencyKey;
    retryPeriodRef.current = periodNumber ?? null;
    const controller = new AbortController();
    let timedOut = false;
    const timeout = window.setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, BET_TIMEOUT_MS);
    try {
      const response = await fetch("/api/games/colour-prediction/bet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode, selection, amount: total, idempotencyKey, periodNumber }),
        signal: controller.signal,
      });
      const payload: unknown = await response.json();
      if (!response.ok) {
        if (response.status < 500) {
          retryKeyRef.current = null;
          retryPeriodRef.current = null;
        }
        const message = isRecord(payload) && typeof payload.error === "string" ? payload.error : "Unable to place bet.";
        throw new Error(message);
      }
      if (!isRecord(payload) || typeof payload.newBalance !== "number") throw new Error("Unexpected bet response.");
      retryKeyRef.current = null;
      retryPeriodRef.current = null;
      setBalance(payload.newBalance);
      setBetSheetOpen(false);
      toast(payload.replayed === true ? "Bet confirmed" : "Bet placed", "success", {
        description: `${selectionLabel(selection)} · ${fmtPkr(total)}`,
      });
      await loadState(true);
    } catch (reason) {
      if (timedOut) {
        setBetError("Still confirming… tap Retry to check");
        void Promise.all([loadState(true), refreshBalance()]);
      } else {
        setBetError(reason instanceof Error ? reason.message : "Network error. Retry to confirm this bet.");
      }
    } finally {
      window.clearTimeout(timeout);
      setBetting(false);
    }
  };

  const showVerification = (result: RecentResult) => {
    setVerifyTarget(result);
    setVerification(null);
    setVerifyOpen(true);
    setVerifying(true);
    void verifyResult(result, mode)
      .then((value) => setVerification(value))
      .catch(() => setVerification(null))
      .finally(() => setVerifying(false));
  };

  const copyHash = async () => {
    if (!state) return;
    try {
      await navigator.clipboard.writeText(state.current.seedHash);
      toast("Seed hash copied", "success");
    } catch {
      toast("Could not copy the seed hash", "error");
    }
  };

  const allBets = useMemo(() => state ? [...state.myOpenBets, ...state.myRecentBets]
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)) : [], [state]);
  const trend = useMemo(() => {
    const results = state?.recent.slice(0, 20) ?? [];
    return {
      results,
      big: results.filter((item) => item.big).length,
      small: results.filter((item) => !item.big).length,
      green: results.filter((item) => item.colours.includes("green")).length,
      red: results.filter((item) => item.colours.includes("red")).length,
      violet: results.filter((item) => item.colours.includes("violet")).length,
    };
  }, [state]);

  return (
    <GamesWrapper
      balance={balance}
      name="Colour Prediction"
      subtitle="Shared rounds · up to 9×"
      gameType="colour-prediction"
      headerTheme="neon-spectrum"
      isPlaying={betting}
      onDepositClose={refreshBalance}
      layout="responsive"
    >
      <style>{`
        @keyframes cp-ball-spin{0%{transform:rotate(-480deg) scale(.35);filter:blur(8px)}65%{transform:rotate(22deg) scale(1.16);filter:blur(0)}100%{transform:rotate(0) scale(1)}}
        @keyframes cp-burst{0%{opacity:.9;transform:scale(.2)}100%{opacity:0;transform:scale(2.8)}}
        .cp-result-ball{animation:cp-ball-spin 1.15s cubic-bezier(.16,.8,.2,1) both}
        .cp-result-burst{animation:cp-burst 1.3s ease-out both}
        @media(prefers-reduced-motion:reduce){.cp-result-ball,.cp-result-burst{animation:none!important}}
      `}</style>
      <div className="flex h-full min-h-0 flex-col bg-[#0c0d11] text-white">
        <div className="mx-auto flex w-full max-w-[600px] shrink-0 flex-col gap-2 px-3 pt-2 sm:px-5 sm:pt-3">
          <div className="grid grid-cols-3 gap-1.5 rounded-2xl border border-white/[0.07] bg-[#141419] p-1">
            {COLOUR_MODES.map((item) => (
              <button key={item} type="button" onClick={() => { hapticTap(); setMode(item); }}
                className={`min-h-9 rounded-xl text-[12px] font-extrabold transition ${FOCUS} ${mode === item ? "bg-gradient-to-b from-violet-500 to-violet-700 text-white shadow-[0_8px_22px_rgba(124,58,237,.35)]" : "text-white/45 hover:bg-white/[0.05]"}`}>
                {MODE_LABEL[item]}
              </button>
            ))}
          </div>

          <section className="relative overflow-hidden rounded-[20px] border border-violet-400/20 bg-[radial-gradient(circle_at_85%_15%,rgba(124,58,237,.24),transparent_36%),linear-gradient(145deg,#191522,#111116)] p-3 [@media(min-height:860px)]:p-4 shadow-[0_18px_55px_rgba(0,0,0,.32)]">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-[9px] font-black uppercase tracking-[.22em] text-white/35">Period</p>
                <p className="mt-1 font-bp-mono text-[14px] font-extrabold text-white/85">{state?.current.periodNumber ?? "—"}</p>
              </div>
              <div className="text-right">
                <p className="text-[9px] font-black uppercase tracking-[.22em] text-violet-300/65">Draw in</p>
                <p className={`mt-1 font-bp-mono text-[30px] font-black leading-none tracking-tight ${bettingClosed ? "text-rose-400" : "text-white"}`}>
                  {state ? formatCountdown(remainingMs) : "--:--"}
                </p>
              </div>
            </div>
            <button type="button" onClick={() => void copyHash()} disabled={!state}
              className={`mt-2 flex w-full items-center justify-between gap-3 rounded-xl border border-white/[0.07] bg-black/20 px-3 py-1.5 text-left [@media(max-height:640px)]:hidden ${FOCUS}`}>
              <span className="min-w-0">
                <span className="block text-[8px] font-black uppercase tracking-[.2em] text-white/25">Committed seed hash</span>
                <span className="mt-0.5 block truncate font-bp-mono text-[10px] text-violet-200/70">{state ? `${state.current.seedHash.slice(0, 18)}…${state.current.seedHash.slice(-10)}` : "Loading commitment…"}</span>
              </span>
              <Clipboard className="h-4 w-4 shrink-0 text-white/35" />
            </button>
          </section>

          <section aria-label="Last 20 result trends" className="rounded-2xl border border-white/[0.07] bg-[#141419] px-3 py-2">
            <div className="flex min-h-6 items-center gap-1.5 overflow-x-auto" style={{ scrollbarWidth: "none" }}>
              {trend.results.length ? trend.results.map((item) => (
                <span
                  key={item.periodNumber}
                  title={`${item.number} · ${item.big ? "Big" : "Small"}`}
                  className="grid h-6 w-6 shrink-0 place-items-center rounded-full border border-white/15 font-bp-mono text-[8px] font-black text-white shadow-[0_3px_9px_rgba(0,0,0,.35)]"
                  style={{ background: numberBackground(item.number) }}
                >
                  {item.number}
                </span>
              )) : <span className="text-[10px] text-white/25">Waiting for settled results…</span>}
            </div>
            <div className="mt-1.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t border-white/[0.05] pt-1.5 font-bp-mono text-[9px] text-white/40 [@media(max-height:700px)]:hidden">
              <span>Big {trend.big} · Small {trend.small}</span>
              <span><span className="text-emerald-400">Green {trend.green}</span> · <span className="text-rose-400">Red {trend.red}</span> · <span className="text-violet-400">Violet {trend.violet}</span></span>
            </div>
          </section>

          {error && <button type="button" onClick={() => void loadState(true)} className="rounded-2xl border border-rose-400/20 bg-rose-500/10 px-4 py-2 text-[12px] font-bold text-rose-200">{error} · Tap to retry</button>}
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain [-webkit-overflow-scrolling:touch]">
        <div className="mx-auto flex w-full max-w-[600px] flex-col gap-2 px-3 pb-3 pt-2 sm:px-5">
          <section className="relative rounded-[20px] border border-white/[0.07] bg-[#141419] p-2.5">
            <div className="grid grid-cols-3 gap-1.5">
              {(["green", "violet", "red"] as const).map((colour) => (
                <button key={colour} type="button" disabled={bettingClosed || loading} onClick={() => openBet(colour)}
                  className={`min-h-12 rounded-2xl border text-[13px] font-black shadow-lg transition active:scale-[.98] disabled:opacity-40 ${FOCUS} ${colour === "green" ? "border-emerald-300/25 bg-gradient-to-br from-emerald-400 to-emerald-700" : colour === "red" ? "border-rose-300/25 bg-gradient-to-br from-rose-400 to-rose-700" : "border-violet-300/25 bg-gradient-to-br from-violet-400 to-violet-700"}`}>
                  <span className="block">{selectionLabel(colour)}</span>
                  <span className="mt-0.5 block font-bp-mono text-[10px] text-white/70">{colour === "violet" ? "4.5×" : "2×"}</span>
                </button>
              ))}
            </div>
            <div className="mt-2 grid grid-cols-5 gap-1.5 px-1">
              {Array.from({ length: 10 }, (_, number) => (
                <button key={number} type="button" disabled={bettingClosed || loading} onClick={() => openBet(String(number) as ColourSelection)}
                  className={`mx-auto aspect-square w-full max-w-[56px] [@media(max-height:700px)]:max-w-[46px] rounded-full border border-white/20 text-center shadow-[inset_0_1px_0_rgba(255,255,255,.25),0_7px_18px_rgba(0,0,0,.3)] transition active:scale-95 disabled:opacity-40 ${FOCUS}`}
                  style={{ background: numberBackground(number) }}>
                  <span className="block text-[16px] font-black leading-none">{number}</span>
                  <span className="mt-0.5 block font-bp-mono text-[8px] font-bold text-white/75">9×</span>
                </button>
              ))}
            </div>
            <div className="mt-2 grid grid-cols-2 gap-1.5">
              {(["big", "small"] as const).map((size) => (
                <button key={size} type="button" disabled={bettingClosed || loading} onClick={() => openBet(size)}
                  className={`min-h-10 rounded-full border border-violet-300/15 bg-gradient-to-b from-[#282130] to-[#19151e] text-[13px] font-black text-violet-100 transition active:scale-[.98] disabled:opacity-40 ${FOCUS}`}>
                  {selectionLabel(size)} <span className="ml-1 font-bp-mono text-[10px] text-violet-300/70">1.96×</span>
                </button>
              ))}
            </div>
            {bettingClosed && (
              <div className="absolute inset-0 z-10 grid place-items-center rounded-[20px] bg-[#09090d]/88 backdrop-blur-sm">
                <div className="text-center">
                  <p className="text-[11px] font-black uppercase tracking-[.24em] text-rose-300">Betting closed</p>
                  <p className="mt-2 font-bp-mono text-[56px] font-black leading-none text-white">{closedSeconds > 0 ? closedSeconds : "•"}</p>
                  <p className="mt-2 text-[10px] text-white/35">Preparing the shared result</p>
                </div>
              </div>
            )}
          </section>

          {revealed && (
            <section className="relative overflow-hidden rounded-[24px] border border-violet-300/25 bg-[#15111d] px-5 py-6 text-center">
              <div className="cp-result-burst absolute left-1/2 top-1/2 h-28 w-28 -translate-x-1/2 -translate-y-1/2 rounded-full border-4 border-violet-400/70" />
              <div className="cp-result-ball relative mx-auto grid h-24 w-24 place-items-center rounded-full border-2 border-white/30 text-[42px] font-black shadow-[0_0_45px_rgba(139,92,246,.4)]" style={{ background: numberBackground(revealed.number) }}>{revealed.number}</div>
              <p className="relative mt-3 text-[11px] font-black uppercase tracking-[.22em] text-white/45">{revealed.big ? "Big" : "Small"} · {revealed.colours.join(" + ")}</p>
            </section>
          )}

          <section className="overflow-hidden rounded-[24px] border border-white/[0.07] bg-[#141419]">
            <div className="grid grid-cols-2 border-b border-white/[0.06] p-1.5">
              <button type="button" onClick={() => setHistoryTab("history")} className={`min-h-10 rounded-xl text-[11px] font-extrabold ${historyTab === "history" ? "bg-violet-600 text-white" : "text-white/40"}`}>Game history</button>
              <button type="button" onClick={() => setHistoryTab("bets")} className={`min-h-10 rounded-xl text-[11px] font-extrabold ${historyTab === "bets" ? "bg-violet-600 text-white" : "text-white/40"}`}>My bets</button>
            </div>
            <div className="max-h-[300px] divide-y divide-white/[0.05] overflow-y-auto">
              {historyTab === "history" ? (
                state?.recent.length ? state.recent.map((item) => (
                  <div key={item.periodNumber} className="flex items-center justify-between gap-3 px-4 py-3">
                    <div className="min-w-0">
                      <p className="truncate font-bp-mono text-[10px] text-white/35">{item.periodNumber}</p>
                      <div className="mt-1 flex items-center gap-1.5 text-[11px] font-bold text-white/65">
                        <span>{item.big ? "Big" : "Small"}</span>
                        {item.colours.map((colour) => <span key={colour} className={`h-2 w-2 rounded-full ${colourDotClass(colour)}`} />)}
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="grid h-10 w-10 place-items-center rounded-full border border-white/15 text-[18px] font-black shadow-lg" style={{ background: numberBackground(item.number) }}>{item.number}</span>
                      <button type="button" onClick={() => showVerification(item)} className="min-h-9 rounded-full border border-violet-400/20 bg-violet-500/10 px-3 text-[10px] font-black text-violet-200">Verify</button>
                    </div>
                  </div>
                )) : <Empty label={loading ? "Loading results…" : "No settled periods yet"} />
              ) : (
                allBets.length ? allBets.map((bet) => (
                  <div key={bet.id} className="flex items-center justify-between gap-3 px-4 py-3">
                    <div className="min-w-0">
                      <p className="text-[12px] font-extrabold text-white/80">{selectionLabel(bet.choice.selection)}</p>
                      <p className="mt-1 truncate font-bp-mono text-[9px] text-white/30">{bet.choice.periodNumber}</p>
                    </div>
                    <div className="text-right">
                      <p className="font-bp-mono text-[11px] font-bold text-white/65">{fmtPkr(bet.amount)}</p>
                      {bet.status === "placed" ? (
                        <span className="mt-1 inline-flex rounded-full border border-amber-300/20 bg-amber-400/10 px-2 py-0.5 text-[8px] font-black uppercase tracking-wider text-amber-300">Pending</span>
                      ) : (() => {
                        const result = state?.recent.find((item) => item.periodNumber === bet.choice.periodNumber);
                        return <p className={`mt-1 text-[9px] font-black uppercase tracking-wider ${bet.status === "won" ? "text-[#f6d27a]" : "text-white/30"}`}>
                          {result ? `Result ${result.number}` : bet.status}{bet.payout > 0 ? ` · ${fmtPkr(bet.payout)}` : " · 0.00"}
                        </p>;
                      })()}
                    </div>
                  </div>
                )) : <Empty label={loading ? "Loading bets…" : "No bets in this mode"} />
              )}
            </div>
          </section>
        </div>
        </div>
      </div>

      <BottomSheet open={betSheetOpen} onClose={() => { if (!betting) setBetSheetOpen(false); }} title="Place bet">
        <div className="space-y-5 p-5 text-white">
          {selection && (
            <div className="flex items-center justify-between rounded-2xl border border-violet-300/15 bg-violet-500/10 px-4 py-3">
              <span className="text-[13px] font-black">{selectionLabel(selection)}</span>
              <span className="font-bp-mono text-[12px] font-black text-violet-200">Up to {selectionMaxMultiplier(selection)}×</span>
            </div>
          )}
          <div>
            <p className="mb-2 text-[9px] font-black uppercase tracking-[.2em] text-white/35">Amount</p>
            <div className="grid grid-cols-4 gap-2">
              {AMOUNT_PRESETS.map((preset) => <button key={preset} type="button" disabled={betting} onClick={() => { setAmount(preset); hapticTap(); }} className={`min-h-11 rounded-xl border text-[11px] font-black ${amount === preset ? "border-violet-400 bg-violet-600 text-white" : "border-white/[0.08] bg-white/[0.04] text-white/55"}`}>{preset >= 1_000 ? `${preset / 1_000}k` : preset}</button>)}
            </div>
          </div>
          <div>
            <div className="mb-2 flex items-center justify-between"><p className="text-[9px] font-black uppercase tracking-[.2em] text-white/35">Quantity</p><span className="font-bp-mono text-[12px] text-white/70">×{quantity}</span></div>
            <div className="flex items-center gap-2">
              <button type="button" aria-label="Decrease quantity" disabled={betting || quantity <= 1} onClick={() => setQuantity((value) => Math.max(1, value - 1))} className="grid h-11 w-12 place-items-center rounded-xl border border-white/[0.08] bg-white/[0.04] disabled:opacity-30"><Minus className="h-4 w-4" /></button>
              <div className="grid h-11 flex-1 place-items-center rounded-xl bg-black/25 font-bp-mono text-[16px] font-black">{quantity}</div>
              <button type="button" aria-label="Increase quantity" disabled={betting || quantity >= 100} onClick={() => setQuantity((value) => Math.min(100, value + 1))} className="grid h-11 w-12 place-items-center rounded-xl border border-white/[0.08] bg-white/[0.04] disabled:opacity-30"><Plus className="h-4 w-4" /></button>
            </div>
            <div className="mt-2 grid grid-cols-6 gap-1.5">{QUANTITIES.map((value) => <button key={value} type="button" disabled={betting} onClick={() => setQuantity(value)} className={`min-h-9 rounded-lg text-[9px] font-black ${quantity === value ? "bg-violet-600 text-white" : "bg-white/[0.05] text-white/40"}`}>×{value}</button>)}</div>
          </div>
          <div className="rounded-2xl border border-[#f6d27a]/15 bg-[#f6d27a]/[0.06] p-4">
            <div className="flex justify-between text-[11px] text-white/45"><span>Total</span><span className="font-bp-mono font-black text-white">{fmtPkr(total)}</span></div>
            <div className="mt-2 flex justify-between text-[11px] text-white/45"><span>Potential return</span><span className="font-bp-mono font-black text-[#f6d27a]">{fmtPkr(potentialWin)}</span></div>
            <div className="mt-2 flex justify-between text-[10px] text-white/25"><span>Balance</span><span>{fmtPkr(balance)}</span></div>
          </div>
          {bettingClosed && (
            <p role="status" className="rounded-xl border border-amber-300/20 bg-amber-400/10 px-3 py-2 text-center text-[11px] font-bold text-amber-200">
              Betting closed · next period in {closedSeconds}s
            </p>
          )}
          {betError && <p className="rounded-xl border border-rose-400/20 bg-rose-500/10 px-3 py-2 text-[11px] text-rose-200">{betError}{retryKeyRef.current ? " Retrying will safely reuse the same request key." : ""}</p>}
          <button type="button" disabled={betting || bettingClosed || !totalValid || !canAfford} onClick={() => void placeBet()} className="flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-b from-violet-500 to-violet-700 text-[13px] font-black uppercase tracking-wider shadow-[0_12px_30px_rgba(124,58,237,.35)] disabled:opacity-40">
            {betting && <Loader2 className="h-4 w-4 animate-spin" />}{betting ? "Placing bet…" : retryKeyRef.current ? "Retry" : "Place bet"}
          </button>
        </div>
      </BottomSheet>

      <BottomSheet open={verifyOpen} onClose={() => setVerifyOpen(false)} title="Verify result">
        <div className="space-y-4 p-5 text-white">
          {verifyTarget && <>
            <div className="flex items-center gap-3 rounded-2xl border border-violet-300/15 bg-violet-500/10 p-4"><ShieldCheck className="h-7 w-7 text-violet-300" /><div><p className="text-[11px] font-black">Period {verifyTarget.periodNumber}</p><p className="mt-1 text-[10px] text-white/40">Published result: {verifyTarget.number}</p></div></div>
            <div><p className="text-[9px] font-black uppercase tracking-[.18em] text-white/30">Server seed</p><p className="mt-1 break-all rounded-xl bg-black/25 p-3 font-bp-mono text-[10px] text-white/65">{verifyTarget.seed}</p></div>
            <div><p className="text-[9px] font-black uppercase tracking-[.18em] text-white/30">Seed hash</p><p className="mt-1 break-all rounded-xl bg-black/25 p-3 font-bp-mono text-[10px] text-white/65">{verifyTarget.seedHash}</p></div>
            <div><p className="text-[9px] font-black uppercase tracking-[.18em] text-white/30">Formula</p><p className="mt-1 rounded-xl bg-black/25 p-3 font-bp-mono text-[10px] text-violet-200">HMAC-SHA256(seed, &quot;{mode}:{verifyTarget.periodNumber}&quot;)</p></div>
            <div className="rounded-2xl border border-white/[0.07] bg-white/[0.03] p-4">
              {verifying ? <div className="flex items-center gap-2 text-[11px] text-white/40"><Loader2 className="h-4 w-4 animate-spin" />Checking with Web Crypto…</div> : verification ? <div className="space-y-2 text-[11px]"><p className="flex items-center gap-2"><Check className={`h-4 w-4 ${verification.hashMatches ? "text-emerald-400" : "text-rose-400"}`} />SHA-256 seed hash {verification.hashMatches ? "matches" : "does not match"}</p><p className="flex items-center gap-2"><Check className={`h-4 w-4 ${verification.resultMatches ? "text-emerald-400" : "text-rose-400"}`} />Derived number {verification.derivedNumber} {verification.resultMatches ? "matches" : "does not match"}</p></div> : <p className="text-[11px] text-rose-300">Verification could not be completed.</p>}
            </div>
          </>}
        </div>
      </BottomSheet>
    </GamesWrapper>
  );
}

function Empty({ label }: { label: string }) {
  return <div className="px-4 py-10 text-center text-[11px] text-white/25">{label}</div>;
}
