"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight, ChevronRight, Clock3, Equal, Trophy } from "lucide-react";
import { useEffect, useState, type CSSProperties } from "react";
import { SignalCard, SignalTile } from "@/app/x/[slug]/signal-chrome";
import { PlayingCard, RANK_LABEL, SUITS } from "@/components/games/_shared/playing-card";
import type { DtCard, DtZone } from "@/lib/games/dragon-tiger";
import { dtLatestResultNumber, dtRoundNumberAt, dtRoundOutcome, dtRoundTimes } from "@/lib/games/dragon-tiger-sequence";
import { BRAND_NAME } from "@/lib/brand";
import { useDragonTigerClock } from "@/lib/hooks/use-dragon-tiger-clock";

const LABEL: Record<DtZone, string> = { dragon: "Dragon", tiger: "Tiger", tie: "Tie" };
const RESULT_COLOR: Record<DtZone, string> = {
  dragon: "border-blue-400/30 bg-blue-400/10 text-blue-200",
  tiger: "border-amber-400/30 bg-amber-400/10 text-amber-200",
  tie: "border-emerald-400/30 bg-emerald-400/10 text-emerald-200",
};
const RESULT_ACCENT: Record<DtZone, string> = {
  dragon: "#65d7ff",
  tiger: "#ffc266",
  tie: "#63e6b2",
};
const UTC_TIME = new Intl.DateTimeFormat("en-GB", {
  timeZone: "UTC", hour: "2-digit", minute: "2-digit", second: "2-digit",
});
const ROUND_BUTTONS = [
  { mode: "current", label: "Current round result" },
  { mode: "upcoming", label: "Upcoming round result" },
] as const;
type RoundMode = (typeof ROUND_BUTTONS)[number]["mode"];

function ResultCard({ side, card, winner }: { side: "dragon" | "tiger"; card: DtCard; winner: DtZone }) {
  const dragon = side === "dragon";
  const won = side === winner;
  const highlighted = won || winner === "tie";
  return (
    <div
      className={`relative isolate flex min-w-0 flex-col items-center gap-2 overflow-hidden rounded-2xl border px-2 pb-3 pt-12 sm:pt-14 ${highlighted
        ? "border-[color:var(--dt-result-accent)] bg-[radial-gradient(ellipse_at_50%_42%,var(--dt-result-glow),transparent_85%)] motion-safe:animate-[dt-result-highlight_500ms_ease-out]"
        : "border-white/10 bg-black/20"}`}
    >
      <Image
        src={`/games/dragon-tiger/${side}-hero.webp`}
        alt=""
        width={667}
        height={1000}
        sizes="96px"
        className={`pointer-events-none absolute top-1 h-28 w-24 max-w-full object-contain sm:h-32 ${dragon ? "left-0 origin-left object-left-top" : "right-0 origin-right object-right-top"} ${highlighted
          ? "scale-105 brightness-110 drop-shadow-[0_0_14px_var(--dt-result-glow)]"
          : "opacity-45 saturate-50"}`}
      />
      <div
        className={`relative rounded-[18px] ${dragon ? "self-end" : "self-start"} ${highlighted
          ? "shadow-[0_0_22px_var(--dt-result-glow)] ring-2 ring-[color:var(--dt-result-accent)]"
          : "opacity-75"}`}
        role="img"
        aria-label={`${LABEL[side]} card, ${RANK_LABEL[card.rank]} of ${SUITS[card.suit].id}s`}
      >
        <PlayingCard card={card} small />
      </div>
      <span className={`relative flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider ${highlighted ? "text-[color:var(--dt-result-accent)]" : "text-white/60"}`}>
        {won && <Trophy className="h-3 w-3 shrink-0" aria-hidden="true" />}
        {LABEL[side]}
      </span>
    </div>
  );
}

export function DragonTigerResults({ initialNow }: { initialNow: number }) {
  const { clockReady, serverNow } = useDragonTigerClock();
  const [now, setNow] = useState(initialNow);
  const [selected, setSelected] = useState<RoundMode | number | null>(null);

  useEffect(() => {
    if (!clockReady) return;
    const tick = () => setNow(serverNow());
    tick();
    const timer = window.setInterval(tick, 100);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [clockReady, serverNow]);

  const liveRound = dtRoundNumberAt(now);
  const times = dtRoundTimes(liveRound);
  const latest = dtLatestResultNumber(now);
  const resultNumber = selected === "current" ? liveRound : selected === "upcoming" ? liveRound + 1 : selected ?? latest;
  const resultTitle = ROUND_BUTTONS.find(({ mode }) => mode === selected)?.label
    ?? (selected === null ? "Latest result" : "Selected round result");
  const result = dtRoundOutcome(resultNumber);
  const accent = RESULT_ACCENT[result.winner];
  const ResultIcon = result.winner === "tie" ? Equal : Trophy;
  const betting = now < times.locksAt;
  const resultReady = now >= times.resultAt;
  const revealing = now >= times.revealAt;
  const phase = betting ? "Betting" : resultReady ? "Revealed" : revealing ? "Revealing" : "Bets locked";
  const boundary = betting ? times.locksAt : resultReady ? times.endsAt : revealing ? times.resultAt : times.revealAt;
  const remaining = Math.ceil(Math.max(0, boundary - now) / 1000);

  return (
    <SignalCard>
      <style>{`
        @keyframes dt-result-highlight {
          from { transform: scale(.96); filter: brightness(1.5); }
          to { transform: scale(1); filter: brightness(1); }
        }
      `}</style>
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] px-4 py-4 sm:px-7">
        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-xl border border-amber-300/25 bg-amber-300/[0.08] text-xs font-black text-amber-200">{BRAND_NAME}</span>
          <h1 className="font-[family-name:var(--font-orbitron)] text-sm font-extrabold uppercase tracking-wider sm:text-base">Dragon Tiger Results</h1>
        </div>
        <Link href="/?game=dragon-tiger" prefetch={false} className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-3 py-2 text-xs font-semibold text-white/80 hover:bg-white/10">
          Open table <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
        </Link>
      </header>

      <div className="grid lg:grid-cols-[1fr_220px]">
        <section className="min-w-0 px-4 py-5 sm:px-7 sm:py-6" aria-labelledby="result-title">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 id="result-title" className="text-sm font-semibold">{resultTitle}</h2>
            {selected !== null && (
              <button type="button" onClick={() => setSelected(null)} className="text-xs font-semibold text-amber-200 hover:underline">
                Back to live
              </button>
            )}
          </div>
          <div
            className="overflow-hidden rounded-3xl border border-white/10 bg-[#0d1019]"
            style={{ "--dt-result-accent": accent, "--dt-result-glow": `${accent}45` } as CSSProperties}
          >
            <div role="status" className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 border-b border-white/10 bg-gradient-to-r from-[var(--dt-result-glow)] to-transparent px-3 py-3 sm:px-4">
              <span className="flex items-center gap-2 text-lg font-black text-[color:var(--dt-result-accent)]">
                <ResultIcon className="h-5 w-5 shrink-0" aria-hidden="true" />
                {result.winner === "tie" ? "Tie" : `${LABEL[result.winner]} wins`}
              </span>
              <span className="font-mono text-xs text-white/75">DT-{resultNumber}</span>
            </div>
            <div key={`${selected}-${resultNumber}`} className="grid grid-cols-2 gap-2 p-2">
              <ResultCard side="dragon" card={result.dragonCard} winner={result.winner} />
              <ResultCard side="tiger" card={result.tigerCard} winner={result.winner} />
            </div>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2">
            {ROUND_BUTTONS.map(({ mode, label }) => (
              <button
                key={mode}
                type="button"
                onClick={() => setSelected(mode)}
                aria-pressed={selected === mode}
                className="text-balance rounded-xl border border-amber-300/25 bg-amber-300/[0.08] px-2 py-2.5 text-xs font-semibold leading-tight text-amber-100 hover:bg-amber-300/[0.16] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-200 aria-pressed:bg-amber-200 aria-pressed:text-[#1c160b]"
              >
                {label}
              </button>
            ))}
          </div>
        </section>

        <aside className="border-t border-white/[0.08] bg-white/[0.015] px-4 py-5 sm:px-7 lg:border-l lg:border-t-0 lg:px-5" aria-label="Table clock">
          <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold"><Clock3 className="h-4 w-4 text-amber-200" aria-hidden /> Table clock</h2>
          <div className="grid grid-cols-2 gap-2 lg:grid-cols-1">
            <SignalTile label="Active round" value={`DT-${liveRound}`} />
            <SignalTile label="Phase" value={`${phase} · ${remaining}s`} accent={betting} />
            <SignalTile label="UTC time" value={UTC_TIME.format(now)} />
          </div>
        </aside>
      </div>

      <section className="border-t border-white/[0.08] px-4 py-4 sm:px-7" aria-labelledby="recent-title">
        <h2 id="recent-title" className="mb-2 text-sm font-semibold">Recent results</h2>
        <ol className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {Array.from({ length: Math.min(6, latest + 1) }, (_, index) => {
            const number = latest - index;
            const winner = dtRoundOutcome(number).winner;
            return (
              <li key={number}>
                <button
                  type="button"
                  onClick={() => setSelected(number)}
                  aria-pressed={selected === number || (selected === null && resultNumber === number)}
                  className="flex w-full items-center gap-2 rounded-xl border border-white/[0.08] bg-white/[0.025] px-3 py-2 text-left hover:bg-white/[0.07] aria-pressed:border-amber-300/30"
                >
                  <span className="flex-1 font-mono text-xs text-white/70">DT-{number}</span>
                  <span className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${RESULT_COLOR[winner]}`}>{LABEL[winner]}</span>
                  <ChevronRight className="h-3.5 w-3.5 text-white/35" aria-hidden />
                </button>
              </li>
            );
          })}
        </ol>
      </section>
    </SignalCard>
  );
}
