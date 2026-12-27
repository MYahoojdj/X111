"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { GameToolbar } from "./GameToolbar";
import { createGameAudio } from "../lib/game-audio";
import { newRequestKey, playerPost, type CatalogueGame } from "../lib/api/player";
import { fireGameResultFx } from "./game-result-fx";
import { fireGoldConfetti, fireJackpotConfetti } from "../lib/confetti";
import {
  JHANDI_PAYTABLE,
  JHANDI_SYMBOLS,
  isJhandiSymbol,
  jhandiMatchProbabilities,
  type JhandiSymbol,
} from "../lib/games/jhandi-munda";
import { JhandiDice, type JhandiDicePhase } from "./jhandi-munda/jhandi-dice";
import { JHANDI_SYMBOL_LABELS, SymbolFace } from "./jhandi-munda/symbol-faces";

const MIN_BET = 10;
const MAX_BET = 20000;
const PRESETS = [100, 500, 1000, 5000] as const;
const INITIAL_DICE: JhandiSymbol[] = [...JHANDI_SYMBOLS];
const HISTORY_LIMIT = 10;
const BET_TIMEOUT_MS = 30_000;
const MATCH_PROBABILITIES = jhandiMatchProbabilities();
const FOCUS = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0c0d11]";

const CELEBRATION_STYLE = `
@keyframes jm-big-win{0%{opacity:0;transform:translateY(10px) scale(.75)}55%{opacity:1;transform:translateY(-2px) scale(1.08)}100%{opacity:1;transform:none}}
@keyframes jm-jackpot-in{0%{opacity:0;transform:scale(.72)}45%{opacity:1;transform:scale(1.08)}70%{transform:scale(.98)}100%{opacity:1;transform:scale(1)}}
@keyframes jm-jackpot-glow{0%,100%{opacity:.55;transform:scale(.9)}50%{opacity:1;transform:scale(1.12)}}
.jm-big-win{animation:jm-big-win .55s cubic-bezier(.16,.8,.2,1) both}
.jm-jackpot-card{animation:jm-jackpot-in .78s cubic-bezier(.16,.8,.2,1) both}
.jm-jackpot-glow{animation:jm-jackpot-glow 1.1s ease-in-out infinite}
@media(prefers-reduced-motion:reduce){.jm-big-win,.jm-jackpot-card,.jm-jackpot-glow{animation:none!important}}
@keyframes jm-confetti-fall{0%{transform:translate3d(0,-10px,0) rotate(0deg);opacity:0}10%{opacity:1}100%{transform:translate3d(${Math.random() > .5 ? "-" : "+"}120px,105vh,0) rotate(720deg);opacity:0}}
`;

interface BetResponse {
  outcome: {
    dice: JhandiSymbol[];
    symbol: JhandiSymbol;
    matches: number;
    multiplier: number;
  };
  multiplier: number;
  payout: number;
  profit: number;
  won: boolean;
  newBalance: number;
}

interface RoundResult extends BetResponse {
  stake: number;
}

interface HistoryItem {
  id: number;
  symbol: JhandiSymbol;
  matches: number;
  multiplier: number;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function parseBetResponse(value: unknown): BetResponse | null {
  if (!isRecord(value) || !isRecord(value.outcome)) return null;
  const outcome = value.outcome;
  const normalize = (face: unknown): JhandiSymbol | null =>
    face === "anchor" ? "flag" : isJhandiSymbol(face) ? face : null;
  if (!Array.isArray(outcome.dice) || outcome.dice.length !== 6) return null;
  const dice = outcome.dice.map(normalize);
  const symbol = normalize(outcome.symbol);
  if (dice.some((face) => face === null) || !symbol) return null;
  if (typeof outcome.matches !== "number" || !Number.isInteger(outcome.matches) || outcome.matches < 0 || outcome.matches > 6) return null;
  if (dice.filter((face) => face === symbol).length !== outcome.matches) return null;
  const outcomeMultiplier = Number(outcome.multiplier);
  const multiplier = Number(value.multiplier);
  const payout = Number(value.payout);
  const profit = Number(value.profit);
  const newBalance = Number(value.newBalance);
  if (![outcomeMultiplier, multiplier, payout, profit, newBalance].every(Number.isFinite)) return null;
  if (outcomeMultiplier !== multiplier || typeof value.won !== "boolean") return null;
  return {
    outcome: {
      dice: dice as JhandiSymbol[],
      symbol,
      matches: outcome.matches,
      multiplier: outcomeMultiplier,
    },
    multiplier,
    payout,
    profit,
    won: value.won,
    newBalance,
  };
}

function fmtPkr(value: number): string {
  return value.toLocaleString("en-PK", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function maxBetFor(balance: number): number {
  return balance >= MIN_BET ? Math.min(MAX_BET, Math.floor(balance)) : MAX_BET;
}

function clampBet(value: number, balance: number): number {
  const safe = Number.isFinite(value) ? value : MIN_BET;
  return Math.min(maxBetFor(balance), Math.max(MIN_BET, Math.round(safe * 100) / 100));
}

function symbolPlural(symbol: JhandiSymbol, count: number): string {
  const label = JHANDI_SYMBOL_LABELS[symbol].toLowerCase();
  return count === 1 ? label : `${label}s`;
}

function resultMessage(result: RoundResult, displayedPayout: number): string {
  if (result.multiplier > 1) {
    return `${result.outcome.matches} ${symbolPlural(result.outcome.symbol, result.outcome.matches)} — you won PKR ${fmtPkr(displayedPayout)}`;
  }
  if (result.multiplier === 1) return "1 match — stake returned";
  return "No match";
}

function formatTierChance(probability: number): string {
  const percent = probability * 100;
  if (percent >= 1) return `${percent.toFixed(1)}%`;
  if (percent >= 0.1) return `${percent.toFixed(2)}%`;
  return `${percent.toFixed(3)}%`;
}

function useCountUp(value: number, animationKey: number): number {
  const [displayed, setDisplayed] = useState(value);
  useEffect(() => {
    if (value <= 0 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setDisplayed(value);
      return;
    }
    setDisplayed(0);
    const startedAt = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const progress = Math.min(1, (now - startedAt) / 700);
      const eased = 1 - (1 - progress) ** 3;
      setDisplayed(value * eased);
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [animationKey, value]);
  return displayed;
}

export function JhandiMundaDedicated({ game, token, currency, onBalance, onBack, balance: initialBalance, onDeposit }: {
  game: CatalogueGame; token: string; currency: string; onBalance: () => Promise<void>; onBack: () => void;
  balance?: string; onDeposit: () => void
}) {
  const [balance, setBalance] = useState(Number(initialBalance ?? 0));
  const [symbol, setSymbol] = useState<JhandiSymbol>("heart");
  const [amountText, setAmountText] = useState("100");
  const [phase, setPhase] = useState<JhandiDicePhase>("idle");
  const [dice, setDice] = useState<JhandiSymbol[]>(INITIAL_DICE);
  const [landingToken, setLandingToken] = useState(0);
  const [result, setResult] = useState<RoundResult | null>(null);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [showOdds, setShowOdds] = useState(false);
  const [resultToken, setResultToken] = useState(0);
  const [jackpotVisible, setJackpotVisible] = useState(false);

  const pending = useRef<{ response: BetResponse; stake: number } | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const inFlight = useRef(false);
  const unmounted = useRef(false);
  const historyId = useRef(0);
  const live = useRef({ balance, symbol, amount: Number(amountText) });
  const audio = useRef<ReturnType<typeof createGameAudio> | null>(null);
  const [muted, setMuted] = useState(() => localStorage.getItem("nex11-muted") === "true");

  const busy = phase !== "idle";
  const amount = Number(amountText);
  const amountValid = Number.isFinite(amount) && amount >= MIN_BET && amount <= MAX_BET;
  const displayedPayout = useCountUp(result?.multiplier && result.multiplier > 1 ? result.payout : 0, resultToken);

  useEffect(() => {
    live.current = { balance, symbol, amount };
  });

  useEffect(() => {
    setBalance(Number(initialBalance ?? 0));
  }, [initialBalance]);

  useEffect(() => {
    audio.current = createGameAudio("jhandi-munda");
    return () => { audio.current?.dispose(); audio.current = null };
  }, []);

  const refreshBalance = useCallback(async () => {
    try { await onBalance() } catch { /* Keep the current round visible if refresh fails. */ }
  }, [onBalance]);

  function playClick() {
    audio.current?.action();
  }

  function toggleSound() {
    const next = !muted;
    setMuted(next);
    localStorage.setItem("nex11-muted", String(next));
    window.dispatchEvent(new Event("nex11-sound-settings"));
    if (!next) audio.current?.activate();
  }

  const settle = useCallback(() => {
    const current = pending.current;
    if (!current) return;
    pending.current = null;
    const { response, stake } = current;
    if (response.multiplier > 1) {
      audio.current?.result(true);
      fireGameResultFx("jhandi-munda", true);
      if (response.outcome.matches === 6) {
        setJackpotVisible(true);
        fireJackpotConfetti();
      } else if (response.outcome.matches >= 4) {
        fireGoldConfetti();
      }
    } else if (response.multiplier !== 1) {
      audio.current?.result(false);
      fireGameResultFx("jhandi-munda", false);
    }

    setResult({ ...response, stake });
    setResultToken((token) => token + 1);
    setBalance(response.newBalance);
    setHistory((items) => [
      {
        id: ++historyId.current,
        symbol: response.outcome.symbol,
        matches: response.outcome.matches,
        multiplier: response.multiplier,
      },
      ...items,
    ].slice(0, HISTORY_LIMIT));
    setPhase("idle");
    inFlight.current = false;
  }, []);

  useEffect(() => {
    if (!jackpotVisible) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timeout = window.setTimeout(() => setJackpotVisible(false), reduced ? 1_300 : 3_400);
    return () => window.clearTimeout(timeout);
  }, [jackpotVisible]);

  const roll = useCallback(async () => {
    if (inFlight.current) return;
    const current = live.current;
    if (!Number.isFinite(current.amount) || current.amount < MIN_BET || current.amount > MAX_BET) {
      setError(`Bet must be between PKR ${MIN_BET.toLocaleString("en-PK")} and PKR ${MAX_BET.toLocaleString("en-PK")}.`);
      return;
    }
    if (current.amount > current.balance) {
      setError(null);
      onDeposit();
      return;
    }

    inFlight.current = true;
    pending.current = null;
    setError(null);
    setResult(null);
    setJackpotVisible(false);
    setPhase("rolling");
    playClick();

    const controller = new AbortController();
    abortRef.current = controller;
    // A hung request must not leave the dice rolling forever. The bet may still
    // have settled server-side, so the timeout path re-reads the balance.
    let timedOut = false;
    const timeout = window.setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, BET_TIMEOUT_MS);
    try {
      const payload = await playerPost<unknown>("/games/bet", token, {
        gameType: "jhandi-munda",
        amount: current.amount,
        choice: { symbol: current.symbol },
      }, newRequestKey());
      const parsed = parseBetResponse(payload);
      if (!parsed) throw new Error("Unexpected response from the server.");
      pending.current = { response: parsed, stake: current.amount };
      setDice(parsed.outcome.dice);
      setLandingToken((token) => token + 1);
      setPhase("landing");
    } catch (reason) {
      if (unmounted.current || (controller.signal.aborted && !timedOut)) return;
      if (timedOut) void refreshBalance();
      const message = timedOut
        ? "The server is taking too long. Check your balance before rolling again."
        : reason instanceof Error && reason.message ? reason.message : "Could not place the bet.";
      pending.current = null;
      inFlight.current = false;
      setPhase("idle");
      if (/insufficient balance/i.test(message)) {
        setError(null);
        onDeposit();
      } else {
        setError(message);
      }
    } finally {
      window.clearTimeout(timeout);
      if (abortRef.current === controller) abortRef.current = null;
    }
  }, [onDeposit, refreshBalance, token]);

  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) return;
      if (event.target instanceof HTMLElement && (event.target.isContentEditable || /INPUT|TEXTAREA|SELECT|BUTTON|A/.test(event.target.tagName))) return;
      if ((event.key === " " || event.key === "Enter") && !inFlight.current) {
        event.preventDefault();
        void roll();
      }
      const symbolIndex = Number(event.key) - 1;
      if (!inFlight.current && symbolIndex >= 0 && symbolIndex < JHANDI_SYMBOLS.length) {
        setSymbol(JHANDI_SYMBOLS[symbolIndex]);
        playClick();
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [roll]);

  useEffect(() => {
    unmounted.current = false;
    return () => {
      unmounted.current = true;
      abortRef.current?.abort();
    };
  }, []);

  const chooseSymbol = (next: JhandiSymbol) => {
    if (busy) return;
    playClick();
    setSymbol(next);
  };
  const setAmount = (next: number) => setAmountText(String(clampBet(next, balance)));
  const activePaytableMatch = result?.outcome.matches ?? null;
  const resultTone = result?.multiplier === 1 ? "neutral" : result?.won ? "win" : "loss";

  return (
    <>
      <style>{CELEBRATION_STYLE}</style>
      <div className="jhandi-munda-dedicated flex min-h-[calc(100dvh-56px)] flex-col bg-[#0c0d11] text-white">
        <GameToolbar game={game} token={token} muted={muted} toggleSound={toggleSound} onBack={onBack}
          wide balance={balance.toLocaleString("en-PK", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          currency={currency} onDeposit={onDeposit} />
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="mx-auto flex w-full max-w-[600px] shrink-0 flex-col gap-2 px-3 pt-2 sm:px-5 sm:pt-3">
            <section className="relative overflow-hidden rounded-[20px] border border-[#f6d27a]/25 [@media(max-height:640px)]:py-2 bg-[radial-gradient(circle_at_50%_40%,#174735_0%,#0c241b_48%,#080b0a_100%)] px-3 py-3 [@media(min-height:860px)]:py-5 shadow-[inset_0_0_0_1px_rgba(246,210,122,.08),0_16px_45px_rgba(0,0,0,.35)]">
              <div aria-hidden="true" className="pointer-events-none absolute inset-0 opacity-25 [background-image:radial-gradient(rgba(255,255,255,.16)_1px,transparent_1px)] [background-size:7px_7px]" />
              <div className="relative flex justify-center">
                <JhandiDice
                  dice={dice}
                  selectedSymbol={result?.outcome.symbol ?? symbol}
                  phase={phase}
                  landingToken={landingToken}
                  highlightMatches={result !== null}
                  onSettled={settle}
                />
              </div>
            </section>

            <section aria-label="Paytable" className="rounded-2xl border border-white/[0.07] bg-[#141419] p-1">
              <div className="grid grid-cols-6 gap-1">
                {JHANDI_PAYTABLE.slice(1).map((multiplier, index) => {
                  const matches = index + 1;
                  const active = activePaytableMatch === matches;
                  const neutral = active && multiplier === 1;
                  return (
                    <div
                      key={matches}
                      className={`rounded-lg border px-0.5 py-0.5 text-center transition-colors sm:rounded-xl sm:px-1 sm:py-1 ${active
                        ? neutral
                          ? "border-white/30 bg-white/10 text-white"
                          : "border-[#f6d27a]/70 bg-[#f6d27a]/15 text-[#f6d27a] shadow-[0_0_18px_rgba(246,210,122,.18)]"
                        : "border-white/[0.06] bg-black/20 text-white/55"}`}
                    >
                      <div className="text-[7px] font-bold uppercase tracking-tight sm:text-[9px] sm:tracking-wide">{matches} match{matches === 1 ? "" : "es"}</div>
                      <div className="mt-0.5 font-bp-mono text-[11px] font-extrabold sm:text-[13px]">{multiplier}×</div>
                    </div>
                  );
                })}
              </div>
              <button
                type="button"
                aria-expanded={showOdds}
                onClick={() => { playClick(); setShowOdds((open) => !open); }}
                className={`mt-1 min-h-7 w-full [@media(max-height:640px)]:hidden rounded-lg border border-white/[0.06] bg-black/20 text-[9px] font-bold uppercase tracking-[1.2px] text-white/45 transition hover:text-white/75 sm:min-h-8 sm:rounded-xl sm:text-[10px] sm:tracking-[1.8px] ${FOCUS}`}
              >
                {showOdds ? "Hide true odds" : "Show true odds"}
              </button>
              {showOdds && (
                <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 rounded-xl border border-white/[0.05] bg-black/20 px-3 py-2 font-bp-mono text-[10px] text-white/55">
                  {MATCH_PROBABILITIES.slice(1).map((probability, index) => (
                    <div key={index + 1} className="flex justify-between gap-2">
                      <span>{index + 1} match{index === 0 ? "" : "es"}</span>
                      <span className="font-bold text-white/75">{formatTierChance(probability)}</span>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <div role="status" aria-live="polite" className={`flex min-h-[40px] flex-col justify-center rounded-2xl border px-3 py-1.5 text-center text-[13px] font-bold ${result
              ? resultTone === "win"
                ? "border-[#f6d27a]/40 bg-[#f6d27a]/10 text-[#f6d27a]"
                : resultTone === "neutral"
                  ? "border-white/15 bg-white/[0.06] text-white/75"
                  : "border-white/[0.06] bg-[#141419] text-white/40"
              : "border-white/[0.06] bg-[#141419] text-white/35"}`}
            >
              {result?.outcome.matches && result.outcome.matches >= 4 ? (
                <div className="jm-big-win mb-1 text-[11px] font-extrabold uppercase tracking-[3px] text-[#fff0aa]">
                  {result.outcome.matches === 6 ? "Jackpot" : "Big Win"}
                </div>
              ) : null}
              {result ? resultMessage(result, displayedPayout) : busy ? "The dice are rolling…" : "Pick a symbol and roll all six dice"}
            </div>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain [-webkit-overflow-scrolling:touch]">
          <div className="mx-auto flex w-full max-w-[600px] flex-col gap-2 px-3 pb-3 pt-2 sm:px-5">

            {history.length > 0 && (
              <ol aria-label="Last 10 results" className="flex min-h-9 list-none gap-1.5 overflow-x-auto p-0 pb-1">
                {history.map((item) => (
                  <li
                    key={item.id}
                    title={`${JHANDI_SYMBOL_LABELS[item.symbol]}: ${item.matches} matches, ${item.multiplier}×`}
                    className={`flex min-w-[48px] items-center justify-center gap-1 rounded-xl border px-2 py-1.5 ${item.multiplier > 1
                      ? "border-[#f6d27a]/35 bg-[#f6d27a]/10 text-[#f6d27a]"
                      : item.multiplier === 1
                        ? "border-white/15 bg-white/[0.06] text-white/65"
                        : "border-white/[0.06] bg-black/20 text-white/35"}`}
                  >
                    <SymbolFace symbol={item.symbol} className="h-4 w-4" surface="dark" />
                    <span className="font-bp-mono text-[12px] font-extrabold">{item.matches}</span>
                  </li>
                ))}
              </ol>
            )}

            <section className="rounded-[16px] border border-white/[0.07] bg-[#141419] p-1.5 sm:rounded-[20px] sm:p-2.5">
              <h2 className="mb-1 text-[9px] font-bold uppercase tracking-[1.5px] text-white/45 sm:mb-1.5 sm:text-[10px] sm:tracking-[2px]">Choose your symbol</h2>
              <div className="grid grid-cols-3 gap-1" role="group" aria-label="Choose one symbol">
                {JHANDI_SYMBOLS.map((item, index) => {
                  const selected = symbol === item;
                  return (
                    <button
                      key={item}
                      type="button"
                      disabled={busy}
                      aria-pressed={selected}
                      aria-label={`${JHANDI_SYMBOL_LABELS[item]}, shortcut ${index + 1}`}
                      onClick={() => chooseSymbol(item)}
                      className={`relative flex min-h-[46px] [@media(min-height:860px)]:min-h-[72px] flex-col items-center justify-center rounded-xl border transition-all disabled:cursor-not-allowed disabled:opacity-55 sm:min-h-[56px] sm:rounded-2xl ${FOCUS} ${selected
                        ? "-translate-y-0.5 border-violet-400 bg-violet-500/15 shadow-[0_8px_24px_rgba(124,58,237,.2),0_0_0_1px_rgba(139,92,246,.28)]"
                        : "border-white/[0.07] bg-black/20 hover:border-white/15 hover:bg-white/[0.04]"}`}
                    >
                      <span className="absolute right-2 top-1.5 font-bp-mono text-[9px] text-white/20">{index + 1}</span>
                      <SymbolFace symbol={item} className="h-5 w-5 [@media(min-height:860px)]:h-9 [@media(min-height:860px)]:w-9 sm:h-7 sm:w-7" surface="dark" />
                      <span className={`text-[10px] font-extrabold sm:text-[12px] ${selected ? "text-violet-200" : "text-white/65"}`}>{JHANDI_SYMBOL_LABELS[item]}</span>
                    </button>
                  );
                })}
              </div>
            </section>

            <section className="rounded-[16px] border border-white/[0.07] bg-[#141419] p-1.5 sm:rounded-[20px] sm:p-2.5">
              <h2 className="mb-1 text-[9px] font-bold uppercase tracking-[1.5px] text-white/45 sm:mb-1.5 sm:text-[10px] sm:tracking-[2px]">Bet amount</h2>
              <div className="grid grid-cols-4 gap-1.5 sm:gap-2">
                {PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    disabled={busy}
                    aria-pressed={amount === preset}
                    onClick={() => { playClick(); setAmountText(String(preset)); }}
                    className={`min-h-8 rounded-lg border font-bp-mono text-[12px] font-extrabold disabled:opacity-50 sm:min-h-9 sm:rounded-xl sm:text-[13px] ${FOCUS} ${amount === preset
                      ? "border-violet-400/60 bg-violet-500/15 text-violet-200"
                      : "border-white/[0.07] bg-black/20 text-white/65"}`}
                  >
                    {preset >= 1000 ? `${preset / 1000}k` : preset}
                  </button>
                ))}
              </div>
              <div className="mt-1 flex gap-1 sm:mt-1.5 sm:gap-1.5">
                <div className="relative min-w-0 flex-1">
                  <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[11px] text-white/35">PKR</span>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={amountText}
                    disabled={busy}
                    aria-label={`Bet amount, minimum ${MIN_BET}, maximum ${MAX_BET}`}
                    onChange={(event) => setAmountText(event.target.value.replace(/[^\d.]/g, "").slice(0, 9))}
                    onBlur={() => setAmount(Number(amountText))}
                    className={`min-h-9 w-full rounded-lg border border-white/[0.07] bg-black/25 py-1 pl-11 pr-2 font-bp-mono text-[14px] font-extrabold text-white disabled:opacity-50 sm:min-h-10 sm:rounded-xl sm:py-1.5 sm:text-[15px] ${FOCUS}`}
                  />
                </div>
                {[
                  { label: "½", title: "Halve bet", action: () => setAmount((Number.isFinite(amount) ? amount : MIN_BET) / 2) },
                  { label: "2×", title: "Double bet", action: () => setAmount((Number.isFinite(amount) ? amount : MIN_BET) * 2) },
                  { label: "Max", title: "Maximum bet", action: () => setAmount(maxBetFor(balance)) },
                ].map((control) => (
                  <button
                    key={control.label}
                    type="button"
                    title={control.title}
                    aria-label={control.title}
                    disabled={busy}
                    onClick={() => { playClick(); control.action(); }}
                    className={`min-h-9 min-w-9 rounded-lg border border-white/[0.07] bg-black/25 px-2 font-bp-mono text-[12px] font-extrabold text-white/70 disabled:opacity-50 sm:min-h-10 sm:min-w-10 sm:rounded-xl sm:text-[13px] ${FOCUS}`}
                  >
                    {control.label}
                  </button>
                ))}
              </div>
            </section>

            {error && <div className="text-center text-[12px] text-red-400" role="alert">{error}</div>}

            <button
              type="button"
              disabled={busy || !amountValid}
              onClick={() => void roll()}
              className={`sticky bottom-0 min-h-[44px] rounded-xl bg-[linear-gradient(135deg,#8b5cf6,#7c3aed)] px-5 py-2.5 text-[14px] font-extrabold uppercase tracking-[2px] text-white shadow-[0_12px_32px_rgba(124,58,237,.32)] transition hover:brightness-110 active:scale-[.99] disabled:cursor-not-allowed disabled:opacity-45 sm:min-h-[52px] sm:rounded-2xl sm:py-3 sm:text-[16px] sm:tracking-[3px] ${FOCUS}`}
            >
              {busy ? "Rolling…" : result ? "Repeat Bet" : "Roll"}
            </button>
          </div>
          </div>
        </div>
      </div>
      {jackpotVisible && (
        <div className="fixed inset-0 z-[145] grid place-items-center overflow-hidden bg-black/72 px-5 backdrop-blur-sm" role="status" aria-live="assertive">
          <div aria-hidden="true" className="jm-jackpot-glow absolute h-[min(84vw,520px)] w-[min(84vw,520px)] rounded-full bg-[radial-gradient(circle,rgba(246,210,122,.38),rgba(200,146,46,.12)_45%,transparent_72%)]" />
          <div className="jm-jackpot-card relative rounded-[32px] border border-[#f6d27a]/65 bg-[radial-gradient(circle_at_50%_0%,#4b3716,#171006_72%)] px-8 py-9 text-center shadow-[0_0_80px_rgba(246,210,122,.4),inset_0_1px_0_rgba(255,255,255,.22)]">
            <div className="text-[12px] font-extrabold uppercase tracking-[5px] text-[#f6d27a]/75">Six symbols aligned</div>
            <div className="mt-3 bg-[linear-gradient(180deg,#fff8d5,#f6d27a_48%,#c8922e)] bg-clip-text text-[clamp(42px,12vw,76px)] font-extrabold leading-none text-transparent drop-shadow-[0_4px_18px_rgba(246,210,122,.45)]">JACKPOT</div>
            <div className="mt-2 font-bp-mono text-[30px] font-extrabold text-white">50×</div>
          </div>
        </div>
      )}
    </>
  );
}
