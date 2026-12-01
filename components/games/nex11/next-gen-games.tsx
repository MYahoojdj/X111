"use client";

import { useCallback, useMemo, useRef, useState, type ReactNode } from "react";
import Image from "next/image";
import { Gem, LockKeyhole, Rocket, Sparkles, Star } from "lucide-react";
import GamesWrapper, { type GameType } from "@/components/games/games-wrapper";
import { fireGameResultFx } from "@/components/games/game-result-fx";
import { MAX_BET, MIN_BET } from "@/lib/finance-limits";
import { hapticLoss, hapticTap, hapticWin } from "@/lib/haptics";
import { playSynthCue, type SynthCue } from "@/lib/audio-manager";

type NewGameType = Extract<GameType, "neon-vault" | "rift-runner" | "starfall">;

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

function useInstantRound(initialBalance: number, gameType: NewGameType) {
  const [balance, setBalance] = useState(initialBalance);
  const [amountText, setAmountText] = useState("100");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<BetResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const inFlight = useRef(false);
  const amount = Number(amountText);

  const setAmount = (next: number) => {
    const cap = balance >= MIN_BET ? Math.min(MAX_BET, Math.floor(balance)) : MAX_BET;
    setAmountText(String(Math.max(MIN_BET, Math.min(cap, Math.round(next)))));
  };

  const play = useCallback(async (choice: Record<string, unknown>, cue: SynthCue, revealMs = 1300) => {
    if (inFlight.current) return null;
    if (!Number.isFinite(amount) || amount < MIN_BET || amount > MAX_BET) {
      setError(`Bet must be ${MIN_BET.toLocaleString("en-PK")}–${MAX_BET.toLocaleString("en-PK")}.`);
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
    hapticTap();
    void playSynthCue(cue);
    try {
      const request = fetch("/api/games/bet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ gameType, amount, choice }),
      }).then(async (response) => {
        const payload: unknown = await response.json().catch(() => null);
        if (!response.ok) throw new Error(isRecord(payload) && typeof payload.error === "string" ? payload.error : "Round failed.");
        if (!isRecord(payload) || !isRecord(payload.outcome) || typeof payload.won !== "boolean" || typeof payload.newBalance !== "number") {
          throw new Error("Unexpected response from the game server.");
        }
        return payload as BetResult;
      });
      const [data] = await Promise.all([request, new Promise((resolve) => setTimeout(resolve, revealMs))]);
      setResult(data);
      setBalance(data.newBalance);
      if (data.won) {
        hapticWin();
        void playSynthCue("win");
      } else {
        hapticLoss();
        void playSynthCue("loss");
      }
      fireGameResultFx(gameType, data.won);
      return data;
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not complete the round.");
      return null;
    } finally {
      setBusy(false);
      inFlight.current = false;
    }
  }, [amount, balance, gameType]);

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
    <aside className="flex shrink-0 flex-col gap-4 border-t border-white/[.08] bg-[#111116] p-4 sm:p-5 lg:h-full lg:w-[360px] lg:overflow-y-auto lg:border-t-0 lg:border-r lg:border-r-white/[.08]">
      {children}

      <div className="flex items-center justify-between">
        <div>
          <p className="text-[10px] font-black uppercase tracking-[.16em] text-white/40">Bet amount</p>
          <p className="mt-1 font-bp-mono text-[11px] text-white/45">Balance · {money(balance)}</p>
        </div>
        <div className="flex gap-1.5">
          {PRESETS.map((preset) => (
            <button
              key={preset}
              type="button"
              disabled={busy}
              onClick={() => setAmount(preset)}
              className="rounded-lg border border-white/[.08] bg-white/[.04] px-2 py-1.5 font-bp-mono text-[10px] font-bold text-white/55 transition hover:bg-white/[.08] disabled:opacity-40"
            >
              {preset >= 1000 ? `${preset / 1000}k` : preset}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-[1fr_44px_44px] gap-2">
        <label className="flex h-12 min-w-0 items-center rounded-xl border border-white/[.1] bg-black/25 px-3 focus-within:border-white/25">
          <input
            aria-label="Bet amount"
            inputMode="decimal"
            value={amountText}
            disabled={busy}
            onChange={(event) => setAmountText(event.target.value)}
            className="min-w-0 flex-1 bg-transparent font-bp-mono text-base font-black text-white outline-none"
          />
        </label>
        <button type="button" disabled={busy} onClick={() => setAmount(amount / 2)} className="h-12 rounded-xl border border-white/[.08] bg-white/[.04] text-xs font-black text-white/60 transition hover:bg-white/[.08] disabled:opacity-40">½</button>
        <button type="button" disabled={busy} onClick={() => setAmount(amount * 2)} className="h-12 rounded-xl border border-white/[.08] bg-white/[.04] text-xs font-black text-white/60 transition hover:bg-white/[.08] disabled:opacity-40">2×</button>
      </div>

      {error && <p role="alert" className="rounded-xl border border-rose-400/20 bg-rose-500/10 px-3 py-2 text-xs font-semibold text-rose-200">{error}</p>}
      {result && (
        <div className={`rounded-xl border px-3 py-2.5 text-center text-xs ${result.won ? "border-emerald-300/25 bg-emerald-400/10 text-emerald-200" : "border-white/[.08] bg-white/[.035] text-white/55"}`}>
          <span className="font-black">{result.won ? `WIN +${money(result.profit)}` : `Round lost · ${money(Math.abs(result.profit))}`}</span>
          {result.won && <span className="ml-2 font-bp-mono">{result.multiplier.toFixed(2)}×</span>}
        </div>
      )}
      <button type="button" disabled={busy} onClick={onPlay} style={{ background: accent }} className="h-12 rounded-xl text-xs font-black uppercase tracking-[.12em] text-white shadow-[0_10px_24px_rgba(0,0,0,.25)] transition hover:brightness-110 active:scale-[.985] disabled:cursor-wait disabled:opacity-60">
        {busy ? "Resolving…" : buttonLabel}
      </button>
    </aside>
  );
}

const VAULT_COLORS = ["#bda675", "#c4ae7c", "#ad986d", "#ccb988", "#a89167"];

export function NeonVaultGame({ initialBalance }: { initialBalance: number }) {
  const round = useInstantRound(initialBalance, "neon-vault");
  const [vault, setVault] = useState(2);
  const opened = typeof round.result?.outcome.opened === "number" ? round.result.outcome.opened : null;

  return (
    <>
      <style>{STYLES}</style>
      <GamesWrapper balance={round.balance} name="Neon Vault" subtitle="One vault · 4.90×" gameType="neon-vault" headerTheme="arcade-vault" isPlaying={round.busy}>
        <section className="relative flex min-h-[350px] min-w-0 flex-1 flex-col overflow-hidden bg-[#101116] px-5 py-6 sm:px-8 lg:px-12">
          <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_48%,rgba(230,169,69,.2),transparent_43%),radial-gradient(ellipse_at_90%_10%,rgba(132,79,31,.13),transparent_34%),linear-gradient(135deg,#211a11,#111116_68%)]" />
          <div aria-hidden className="pointer-events-none absolute inset-0 opacity-[.09] [background-image:linear-gradient(rgba(255,255,255,.12)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,.12)_1px,transparent_1px)] [background-size:42px_42px] [mask-image:radial-gradient(ellipse_at_center,black,transparent_78%)]" />
          <div aria-hidden className="pointer-events-none absolute left-1/2 top-[54%] h-[min(76vh,680px)] w-[min(78vw,740px)] -translate-x-1/2 -translate-y-1/2 opacity-40 drop-shadow-[0_24px_70px_rgba(236,177,72,.25)]">
            <Image src="/games/nex11/neon-vault-v2.webp" alt="" fill sizes="(min-width: 1024px) 700px, 90vw" className="object-contain" />
          </div>

          <header className="relative z-10 mx-auto w-full max-w-4xl text-center">
            <p className="inline-flex items-center gap-2 rounded-full border border-amber-100/10 bg-amber-50/[.04] px-3 py-1.5 text-[10px] font-bold uppercase tracking-[.16em] text-amber-100/70">
              <LockKeyhole className="h-3.5 w-3.5" /> Five chambers · one core
            </p>
            <h2 className="mt-4 text-2xl font-bold tracking-tight text-white sm:text-3xl">Choose a vault</h2>
            <p className="mt-2 text-sm text-white/45">Pick one chamber. A successful find pays 4.90×.</p>
          </header>

          <div className="relative z-10 mx-auto mt-8 grid w-full max-w-5xl grid-cols-5 gap-2.5 sm:mt-12 sm:gap-4">
            {VAULT_COLORS.map((color, index) => {
              const isOpen = opened === index;
              const selected = vault === index;
              return (
                <button
                  key={color}
                  type="button"
                  disabled={round.busy}
                  onClick={() => { setVault(index); void playSynthCue("select", .7); }}
                  aria-label={`Vault ${index + 1}`}
                  aria-pressed={selected}
                  className={`group relative z-10 flex h-32 flex-col items-center justify-center gap-4 overflow-hidden rounded-2xl border bg-[#17181d]/90 backdrop-blur-sm transition sm:h-40 sm:rounded-3xl ${selected ? "border-amber-100/45 bg-[#1c1b1b]/95 shadow-[0_12px_32px_rgba(0,0,0,.24)]" : "border-white/[.08] hover:border-white/20"} ${round.busy && selected ? "nx-door" : ""}`}
                >
                  <span className="grid h-12 w-12 place-items-center rounded-2xl border border-white/[.08] bg-black/20 transition group-hover:border-white/20 sm:h-14 sm:w-14" style={{ color }}>
                    <LockKeyhole className="h-5 w-5 sm:h-6 sm:w-6" strokeWidth={1.7} />
                  </span>
                  <span className="font-bp-mono text-sm font-semibold tracking-[.12em] text-white/75">0{index + 1}</span>
                  {isOpen && <span className="nx-burst pointer-events-none absolute inset-0 rounded-2xl" style={{ background: `radial-gradient(circle,${round.result?.won ? "#fbbf24" : color} 0%,transparent 70%)` }} />}
                </button>
              );
            })}
          </div>

          {round.busy && <div className="nx-scan pointer-events-none absolute inset-x-0 top-0 z-20 h-24 bg-gradient-to-b from-transparent via-amber-100/15 to-transparent" />}
        </section>
        <RoundPanel {...round} accent="linear-gradient(135deg,#b49a63,#8a7040)" buttonLabel="Open vault" onPlay={() => void round.play({ vault }, "scan", 1450)}>
          <div className="rounded-xl border border-white/[.08] bg-white/[.025] p-4">
            <p className="text-[10px] font-bold uppercase tracking-[.14em] text-white/40">Selected chamber</p>
            <div className="mt-2 flex items-center justify-between">
              <span className="font-semibold text-white">Vault 0{vault + 1}</span>
              <span className="font-bp-mono text-sm font-bold text-amber-100">4.90×</span>
            </div>
          </div>
          <p className="text-xs leading-5 text-white/40">One pick per round. The vault result is revealed after opening.</p>
        </RoundPanel>
      </GamesWrapper>
    </>
  );
}

const RIFT_MODES = {
  safe: { label: "Safe", multiplier: 1.72, color: "#24d7d0", rings: 3 },
  boost: { label: "Boost", multiplier: 2.94, color: "#728bff", rings: 5 },
  hyper: { label: "Hyper", multiplier: 7.84, color: "#ff4f91", rings: 8 },
} as const;
type RiftMode = keyof typeof RIFT_MODES;

export function RiftRunnerGame({ initialBalance }: { initialBalance: number }) {
  const round = useInstantRound(initialBalance, "rift-runner");
  const [mode, setMode] = useState<RiftMode>("boost");
  const progress = typeof round.result?.outcome.progress === "number" ? round.result.outcome.progress : null;
  const active = RIFT_MODES[mode];
  return (
    <>
      <style>{STYLES}</style>
      <GamesWrapper balance={round.balance} name="Rift Runner" subtitle="Choose risk · up to 7.84×" gameType="rift-runner" headerTheme="arcade-rift" isPlaying={round.busy}>
        <section className="relative flex min-h-[365px] min-w-0 flex-1 flex-col overflow-hidden bg-[#101116] px-5 py-6 sm:px-8 lg:px-12">
          <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_48%_58%,rgba(18,193,212,.2),transparent_42%),radial-gradient(ellipse_at_82%_15%,rgba(120,80,255,.17),transparent_34%),linear-gradient(145deg,#0d2732,#111522_60%,#111116)]" />
          <div aria-hidden className="pointer-events-none absolute inset-0 opacity-30 [background-image:repeating-linear-gradient(112deg,transparent_0,transparent_46px,rgba(56,212,235,.14)_47px,transparent_49px)] [mask-image:linear-gradient(90deg,transparent,black_35%,black_75%,transparent)]" />

          <header className="relative z-10 flex items-start justify-between gap-4">
            <div>
              <p className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[.16em] text-cyan-200"><Rocket className="h-4 w-4" /> Rift Runner</p>
              <h2 className="mt-2 text-2xl font-bold tracking-tight text-white sm:text-3xl">Set your course</h2>
              <p className="mt-1.5 text-sm text-white/45">Choose a route, then launch the run.</p>
            </div>
            <div className="shrink-0 rounded-xl border border-white/[.09] bg-black/20 px-4 py-2.5 text-right">
              <p className="text-[9px] font-bold uppercase tracking-[.14em] text-white/35">Target</p>
              <p className="mt-1 font-bp-mono text-xl font-bold" style={{ color: active.color }}>{active.multiplier.toFixed(2)}×</p>
            </div>
          </header>

          <div className="relative z-10 mt-6 flex min-h-0 flex-1 items-center justify-center overflow-hidden rounded-2xl border border-white/[.07] bg-black/20">
            <div aria-hidden className="pointer-events-none absolute inset-x-[12%] top-1/2 h-px bg-gradient-to-r from-transparent via-white/15 to-transparent" />
            {[0, 1, 2, 3].map((ring) => (
              <div
                key={ring}
                className={round.busy ? "nx-ring absolute left-1/2 top-1/2 rounded-full border" : "absolute left-1/2 top-1/2 rounded-full border"}
                style={{
                  width: `min(${36 + ring * 12}vw, ${220 + ring * 96}px)`,
                  height: 58 + ring * 42,
                  borderColor: `${active.color}${70 - ring * 10}`,
                  transform: `translate(-50%,-50%) scale(${.48 + ring * .22})`,
                  animationDelay: `${ring * 120}ms`,
                }}
              />
            ))}
            <div className={`${round.busy ? "nx-ship" : ""} pointer-events-none absolute bottom-[6%] left-1/2 z-10 h-[68%] w-[72%] -translate-x-1/2 drop-shadow-[0_12px_34px_rgba(39,217,238,.34)]`}>
              <Image src="/games/nex11/rift-runner-v2.webp" alt="" fill sizes="(min-width: 1024px) 700px, 90vw" className="object-contain" style={{ filter: "hue-rotate(-35deg) saturate(1.35)" }} />
            </div>
            {progress !== null && (
              <div className="absolute inset-x-6 bottom-4 rounded-full bg-black/50 p-1">
                <div className="h-1.5 rounded-full transition-all duration-700" style={{ width: `${progress}%`, background: round.result?.won ? "#34d399" : active.color }} />
              </div>
            )}
            {round.result && <p className="absolute top-5 font-bp-mono text-xs font-semibold uppercase tracking-[.12em] text-white/55">{round.result.won ? "Route cleared" : "Run ended"}</p>}
          </div>
        </section>
        <RoundPanel {...round} accent={`linear-gradient(135deg,${active.color},#6d28d9)`} buttonLabel={`Launch ${active.label}`} onPlay={() => void round.play({ mode }, "launch", 1550)}>
          <fieldset className="space-y-2">
            <legend className="mb-2 text-[10px] font-bold uppercase tracking-[.14em] text-white/40">Choose a route</legend>
            {(Object.keys(RIFT_MODES) as RiftMode[]).map((key) => {
              const item = RIFT_MODES[key];
              const selected = mode === key;
              return (
                <button
                  key={key}
                  type="button"
                  disabled={round.busy}
                  aria-pressed={selected}
                  onClick={() => { setMode(key); void playSynthCue("select", .7); }}
                  className={`flex w-full items-center justify-between rounded-xl border px-3.5 py-3 text-left transition ${selected ? "border-white/20 bg-white/[.07]" : "border-white/[.07] bg-black/15 hover:bg-white/[.04]"}`}
                >
                  <span>
                    <span className="block text-sm font-semibold text-white">{item.label}</span>
                    <span className="mt-0.5 block text-[10px] text-white/40">{item.rings} gates · {item.label === "Safe" ? "low" : item.label === "Boost" ? "medium" : "high"} risk</span>
                  </span>
                  <span className="font-bp-mono text-sm font-bold" style={{ color: item.color }}>{item.multiplier.toFixed(2)}×</span>
                </button>
              );
            })}
          </fieldset>
        </RoundPanel>
      </GamesWrapper>
    </>
  );
}

export function StarfallGame({ initialBalance }: { initialBalance: number }) {
  const round = useInstantRound(initialBalance, "starfall");
  const [picks, setPicks] = useState<number[]>([0, 4, 8]);
  const draw = useMemo(() => Array.isArray(round.result?.outcome.draw) ? round.result.outcome.draw.filter((value): value is number => typeof value === "number") : [], [round.result]);
  const toggle = (index: number) => {
    if (round.busy) return;
    setPicks((current) => current.includes(index) ? current.filter((value) => value !== index) : current.length < 3 ? [...current, index] : [...current.slice(1), index]);
    void playSynthCue("star", .55);
  };
  return (
    <>
      <style>{STYLES}</style>
      <GamesWrapper balance={round.balance} name="Starfall" subtitle="Match 2 or 3 · up to 12×" gameType="starfall" headerTheme="arcade-star" isPlaying={round.busy}>
        <section className="relative flex min-h-[395px] min-w-0 flex-1 flex-col overflow-hidden bg-[#101116] px-5 py-6 sm:px-8 lg:px-12">
          <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_46%,rgba(83,105,232,.23),transparent_49%),radial-gradient(ellipse_at_88%_18%,rgba(222,75,167,.16),transparent_35%),linear-gradient(145deg,#111a35,#121326_66%,#101116)]" />
          <div aria-hidden className="pointer-events-none absolute inset-0 opacity-30 [background-image:radial-gradient(circle,rgba(209,221,255,.8)_1px,transparent_1.5px)] [background-size:38px_42px] [mask-image:radial-gradient(ellipse_at_center,black,transparent_78%)]" />

          <header className="relative z-10 flex items-start justify-between gap-4">
            <div>
              <p className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[.16em] text-indigo-200"><Sparkles className="h-4 w-4" /> Starfall draw</p>
              <h2 className="mt-2 text-2xl font-bold tracking-tight text-white sm:text-3xl">Choose three stars</h2>
              <p className="mt-1.5 text-sm text-white/45">Match two for 2.40× or all three for 12×.</p>
            </div>
            <div className="shrink-0 rounded-xl border border-white/[.09] bg-black/20 px-4 py-2.5 text-right">
              <p className="text-[9px] font-bold uppercase tracking-[.14em] text-white/35">Selected</p>
              <p className="mt-1 font-bp-mono text-lg font-bold text-indigo-200">{picks.length} / 3</p>
            </div>
          </header>

          <div className="relative z-10 mx-auto mt-5 grid w-full max-w-[360px] grid-cols-3 gap-2.5 sm:mt-7 sm:gap-3 lg:max-w-[min(56vh,420px)] lg:gap-4">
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
                  className={`relative aspect-square rounded-2xl border transition-colors duration-200 sm:rounded-3xl ${picked ? "border-indigo-200/55 bg-indigo-300/[.12]" : "border-white/[.08] bg-black/20 hover:border-indigo-200/35 hover:bg-indigo-300/[.04]"} ${round.busy && picked ? "nx-star" : ""}`}
                  style={{ boxShadow: matched ? "0 0 30px rgba(111,145,255,.38)" : undefined }}
                >
                  {picked || revealed ? (
                    <span className={`absolute left-1/2 top-1/2 h-[68%] w-[68%] -translate-x-1/2 -translate-y-1/2 ${matched ? "drop-shadow-[0_0_18px_rgba(111,145,255,.7)]" : "opacity-75"}`}>
                      <Image src="/games/nex11/starfall-v2.webp" alt="" fill sizes="100px" className={`object-contain ${matched ? "nx-star" : ""}`} style={{ filter: "hue-rotate(-55deg) saturate(1.2)" }} />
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

          <div className="relative z-10 mt-auto flex items-center justify-center gap-6 pt-5 text-[10px] font-semibold uppercase tracking-[.12em] text-white/45">
            <span className="flex items-center gap-2"><Gem className="h-3.5 w-3.5 text-cyan-200" /> Match 2 · 2.40×</span>
            <span className="flex items-center gap-2"><Star className="h-3.5 w-3.5 text-indigo-200" /> Match 3 · 12×</span>
          </div>
        </section>
        <RoundPanel {...round} accent="linear-gradient(135deg,#586fe8,#aa5ce0)" buttonLabel="Draw stars" onPlay={() => picks.length === 3 ? void round.play({ picks }, "charge", 1650) : undefined}>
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
      </GamesWrapper>
    </>
  );
}
