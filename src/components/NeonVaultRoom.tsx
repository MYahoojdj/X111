"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { LockKeyhole } from "lucide-react";
import { GameToolbar } from "./GameToolbar";
import { createGameAudio } from "../lib/game-audio";
import { newRequestKey, playerPost, type CatalogueGame } from "../lib/api/player";
import { fireGameResultFx } from "./game-result-fx";

const MIN_BET = 10;
const MAX_BET = 20000;
type NewGameType = "neon-vault";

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
    <aside className="flex shrink-0 flex-col gap-2 border-t border-white/[.08] bg-[#111116] p-3 sm:gap-4 sm:p-5 lg:h-full lg:w-[360px] lg:overflow-y-auto lg:border-t-0 lg:border-r lg:border-r-white/[.08]">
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
      <button type="button" disabled={busy} onClick={onPlay} style={{ background: accent }} className="sticky bottom-0 z-10 h-10 rounded-xl bg-[#111116] text-xs font-black uppercase tracking-[.12em] text-white shadow-[0_10px_24px_rgba(0,0,0,.25)] transition hover:brightness-110 active:scale-[.985] disabled:cursor-wait disabled:opacity-60 sm:static sm:h-12">
        {busy ? "Resolving…" : buttonLabel}
      </button>
    </aside>
  );
}

const VAULT_COLORS = ["#bda675", "#c4ae7c", "#ad986d", "#ccb988", "#a89167"];

export function NeonVaultRoom({ game, token, currency, onBalance, onBack, balance: initialBalance, onDeposit }: {
  game: CatalogueGame; token: string; currency: string; onBalance: () => Promise<void>; onBack: () => void;
  balance?: string; onDeposit: () => void
}) {
  const round = useInstantRound(Number(initialBalance ?? 0), "neon-vault", token, onBalance);
  const [vault, setVault] = useState(2);
  const [muted, setMuted] = useState(() => localStorage.getItem("nex11-muted") === "true");
  const opened = typeof round.result?.outcome.opened === "number" ? round.result.outcome.opened : null;

  function toggleSound() {
    const next = !muted;
    setMuted(next);
    localStorage.setItem("nex11-muted", String(next));
    window.dispatchEvent(new Event("nex11-sound-settings"));
  }

  return (
    <>
      <style>{STYLES}</style>
      <div className="neon-vault-room flex min-h-[calc(100dvh-56px)] flex-col bg-[#101116]">
        <GameToolbar game={game} token={token} muted={muted} toggleSound={toggleSound} onBack={onBack}
          wide balance={round.balance.toLocaleString("en-PK", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          currency={currency} onDeposit={onDeposit} />
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden lg:flex-row">
        <section className="relative flex min-h-[300px] min-w-0 flex-1 flex-col overflow-hidden bg-[#101116] px-4 py-4 sm:min-h-[350px] sm:px-8 sm:py-6 lg:px-12">
          <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_48%,rgba(230,169,69,.2),transparent_43%),radial-gradient(ellipse_at_90%_10%,rgba(132,79,31,.13),transparent_34%),linear-gradient(135deg,#211a11,#111116_68%)]" />
          <div aria-hidden className="pointer-events-none absolute inset-0 opacity-[.09] [background-image:linear-gradient(rgba(255,255,255,.12)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,.12)_1px,transparent_1px)] [background-size:42px_42px] [mask-image:radial-gradient(ellipse_at_center,black,transparent_78%)]" />
          <div aria-hidden className="pointer-events-none absolute left-1/2 top-[54%] h-[min(76vh,680px)] w-[min(78vw,740px)] -translate-x-1/2 -translate-y-1/2 opacity-40 drop-shadow-[0_24px_70px_rgba(236,177,72,.25)]">
            <img src="/games/nex11/neon-vault-v2.webp" alt="" className="h-full w-full object-contain" />
          </div>

          <header className="relative z-10 mx-auto w-full max-w-4xl text-center">
            <p className="inline-flex items-center gap-2 rounded-full border border-amber-100/10 bg-amber-50/[.04] px-3 py-1.5 text-[10px] font-bold uppercase tracking-[.16em] text-amber-100/70">
              <LockKeyhole className="h-3.5 w-3.5" /> Five chambers · one core
            </p>
            <h2 className="mt-2 text-xl font-bold tracking-tight text-white sm:mt-4 sm:text-3xl">Choose a vault</h2>
            <p className="mt-1 text-xs text-white/45 sm:mt-2 sm:text-sm">Pick one chamber. A successful find pays 4.90×.</p>
          </header>

          <div className="relative z-10 mx-auto mt-5 grid w-full max-w-5xl grid-cols-5 gap-1.5 sm:mt-12 sm:gap-4">
            {VAULT_COLORS.map((color, index) => {
              const isOpen = opened === index;
              const selected = vault === index;
              return (
                <button
                  key={color}
                  type="button"
                  disabled={round.busy}
                  onClick={() => { setVault(index); }}
                  aria-label={`Vault ${index + 1}`}
                  aria-pressed={selected}
                  className={`group relative z-10 flex h-24 flex-col items-center justify-center gap-2 overflow-hidden rounded-2xl border bg-[#17181d]/90 backdrop-blur-sm transition sm:h-40 sm:gap-4 sm:rounded-3xl ${selected ? "border-amber-100/45 bg-[#1c1b1b]/95 shadow-[0_12px_32px_rgba(0,0,0,.24)]" : "border-white/[.08] hover:border-white/20"} ${round.busy && selected ? "nx-door" : ""}`}
                >
                  <span className="grid h-9 w-9 place-items-center rounded-xl border border-white/[.08] bg-black/20 transition group-hover:border-white/20 sm:h-14 sm:w-14 sm:rounded-2xl" style={{ color }}>
                    <LockKeyhole className="h-4 w-4 sm:h-6 sm:w-6" strokeWidth={1.7} />
                  </span>
                  <span className="font-bp-mono text-sm font-semibold tracking-[.12em] text-white/75">0{index + 1}</span>
                  {isOpen && <span className="nx-burst pointer-events-none absolute inset-0 rounded-2xl" style={{ background: `radial-gradient(circle,${round.result?.won ? "#fbbf24" : color} 0%,transparent 70%)` }} />}
                </button>
              );
            })}
          </div>

          {round.busy && <div className="nx-scan pointer-events-none absolute inset-x-0 top-0 z-20 h-24 bg-gradient-to-b from-transparent via-amber-100/15 to-transparent" />}
        </section>
        <RoundPanel {...round} accent="linear-gradient(135deg,#b49a63,#8a7040)" buttonLabel="Open vault" onPlay={() => void round.play({ vault }, 1450)}>
          <div className="rounded-xl border border-white/[.08] bg-white/[.025] p-4">
            <p className="text-[10px] font-bold uppercase tracking-[.14em] text-white/40">Selected chamber</p>
            <div className="mt-2 flex items-center justify-between">
              <span className="font-semibold text-white">Vault 0{vault + 1}</span>
              <span className="font-bp-mono text-sm font-bold text-amber-100">4.90×</span>
            </div>
          </div>
          <p className="text-xs leading-5 text-white/40">One pick per round. The vault result is revealed after opening.</p>
        </RoundPanel>
        </div>
      </div>
    </>
  );
}

