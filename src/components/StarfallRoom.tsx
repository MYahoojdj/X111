"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Gem, Sparkles, Star } from "lucide-react";
import { GameToolbar } from "./GameToolbar";
import { createGameAudio } from "../lib/game-audio";
import { newRequestKey, playerPost, type CatalogueGame } from "../lib/api/player";
import { fireGameResultFx } from "./game-result-fx";

const MIN_BET = 10;
const MAX_BET = 20000;
type NewGameType = "starfall";

type BetResult = {
  outcome: Record<string, unknown>;
  multiplier: number;
  payout: number;
  profit: number;
  won: boolean;
  newBalance: number;
};

const PRESETS = [100, 500, 1000, 5000];

const STYLES = `
@keyframes nx-scan{0%{transform:translateY(-120%);opacity:0}12%{opacity:1}88%{opacity:1}100%{transform:translateY(520%);opacity:0}}
@keyframes nx-door{0%,100%{transform:perspective(500px) rotateY(0)}50%{transform:perspective(500px) rotateY(-8deg) scale(1.03)}}
@keyframes nx-ring{from{transform:translate(-50%,-50%) scale(.22);opacity:0}35%{opacity:.8}to{transform:translate(-50%,-50%) scale(1.45);opacity:0}}
@keyframes nx-ship{0%{transform:translate(-50%,18px) scale(.92)}70%{transform:translate(-50%,-82px) scale(.68)}100%{transform:translate(-50%,-124px) scale(.42);opacity:.15}}
@keyframes nx-star{0%,100%{transform:scale(.92) rotate(0deg)}50%{transform:scale(1.12) rotate(8deg)}}
@keyframes nx-burst{0%{transform:scale(.45);opacity:0}45%{opacity:1}100%{transform:scale(1.7);opacity:0}}
.nx-scan{animation:nx-scan 1.25s linear infinite}.nx-door{animation:nx-door .7s ease-in-out infinite}
.nx-ring{animation:nx-ring 1.25s ease-out infinite}.nx-ship{animation:nx-ship 1.35s cubic-bezier(.2,.75,.25,1) forwards}
.nx-star{animation:nx-star .8s ease-in-out infinite}.nx-burst{animation:nx-burst .75s ease-out both}
@media(prefers-reduced-motion:reduce){.nx-scan,.nx-door,.nx-ring,.nx-ship,.nx-star,.nx-burst{animation:none!important}}
`;

function money(value: number) {
  return value.toLocaleString("en-PK", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function parseBet(value: unknown): BetResult | null {
  if (!isRecord(value) || !isRecord(value.outcome) || typeof value.won !== "boolean") return null;
  const newBalance = Number(value.newBalance);
  const multiplier = Number(value.multiplier);
  const payout = Number(value.payout);
  const profit = Number(value.profit);
  if (![newBalance, multiplier, payout, profit].every(Number.isFinite)) return null;
  return {
    outcome: value.outcome,
    multiplier,
    payout,
    profit,
    won: value.won,
    newBalance,
  };
}

function useInstantRound(initialBalance: number, gameType: NewGameType, token: string, onBalance: () => Promise<void>) {
  const [balance, setBalance] = useState(initialBalance);
  const [amountText, setAmountText] = useState("100");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<BetResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const inFlight = useRef(false);
  const audio = useRef<ReturnType<typeof createGameAudio> | null>(null);
  useEffect(() => {
    audio.current = createGameAudio(gameType);
    return () => { audio.current?.dispose(); audio.current = null };
  }, [gameType]);
  useEffect(() => {
    setBalance(initialBalance);
  }, [initialBalance]);
  const amount = Number(amountText);

  const setAmount = (next: number) => {
    const cap = balance >= MIN_BET ? Math.min(MAX_BET, Math.floor(balance)) : MAX_BET;
    setAmountText(String(Math.max(MIN_BET, Math.min(cap, Math.round(next)))));
  };

  const play = useCallback(async (choice: Record<string, unknown>, revealMs = 1300) => {
    if (inFlight.current) return null;
    if (!Number.isFinite(amount) || amount < MIN_BET || amount > MAX_BET) {
      setError(`Bet must be PKR ${MIN_BET.toLocaleString("en-PK")}-${MAX_BET.toLocaleString("en-PK")}.`);
      return null;
    }
    if (amount > balance) {
      setError("Insufficient balance. Add funds from the Deposit button above.");
      return null;
    }
    inFlight.current = true;
    setBusy(true);
    setError(null);
    setResult(null);
    audio.current?.action();
    try {
      const request = playerPost<unknown>("/games/bet", token, {
        gameType,
        amount,
        choice,
      }, newRequestKey());
      const [payload] = await Promise.all([request, new Promise((resolve) => setTimeout(resolve, revealMs))]);
      const data = parseBet(payload);
      if (!data) throw new Error("Unexpected response from the game server.");
      setResult(data);
      setBalance(data.newBalance);
      audio.current?.result(data.won);
      fireGameResultFx(gameType, data.won);
      void onBalance().catch(() => {});
      return data;
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not complete the round.");
      return null;
    } finally {
      setBusy(false);
      inFlight.current = false;
    }
  }, [amount, balance, gameType, onBalance, token]);

  return { amount, amountText, balance, busy, error, result, play, setAmount, setAmountText };
}

function RoundPanel({
  amount,
  amountText,
  balance,
  busy,
  error,
  result,
  buttonLabel,
  accent,
  onPlay,
  setAmount,
  setAmountText,
  children,
}: {
  amount: number;
  amountText: string;
  balance: number;
  busy: boolean;
  error: string | null;
  result: BetResult | null;
  buttonLabel: string;
  accent: string;
  onPlay: () => void;
  setAmount: (amount: number) => void;
  setAmountText: (amount: string) => void;
  children?: ReactNode;
}) {
  return (
    <aside className="flex h-[45dvh] min-h-0 shrink-0 touch-pan-y flex-col gap-2 overflow-y-auto overscroll-contain border-t border-white/[.08] bg-[#111116] p-3 sm:h-auto sm:gap-4 sm:p-5 lg:h-full lg:w-[360px] lg:overflow-y-auto lg:border-t-0 lg:border-r lg:border-r-white/[.08]">
      {children}

      <div className="flex items-center justify-between">
        <div>
          <p className="text-[10px] font-black uppercase tracking-[.16em] text-white/40">Bet amount</p>
          <p className="mt-1 font-bp-mono text-[11px] text-white/45">Balance · PKR {money(balance)}</p>
        </div>
        <div className="flex gap-1.5">
          {PRESETS.map((preset) => (
            <button
              key={preset}
              type="button"
              disabled={busy}
              onClick={() => setAmount(preset)}
              className="rounded-lg border border-white/[.08] bg-white/[.04] px-2 py-1 font-bp-mono text-[10px] font-bold text-white/55 transition hover:bg-white/[.08] disabled:opacity-40 sm:py-1.5"
            >
              {preset >= 1000 ? `${preset / 1000}k` : preset}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-[1fr_40px_40px] gap-2 sm:grid-cols-[1fr_44px_44px]">
        <label className="flex h-10 min-w-0 items-center rounded-xl border border-white/[.1] bg-black/25 px-3 focus-within:border-white/25 sm:h-12">
          <span className="mr-2 font-bp-mono text-[10px] text-white/35">PKR</span>
          <input
            aria-label="Bet amount"
            inputMode="decimal"
            value={amountText}
            disabled={busy}
            onChange={(event) => setAmountText(event.target.value)}
            className="min-w-0 flex-1 !border-0 !rounded-none !bg-transparent !p-0 font-bp-mono text-base font-black text-white !outline-none focus-visible:!outline-none"
          />
        </label>
        <button type="button" disabled={busy} onClick={() => setAmount(amount / 2)} className="h-10 rounded-xl border border-white/[.08] bg-white/[.04] text-xs font-black text-white/60 transition hover:bg-white/[.08] disabled:opacity-40 sm:h-12">½</button>
        <button type="button" disabled={busy} onClick={() => setAmount(amount * 2)} className="h-10 rounded-xl border border-white/[.08] bg-white/[.04] text-xs font-black text-white/60 transition hover:bg-white/[.08] disabled:opacity-40 sm:h-12">2×</button>
      </div>

      {error && <p role="alert" className="rounded-xl border border-rose-400/20 bg-rose-500/10 px-3 py-2 text-xs font-semibold text-rose-200">{error}</p>}
      {result && (
        <div className={`rounded-xl border px-3 py-2.5 text-center text-xs ${result.won ? "border-emerald-300/25 bg-emerald-400/10 text-emerald-200" : "border-white/[.08] bg-white/[.035] text-white/55"}`}>
          <span className="font-black">{result.won ? `WIN +PKR ${money(result.profit)}` : `Round lost · PKR ${money(Math.abs(result.profit))}`}</span>
          {result.won && <span className="ml-2 font-bp-mono">{result.multiplier.toFixed(2)}×</span>}
        </div>
      )}
      <button type="button" disabled={busy} onClick={onPlay} style={{ background: accent }} className="sticky bottom-0 z-10 h-10 flex-none rounded-xl bg-[#111116] text-xs font-black uppercase tracking-[.12em] text-white shadow-[0_10px_24px_rgba(0,0,0,.25)] transition hover:brightness-110 active:scale-[.985] disabled:cursor-wait disabled:opacity-60 sm:static sm:h-12">
        {busy ? "Resolving…" : buttonLabel}
      </button>
    </aside>
  );
}

export function StarfallRoom({ game, token, currency, onBalance, onBack, balance: initialBalance, onDeposit }: {
  game: CatalogueGame; token: string; currency: string; onBalance: () => Promise<void>; onBack: () => void;
  balance?: string; onDeposit: () => void
}) {
  const round = useInstantRound(Number(initialBalance ?? 0), "starfall", token, onBalance);
  const [picks, setPicks] = useState<number[]>([0, 4, 8]);
  const [muted, setMuted] = useState(() => localStorage.getItem("nex11-muted") === "true");
  const draw = useMemo(
    () => Array.isArray(round.result?.outcome.draw)
      ? round.result.outcome.draw.filter((value): value is number => typeof value === "number")
      : [],
    [round.result],
  );

  function toggleSound() {
    const next = !muted;
    setMuted(next);
    localStorage.setItem("nex11-muted", String(next));
    window.dispatchEvent(new Event("nex11-sound-settings"));
  }

  function toggle(index: number) {
    if (round.busy) return;
    setPicks((current) =>
      current.includes(index)
        ? current.filter((value) => value !== index)
        : current.length < 3
          ? [...current, index]
          : [...current.slice(1), index],
    );
  }

  return (
    <>
      <style>{STYLES}</style>
      <div className="starfall-dedicated-room flex min-h-[calc(100dvh-56px)] flex-col bg-[#101116]">
        <GameToolbar game={game} token={token} muted={muted} toggleSound={toggleSound} onBack={onBack}
          wide balance={round.balance.toLocaleString("en-PK", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          currency={currency} onDeposit={onDeposit} />
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden lg:flex-row">
        <section className="relative flex min-h-[210px] min-w-0 flex-1 flex-col overflow-hidden bg-[#101116] px-4 py-2 sm:min-h-[395px] sm:px-8 sm:py-6 lg:px-12">
          <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_46%,rgba(83,105,232,.23),transparent_49%),radial-gradient(ellipse_at_88%_18%,rgba(222,75,167,.16),transparent_35%),linear-gradient(145deg,#111a35,#121326_66%,#101116)]" />
          <div aria-hidden className="pointer-events-none absolute inset-0 opacity-30 [background-image:radial-gradient(circle,rgba(209,221,255,.8)_1px,transparent_1.5px)] [background-size:38px_42px] [mask-image:radial-gradient(ellipse_at_center,black,transparent_78%)]" />

          <header className="relative z-10 flex items-start justify-between gap-2 sm:gap-4 lg:mx-auto lg:w-full lg:max-w-[760px]">
            <div>
              <p className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[.16em] text-indigo-200"><Sparkles className="h-4 w-4" /> Starfall draw</p>
              <h2 className="mt-0.5 whitespace-nowrap text-lg font-bold tracking-tight text-white sm:mt-2 sm:text-3xl">Choose three stars</h2>
              <p className="hidden mt-1.5 text-sm text-white/45 sm:block">Match two for 2.40× or all three for 12×.</p>
            </div>
            <div className="shrink-0 rounded-xl border border-white/[.09] bg-black/20 px-3 py-2 text-right sm:px-4 sm:py-2.5">
              <p className="text-[9px] font-bold uppercase tracking-[.14em] text-white/35">Selected</p>
              <p className="mt-0.5 font-bp-mono text-base font-bold text-indigo-200 sm:mt-1 sm:text-lg">{picks.length} / 3</p>
            </div>
          </header>

          <div className="relative z-10 mx-auto mt-1 grid w-full max-w-[210px] flex-1 grid-cols-3 place-content-center gap-1.5 sm:mt-7 sm:max-w-[360px] sm:gap-3 lg:my-auto lg:w-[420px] lg:max-w-[420px] lg:flex-none lg:place-content-start lg:gap-4">
            {Array.from({ length: 9 }, (_, index) => {
              const picked = picks.includes(index);
              const revealed = draw.includes(index);
              const matched = picked && revealed;
              return (
                <button
                  key={index}
                  type="button"
                  disabled={round.busy}
                  onClick={() => toggle(index)}
                  aria-label={`Star ${index + 1}`}
                  aria-pressed={picked}
                  className={`relative aspect-square rounded-xl border transition-colors duration-200 sm:rounded-3xl ${picked ? "border-indigo-200/55 bg-indigo-300/[.12]" : "border-white/[.08] bg-black/20 hover:border-indigo-200/35 hover:bg-indigo-300/[.04]"} ${round.busy && picked ? "nx-star" : ""}`}
                  style={{ boxShadow: matched ? "0 0 30px rgba(111,145,255,.38)" : undefined }}
                >
                  {picked || revealed ? (
                    <span className={`absolute left-1/2 top-1/2 h-[68%] w-[68%] -translate-x-1/2 -translate-y-1/2 ${matched ? "drop-shadow-[0_0_18px_rgba(111,145,255,.7)]" : "opacity-75"}`}>
                      <img src="/games/nex11/starfall-v2.webp" alt="" className={`h-full w-full object-contain ${matched ? "nx-star" : ""}`} style={{ filter: "hue-rotate(-55deg) saturate(1.2)" }} />
                    </span>
                  ) : (
                    <Star className="absolute left-1/2 top-1/2 h-7 w-7 -translate-x-1/2 -translate-y-1/2 text-white/25 sm:h-9 sm:w-9" strokeWidth={1.6} />
                  )}
                  <span className="absolute bottom-2 right-2.5 font-bp-mono text-[9px] text-white/30">{index + 1}</span>
                  {revealed && <span className="nx-burst pointer-events-none absolute inset-2 rounded-2xl bg-[radial-gradient(circle,rgba(255,255,255,.65),transparent_65%)]" />}
                </button>
              );
            })}
          </div>

          <div className="relative z-10 mt-auto hidden items-center justify-center gap-6 pt-5 text-[10px] font-semibold uppercase tracking-[.12em] text-white/45 sm:flex">
            <span className="flex items-center gap-2"><Gem className="h-3.5 w-3.5 text-cyan-200" /> Match 2 · 2.40×</span>
            <span className="flex items-center gap-2"><Star className="h-3.5 w-3.5 text-indigo-200" /> Match 3 · 12×</span>
          </div>
        </section>
        <RoundPanel {...round} accent="linear-gradient(135deg,#586fe8,#aa5ce0)" buttonLabel="Draw stars" onPlay={() => picks.length === 3 ? void round.play({ picks }, 1650) : undefined}>
          <div className="rounded-xl border border-white/[.08] bg-white/[.025] p-4">
            <div className="flex items-center justify-between">
              <p className="text-[10px] font-bold uppercase tracking-[.14em] text-white/40">Your selection</p>
              <span className="font-bp-mono text-sm font-bold text-indigo-200">{picks.length} / 3</span>
            </div>
            <div className="mt-3 flex gap-2">
              {picks.map((pick) => <span key={pick} className="grid h-8 w-8 place-items-center rounded-lg bg-indigo-300/[.12] text-indigo-200"><Star className="h-4 w-4" /></span>)}
              {Array.from({ length: 3 - picks.length }, (_, index) => <span key={`empty-${index}`} className="grid h-8 w-8 place-items-center rounded-lg border border-dashed border-white/[.12] text-white/20"><Star className="h-3.5 w-3.5" /></span>)}
            </div>
          </div>
          <p className="text-xs leading-5 text-white/40">Select three stars on the board. Your draw is compared against those picks.</p>
        </RoundPanel>
        </div>
      </div>
    </>
  );
}

