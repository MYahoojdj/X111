"use client";

import { CONTROL_SHEET, GlassPanel } from "../legacy/game-scenes/_shared/panel-ui";
import { useCallback, useEffect, useRef, useState } from "react";
import { GameToolbar } from "./GameToolbar";
import { createGameAudio } from "../lib/game-audio";
import { newRequestKey, playerPost, type CatalogueGame } from "../lib/api/player";
import { fireGameResultFx } from "./game-result-fx";
import { type Card, SUITS, RANK_LABEL, PlayingCard } from "./andar-bahar/playing-card";
import { ABScene, type AbFx, type AbFxKind } from "./andar-bahar/ab-scene";

const PRESETS = [100, 500, 1000, 5000] as const;
const MIN_BET = 10;
const MAX_BET = 20000;
const MULTIPLIER = 1.96;
const RECENT_MAX = 12;

type Side = "andar" | "bahar";
type Phase = "idle" | "dealing" | "won" | "lost";

interface BetResponse {
  outcome: { joker: Card; andar: Card[]; bahar: Card[]; matchSide: Side; side: Side };
  won: boolean;
  newBalance: number | string;
  error?: string;
  multiplier?: number;
  payout?: number;
  profit?: number;
}

interface RecentRound { side: Side; won: boolean; }

function fmtPKR(n: number) {
  return n.toLocaleString("en-PK", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function MiniCard({ card, highlight = false }: { card: Card; highlight?: boolean }) {
  const suit = SUITS[card.suit];
  return (
    <div
      className={`relative -ml-3 flex h-[58px] w-[42px] shrink-0 flex-col items-center justify-center rounded-md bg-gradient-to-b from-white to-[#e2e9f2] font-bp-mono leading-none first:ml-0 ${highlight ? "z-10 ring-2 ring-bp-accent shadow-[0_0_16px_rgba(43,140,255,.75)]" : "shadow-[0_2px_8px_rgba(0,0,0,.5)]"}`}
      style={{ color: suit.color, animation: "ab-deal .26s ease-out" }}
    >
      <div className="text-[15px] font-black">{RANK_LABEL[card.rank]}</div>
      <div className="text-[13px]">{suit.glyph}</div>
    </div>
  );
}

export function AndarBaharDedicated({ game, token, currency, onBalance, onBack, balance: initialBalance, onDeposit }: {
  game: CatalogueGame; token: string; currency: string; onBalance: () => Promise<void>; onBack: () => void;
  balance?: string; onDeposit: () => void
}) {
  const parseBalance = (value?: string) => {
    const parsed = Number(value?.replaceAll(',', '') ?? 0);
    return Number.isFinite(parsed) ? parsed : 0;
  };
  const [balance, setBalance] = useState(() => parseBalance(initialBalance));
  const [side, setSide] = useState<Side>("andar");
  const [amount, setAmount] = useState(100);
  const [customAmount, setCustomAmount] = useState("100");

  const [phase, setPhase] = useState<Phase>("idle");
  const [joker, setJoker] = useState<Card | null>(null);
  const [shownAndar, setShownAndar] = useState<Card[]>([]);
  const [shownBahar, setShownBahar] = useState<Card[]>([]);
  const [matchSide, setMatchSide] = useState<Side | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [recents, setRecents] = useState<RecentRound[]>([]);

  const dealTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const audioRef = useRef<ReturnType<typeof createGameAudio> | null>(null);
  const [muted, setMuted] = useState(() => localStorage.getItem("nex11-muted") === "true");

  // One-shot FX events for the Three.js table scene.
  const [fx, setFx] = useState<AbFx>(null);
  const fxSeqRef = useRef(0);
  const pushFx = useCallback((kind: AbFxKind) => {
    setFx({ kind, seq: ++fxSeqRef.current });
  }, []);

  const dealing = phase === "dealing";
  const settled = phase === "won" || phase === "lost";
  const profitOnWin = parseFloat((amount * MULTIPLIER - amount).toFixed(2));

  useEffect(() => {
    audioRef.current = createGameAudio("andar-bahar");
    return () => { audioRef.current?.dispose(); audioRef.current = null };
  }, []);
  useEffect(() => {
    setBalance(parseBalance(initialBalance));
  }, [initialBalance]);
  // Clear any pending deal timer on unmount
  useEffect(() => () => { if (dealTimerRef.current) clearTimeout(dealTimerRef.current); }, []);

  const playClick = () => audioRef.current?.action();
  const toggleSound = () => {
    const next = !muted;
    setMuted(next);
    localStorage.setItem("nex11-muted", String(next));
    window.dispatchEvent(new Event("nex11-sound-settings"));
    if (!next) audioRef.current?.activate();
  };

  const finishDeal = useCallback((didWin: boolean, newBalance: number, side2: Side) => {
    setMatchSide(side2);
    setBalance(newBalance);
    setPhase(didWin ? "won" : "lost");
    setRecents((r) => [{ side: side2, won: didWin }, ...r].slice(0, RECENT_MAX));
    fireGameResultFx("andar-bahar", didWin);
    audioRef.current?.result(didWin);
    pushFx(didWin ? "win" : "lose");
    void onBalance().catch(() => {});
  }, [onBalance, pushFx]);

  // Reveal the dealt cards alternately (Andar first), then settle on the last card.
  const runDeal = useCallback((andar: Card[], bahar: Card[], ms: Side, didWin: boolean, newBalance: number) => {
    const order: { side: Side; idx: number }[] = [];
    const maxLen = Math.max(andar.length, bahar.length);
    for (let i = 0; i < maxLen; i++) {
      if (i < andar.length) order.push({ side: "andar", idx: i });
      if (i < bahar.length) order.push({ side: "bahar", idx: i });
    }
    let i = 0;
    const step = () => {
      const o = order[i];
      if (o.side === "andar") setShownAndar((p) => [...p, andar[o.idx]]);
      else setShownBahar((p) => [...p, bahar[o.idx]]);
      playClick();
      pushFx("deal");
      i++;
      if (i >= order.length) {
        dealTimerRef.current = setTimeout(() => finishDeal(didWin, newBalance, ms), 420);
        return;
      }
      dealTimerRef.current = setTimeout(step, 260);
    };
    step();
  }, [finishDeal, pushFx]);

  const deal = useCallback(async () => {
    if (dealing) return;
    playClick();
    if (amount > MAX_BET) { setError("Max bet is PKR 20,000."); return; }
    if (amount < MIN_BET || amount > balance) { onDeposit(); return; }

    playClick();
    setError(null);
    setJoker(null);
    setShownAndar([]);
    setShownBahar([]);
    setMatchSide(null);
    setPhase("dealing");

    try {
      const data = await playerPost<BetResponse>("/games/bet", token, {
        gameType: "andar-bahar",
        amount,
        choice: { side },
      }, newRequestKey());

      const { joker: jk, andar, bahar, matchSide: ms } = data.outcome;
      setJoker(jk);
      // Brief beat to register the joker, then deal.
      dealTimerRef.current = setTimeout(() => runDeal(andar, bahar, ms, data.won, Number(data.newBalance)), 520);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Error placing bet");
      setPhase("idle");
    }
  }, [dealing, amount, balance, side, runDeal, onDeposit, token]);

  const newRound = useCallback(() => {
    playClick();
    setPhase("idle");
    setJoker(null);
    setShownAndar([]);
    setShownBahar([]);
    setMatchSide(null);
    setError(null);
  }, []);

  const setPreset = (v: number) => { playClick(); setAmount(v); setCustomAmount(String(v)); };
  const handleCustom = (v: string) => {
    setCustomAmount(v);
    const n = parseFloat(v);
    if (!Number.isNaN(n) && n > 0) setAmount(n);
  };
  const half = () => { playClick(); const n = Math.max(MIN_BET, parseFloat((amount / 2).toFixed(2))); setAmount(n); setCustomAmount(String(n)); };
  const double = () => { playClick(); const n = Math.min(MAX_BET, parseFloat((amount * 2).toFixed(2))); setAmount(n); setCustomAmount(String(n)); };

  const Lane = ({ laneSide, cards }: { laneSide: Side; cards: Card[] }) => {
    const picked = side === laneSide;
    const winnerLane = settled && matchSide === laneSide;
    const label = laneSide === "andar" ? "Andar" : "Bahar";
    return (
      <div
        className={`relative flex min-h-[78px] flex-1 items-center gap-2 rounded-2xl border px-3 py-2 transition-colors ${winnerLane
          ? "border-bp-win/60 bg-[linear-gradient(180deg,rgba(94,234,212,0.12),rgba(94,234,212,0.04))]"
          : picked
            ? "border-bp-accent/45 bg-[linear-gradient(180deg,rgba(43,140,255,0.09),rgba(43,140,255,0.03))] shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]"
            : "border-white/[0.06] bg-[linear-gradient(180deg,rgba(6,40,30,0.5),rgba(4,24,18,0.5))] shadow-[inset_0_1px_0_rgba(255,255,255,0.03)]"}`}
        style={winnerLane ? { animation: "ab-lane-pulse .7s ease-out forwards" } : undefined}
      >
        <div className="flex w-[58px] shrink-0 flex-col">
          <span className={`font-bp-ui text-[13px] font-black uppercase tracking-wider ${winnerLane ? "text-bp-win" : picked ? "text-bp-accent" : "text-white/55"}`}>{label}</span>
          {picked && <span className="text-[9px] uppercase tracking-[2px] text-white/35">your pick</span>}
        </div>
        <div className="flex flex-1 items-center overflow-x-auto pl-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {cards.length === 0 ? (
            <span className="-ml-3 text-[11px] text-white/20">—</span>
          ) : (
            cards.map((c, i) => (
              <MiniCard key={i} card={c} highlight={settled && matchSide === laneSide && i === cards.length - 1} />
            ))
          )}
        </div>
      </div>
    );
  };

  return (
    <>
      <div className="andar-bahar-dedicated relative flex h-[calc(100dvh-56px)] min-h-0 flex-col overflow-hidden bg-[#07110d]">
        <GameToolbar game={game} token={token} muted={muted} toggleSound={toggleSound} onBack={onBack}
          wide balance={balance.toLocaleString("en-PK", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          currency={currency} onDeposit={onDeposit} />
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden lg:flex-row">
        {/* ── Stage ── */}
        <div className="ab-mobile-stage relative flex min-h-0 flex-none flex-col overflow-hidden bg-[radial-gradient(ellipse_75%_55%_at_50%_-5%,rgba(43,140,255,0.10)_0%,transparent_55%),radial-gradient(ellipse_80%_70%_at_50%_35%,rgba(16,185,129,0.14)_0%,transparent_65%),linear-gradient(180deg,#061711_0%,#07110d_100%)] sm:min-h-[260px] sm:flex-1">

          {/* 3D table scene: golden dust, floating suits, deal/win/lose bursts */}
          <ABScene phase={phase} fx={fx} />
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_130%_100%_at_50%_50%,transparent_55%,rgba(0,0,0,0.5)_100%)]" />

          {/* Winner stamp */}
          {settled && (
            <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center">
              <div
                className={`rounded-2xl border-2 px-7 py-3 text-center backdrop-blur-[3px] ${phase === "won"
                  ? "border-bp-win/70 bg-[#062e26]/60 shadow-[0_0_48px_rgba(94,234,212,0.35)]"
                  : "border-bp-lose/70 bg-[#2e0610]/60 shadow-[0_0_48px_rgba(255,93,115,0.35)]"}`}
                style={{ animation: "ab-stamp .4s cubic-bezier(.2,1.6,.4,1) backwards", transform: "rotate(-5deg)" }}
              >
                <div className={`text-[10px] font-black uppercase tracking-[4px] ${phase === "won" ? "text-bp-win/80" : "text-bp-lose/80"}`}>
                  {matchSide === "andar" ? "Andar" : "Bahar"} Matched
                </div>
                <div className={`font-bp-mono text-[24px] font-black leading-tight tracking-[1px] ${phase === "won" ? "text-bp-win" : "text-bp-lose"}`}>
                  {phase === "won" ? `+PKR ${fmtPKR(profitOnWin)}` : `−PKR ${fmtPKR(amount)}`}
                </div>
              </div>
            </div>
          )}

          {/* Recent strip */}
          <div className="z-10 flex items-center gap-2 px-3 pt-2 sm:pt-3">
            <div className="flex max-w-full items-center gap-1.5 overflow-hidden rounded-full border border-white/[0.06] bg-black/45 px-2.5 py-1.5 backdrop-blur">
              <span className="mr-1 shrink-0 text-[9px] font-black uppercase tracking-[2px] text-white/45">Recent</span>
              <div className="flex gap-1.5 overflow-hidden">
                {recents.length === 0 ? (
                  <span className="text-[10px] text-white/25">No rounds yet</span>
                ) : recents.map((r, i) => (
                  <div key={i} className={`shrink-0 rounded-full border px-2 py-0.5 font-bp-mono text-[10px] font-black uppercase ${r.won ? "border-bp-win/50 bg-bp-win/15 text-bp-win" : "border-bp-lose/50 bg-bp-lose/15 text-bp-lose"}`}>
                    {r.side === "andar" ? "A" : "B"}
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Joker */}
          <div className="z-[1] flex flex-col items-center px-3 pt-1 pb-1 sm:pt-3">
            <div className="text-[9px] font-black uppercase tracking-[4px] text-white/35">Joker</div>
            <div className="relative mt-1 flex h-[58px] items-center justify-center [perspective:500px] sm:h-[80px] sm:mt-1.5">
              {/* Spotlight pool under the joker */}
              <div className="pointer-events-none absolute left-1/2 top-1/2 h-32 w-44 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(ellipse,rgba(43,140,255,0.18),transparent_65%)]" />
              {joker ? (
                <div style={{ animation: "ab-flip .5s ease-out" }}>
                  <PlayingCard card={joker} small glow />
                </div>
              ) : (
                <div className="flex h-[54px] w-[39px] items-center justify-center rounded-xl border-2 border-dashed border-white/15 text-white/20 sm:h-[76px] sm:w-[54px]">
                  <span className="font-bp-mono text-2xl">?</span>
                </div>
              )}
            </div>
            <div className="mt-1 min-h-4 text-center text-[11px] font-bold uppercase tracking-[2px]">
              {phase === "won" ? (
                <span className="text-bp-win">You Won · +PKR {fmtPKR(profitOnWin)}</span>
              ) : phase === "lost" ? (
                <span className="text-bp-lose">{matchSide === "andar" ? "Andar" : "Bahar"} matched · −PKR {fmtPKR(amount)}</span>
              ) : dealing ? (
                <span className="text-white/45">Dealing…</span>
              ) : (
                <span className="text-white/35">Bet on {side}</span>
              )}
            </div>
          </div>

          {/* Lanes */}
          <div className="relative z-[1] flex min-h-0 flex-1 flex-col justify-center gap-1.5 px-3 pb-2 sm:gap-2.5 sm:pb-3">
            <Lane laneSide="andar" cards={shownAndar} />
            <Lane laneSide="bahar" cards={shownBahar} />
          </div>
        </div>

        {/* ── Controls ── */}
        <div
          className={`${CONTROL_SHEET} ab-mobile-controls gap-2 overflow-hidden px-3 pb-[calc(4.25rem+env(safe-area-inset-bottom))] pt-3 sm:gap-4 sm:px-8 sm:py-5 lg:max-h-none lg:gap-4 lg:overflow-visible lg:p-6`}
        >
          <div className="ab-mobile-scroll flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto overscroll-contain lg:overflow-visible">
            {/* Side pick */}
            <GlassPanel>
            <div className="mb-1.5 text-[10px] uppercase tracking-[1.5px] text-white/45 sm:mb-3 sm:text-[12px] sm:tracking-[2px]">Your Side</div>
            <div className="relative grid grid-cols-2 rounded-full border border-white/[0.06] bg-black/40 p-1.5">
              <div className={`absolute bottom-1.5 top-1.5 rounded-full bg-gradient-to-b from-[#4aa3ff] to-[#0b63d6] shadow-[0_4px_18px_rgba(43,140,255,0.5),inset_0_1px_0_rgba(255,255,255,0.3)] transition-all duration-300 ${side === "andar" ? "left-1.5 right-[50%]" : "left-[50%] right-1.5"}`} />
              {(["andar", "bahar"] as const).map((s) => (
                <button
                  key={s}
                  onClick={() => { playClick(); setSide(s); }}
                  disabled={dealing}
                  className={`relative z-[1] min-h-[36px] rounded-xl py-2 text-[14px] font-extrabold uppercase tracking-wider transition-colors disabled:cursor-not-allowed sm:min-h-[44px] sm:rounded-2xl sm:py-3 sm:text-[17px] ${side === s ? "text-[#ffffff]" : "text-white/55"}`}
                >
                  {s}
                </button>
              ))}
            </div>
            </GlassPanel>

          {/* Bet amount */}
            <GlassPanel>
            <div className="mb-1.5 text-[10px] uppercase tracking-[1.5px] text-white/45 sm:mb-3 sm:text-[12px] sm:tracking-[2px]">Bet Amount</div>
            <div className="grid grid-cols-4 gap-2">
              {PRESETS.map((p) => (
                <button
                  key={p}
                  onClick={() => setPreset(p)}
                  disabled={dealing}
                  className={`min-h-[34px] rounded-full border py-1.5 font-bp-mono text-[14px] font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-60 sm:min-h-[44px] sm:py-2 sm:text-[17px] ${amount === p ? "border-bp-accent/60 bg-bp-accent/25 text-white shadow-[0_0_18px_rgba(43,140,255,0.35)]" : "border-white/[0.06] bg-black/25 text-white/75 hover:bg-black/40"}`}
                >
                  {p >= 1000 ? `${p / 1000}k` : p}
                </button>
              ))}
            </div>
            <div className="mt-1.5 flex gap-1.5 sm:mt-3 sm:gap-2">
              <div className="relative flex-1">
                <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[13px] text-white/40">PKR</span>
                <input
                  type="number"
                  value={customAmount}
                  onChange={(e) => handleCustom(e.target.value)}
                  disabled={dealing}
                  min={MIN_BET}
                  max={MAX_BET}
                  className="w-full rounded-full border border-white/[0.07] bg-black/35 py-2 pl-14 pr-3 font-bp-mono text-[14px] font-bold text-white outline-none focus:border-bp-accent/40 disabled:cursor-not-allowed disabled:opacity-60 sm:py-3.5 sm:text-[17px]"
                />
              </div>
              <button onClick={half} disabled={dealing} className="min-h-[34px] min-w-[52px] rounded-full border border-white/[0.07] bg-black/35 px-2 font-bp-mono text-[14px] font-bold text-white/85 hover:bg-black/40 disabled:cursor-not-allowed disabled:opacity-60 sm:min-h-[44px] sm:min-w-[64px] sm:px-3 sm:text-[18px]">½</button>
              <button onClick={double} disabled={dealing} className="min-h-[34px] min-w-[52px] rounded-full border border-white/[0.07] bg-black/35 px-2 font-bp-mono text-[14px] font-bold text-white/85 hover:bg-black/40 disabled:cursor-not-allowed disabled:opacity-60 sm:min-h-[44px] sm:min-w-[64px] sm:px-3 sm:text-[18px]">2×</button>
            </div>
            </GlassPanel>

          <div className="grid grid-cols-3 gap-1.5 sm:gap-3">
            <div className="rounded-xl border border-white/[0.06] bg-white/[0.03] px-2 py-1.5 text-center sm:rounded-2xl sm:px-3 sm:py-3">
              <div className="text-[9px] uppercase tracking-wider text-white/40 sm:text-[11px]">Win chance</div>
              <div className="mt-0.5 font-bp-mono text-[14px] font-bold text-white sm:mt-1 sm:text-[20px]">~50%</div>
            </div>
            <div className="rounded-xl border border-white/[0.06] bg-white/[0.03] px-2 py-1.5 text-center sm:rounded-2xl sm:px-3 sm:py-3">
              <div className="text-[9px] uppercase tracking-wider text-white/40 sm:text-[11px]">Multiplier</div>
              <div className="mt-0.5 font-bp-mono text-[14px] font-bold text-bp-accent sm:mt-1 sm:text-[20px]">{MULTIPLIER.toFixed(2)}×</div>
            </div>
            <div className="rounded-xl border border-white/[0.06] bg-white/[0.03] px-2 py-1.5 text-center sm:rounded-2xl sm:px-3 sm:py-3">
              <div className="text-[9px] uppercase tracking-wider text-white/40 sm:text-[11px]">Profit</div>
              <div className="mt-0.5 font-bp-mono text-[14px] font-bold text-white sm:mt-1 sm:text-[20px]">+{profitOnWin >= 1000 ? `${(profitOnWin / 1000).toFixed(1)}k` : profitOnWin.toFixed(0)}</div>
            </div>
          </div>

            {error && (
              <div className="rounded-2xl border border-bp-lose/30 bg-bp-lose/10 px-4 py-3 text-center text-sm text-bp-lose">{error}</div>
            )}
          </div>

          <div className="ab-mobile-action-wrap hidden flex-none sm:block">
          {settled ? (
            <button
              onClick={newRound}
              className="ab-mobile-action flex-none rounded-full border border-white/[0.10] bg-[#111827] py-2.5 font-bp-ui text-[14px] font-black uppercase tracking-[2px] text-white/85 hover:bg-white/[0.08] active:scale-[0.99] sm:py-[18px] sm:text-[17px]"
            >
              New Round
            </button>
          ) : (
            <button
              onClick={deal}
              disabled={dealing}
              className="ab-mobile-action flex-none rounded-full border-0 bg-gradient-to-r from-[#4aa3ff] via-bp-accent to-[#0b63d6] py-2.5 font-bp-ui text-[14px] font-black uppercase tracking-[2px] text-[#ffffff] shadow-[0_10px_30px_rgba(43,140,255,0.5),inset_0_1px_0_rgba(255,255,255,0.35)] transition-all hover:opacity-95 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50 sm:py-5 sm:text-[17px]"
            >
              {dealing ? (
                <span className="flex items-center justify-center gap-2">
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-[#ffffff]/30 border-t-[#ffffff]" />
                  Dealing…
                </span>
              ) : "Deal"}
            </button>
          )}
          </div>
        </div>

        <div className="ab-mobile-action-fixed sm:hidden">
          {settled ? (
            <button
              onClick={newRound}
              className="w-full rounded-full border border-white/[0.10] bg-[#111827] py-2.5 font-bp-ui text-[14px] font-black uppercase tracking-[2px] text-white/85"
            >
              New Round
            </button>
          ) : (
            <button
              onClick={deal}
              disabled={dealing}
              className="w-full rounded-full border-0 bg-gradient-to-r from-[#4aa3ff] via-bp-accent to-[#0b63d6] py-2.5 font-bp-ui text-[14px] font-black uppercase tracking-[2px] text-white shadow-[0_10px_30px_rgba(43,140,255,0.5),inset_0_1px_0_rgba(255,255,255,0.35)] disabled:opacity-50"
            >
              {dealing ? "Dealing…" : "Deal"}
            </button>
          )}
        </div>

        <style>{`
          @media(max-width:1023px) {
            .ab-mobile-stage { height:calc(48dvh - 27px); max-height:calc(48dvh - 27px); }
            .ab-mobile-controls { height:calc(52dvh - 29px); max-height:calc(52dvh - 29px); overflow:hidden!important; gap:8px!important; padding:12px 12px 12px!important; }
            .ab-mobile-scroll { gap:8px!important; overflow-y:auto!important; }
            .ab-mobile-scroll > section { padding-bottom:8px!important; }
            .ab-mobile-action-fixed { position:absolute!important; z-index:50!important; right:12px!important; bottom:calc(12px + env(safe-area-inset-bottom))!important; left:12px!important; }
            .ab-mobile-controls { padding-bottom:calc(4.25rem + env(safe-area-inset-bottom))!important; }
          }
          @media(max-width:1023px) and (max-height:640px) {
            .ab-mobile-stage { height:calc(58dvh - 32.5px); max-height:calc(58dvh - 32.5px); }
            .ab-mobile-controls { height:calc(42dvh - 23.5px); max-height:calc(42dvh - 23.5px); overflow:hidden!important; }
            .ab-mobile-action-fixed { bottom:calc(8px + env(safe-area-inset-bottom))!important; }
          }
          @media(max-width:1023px) and (min-height:641px) and (max-height:760px) {
            .ab-mobile-stage { height:calc(52dvh - 29px); max-height:calc(52dvh - 29px); }
            .ab-mobile-controls { height:calc(48dvh - 27px); max-height:calc(48dvh - 27px); overflow:hidden!important; }
          }
          @media(max-width:1023px) and (min-height:761px) and (max-height:900px) {
            .ab-mobile-stage { height:calc(46dvh - 26px); max-height:calc(46dvh - 26px); }
            .ab-mobile-controls { height:calc(54dvh - 30px); max-height:calc(54dvh - 30px); overflow:hidden!important; }
          }
          @media(max-width:1023px) and (min-height:901px) {
            .ab-mobile-stage { height:calc(42dvh - 23.5px); max-height:calc(42dvh - 23.5px); }
            .ab-mobile-controls { height:calc(58dvh - 32.5px); max-height:calc(58dvh - 32.5px); overflow:hidden!important; }
          }
          @keyframes ab-deal { 0% { opacity:0; transform: translateY(-14px) rotate(-6deg); } 100% { opacity:1; transform:none; } }
          @keyframes ab-flip { 0% { transform: rotateY(88deg) scale(.9); opacity:.3 } 100% { transform: none; opacity:1 } }
          @keyframes ab-stamp { from { transform: rotate(-5deg) scale(1.6); opacity: 0 } to { transform: rotate(-5deg) scale(1); opacity: 1 } }
          @keyframes ab-lane-pulse { 0% { box-shadow: 0 0 0 rgba(94,234,212,0) } 40% { box-shadow: 0 0 36px rgba(94,234,212,0.4) } 100% { box-shadow: 0 0 16px rgba(94,234,212,0.18) } }
        `}</style>
        </div>
      </div>
    </>
  );
}

