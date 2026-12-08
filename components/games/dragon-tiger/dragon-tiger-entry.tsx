"use client";

import Image from "next/image";
import { useEffect, useState, type ComponentProps } from "react";
import { useGameExit } from "@/components/lobby/game-exit-context";

export const DRAGON_TIGER_ENTRY_IMAGES = {
  arena: "/games/dragon-tiger/bg-table.webp",
  dragon: "/games/dragon-tiger/dragon-hero.webp",
  tiger: "/games/dragon-tiger/tiger-hero.webp",
};

export function loadDragonTigerGame() {
  return import("./dragon-tiger-game").then((module) => module.DragonTigerGame);
}

const MIN_LOADING_MS = 5_000;
const MAX_LOADING_MS = 10_000;
type GameComponent = Awaited<ReturnType<typeof loadDragonTigerGame>>;
type EntryState =
  | { status: "loading"; progress: number }
  | { status: "ready"; Game: GameComponent }
  | { status: "error" };

export function DragonTigerEntry(props: ComponentProps<GameComponent>) {
  const exitGame = useGameExit();
  const [attempt, setAttempt] = useState(0);
  const [entry, setEntry] = useState<EntryState>({ status: "loading", progress: 0 });

  useEffect(() => {
    const startedAt = performance.now();
    let active = true;
    // undefined is still loading. null is a failed import.
    let game: GameComponent | null | undefined;

    function stop() {
      active = false;
      window.clearInterval(interval);
      window.clearTimeout(minimum);
      window.clearTimeout(deadline);
    }

    function update() {
      if (!active) return;
      const elapsed = performance.now() - startedAt;
      if (elapsed >= MAX_LOADING_MS || (elapsed >= MIN_LOADING_MS && game !== undefined)) {
        stop();
        setEntry(game ? { status: "ready", Game: game } : { status: "error" });
        return;
      }

      const firstStage = Math.min(1, elapsed / MIN_LOADING_MS) * (game ? 100 : 90);
      const remainingStage = Math.max(0, elapsed - MIN_LOADING_MS) / (MAX_LOADING_MS - MIN_LOADING_MS) * 9;
      setEntry({ status: "loading", progress: Math.min(99, Math.floor(firstStage + remainingStage)) });
    }

    const interval = window.setInterval(update, 80);
    const minimum = window.setTimeout(update, MIN_LOADING_MS);
    const deadline = window.setTimeout(update, MAX_LOADING_MS);

    void loadDragonTigerGame().then((Game) => {
      if (performance.now() - startedAt < MAX_LOADING_MS) game = Game;
      update();
    }, () => {
      game = null;
      update();
    });

    return stop;
  }, [attempt]);

  if (entry.status === "ready") {
    const { Game } = entry;
    return <Game {...props} />;
  }

  function retry() {
    setEntry({ status: "loading", progress: 0 });
    setAttempt((value) => value + 1);
  }

  return (
    <div
      data-app-width="wide"
      className="relative flex min-h-dvh w-full items-center justify-center overflow-hidden bg-[#050811] px-3 py-5 text-white sm:px-6"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_15%_45%,rgba(15,105,161,0.23),transparent_46%),radial-gradient(ellipse_at_85%_45%,rgba(193,71,23,0.2),transparent_46%)]"
      />
      <section
        aria-labelledby="dragon-tiger-entry-title"
        className="relative w-full max-w-5xl overflow-hidden rounded-2xl border border-white/15 bg-[#0a0c14] shadow-[0_30px_100px_rgba(0,0,0,0.65)] sm:rounded-[30px]"
      >
        <div className="relative isolate grid h-[clamp(11rem,51dvh,29rem)] place-items-center overflow-hidden">
          <Image
            src={DRAGON_TIGER_ENTRY_IMAGES.arena}
            alt=""
            fill
            unoptimized
            className="object-cover object-[center_24%]"
            draggable={false}
          />
          <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-[#0a0c14] via-transparent to-black/25" />
          <Image
            src={DRAGON_TIGER_ENTRY_IMAGES.dragon}
            alt=""
            width={667}
            height={1000}
            unoptimized
            className="pointer-events-none absolute -left-[6%] bottom-[-14%] h-[114%] w-[55%] object-contain object-left-bottom drop-shadow-[0_0_30px_rgba(14,165,233,0.35)] sm:left-0"
            draggable={false}
          />
          <Image
            src={DRAGON_TIGER_ENTRY_IMAGES.tiger}
            alt=""
            width={667}
            height={1000}
            unoptimized
            className="pointer-events-none absolute -right-[6%] bottom-[-20%] h-[119%] w-[55%] object-contain object-right-bottom drop-shadow-[0_0_30px_rgba(249,115,22,0.35)] sm:right-0"
            draggable={false}
          />
          <div aria-hidden="true" className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(4,7,13,0.9)_0%,rgba(4,7,13,0.55)_26%,transparent_64%)]" />
          <h1
            id="dragon-tiger-entry-title"
            className="relative flex flex-col items-center font-bp-ui text-[clamp(2rem,8vw,5rem)] font-black uppercase italic leading-[0.88] tracking-tight drop-shadow-[0_4px_8px_rgba(0,0,0,0.95)]"
          >
            <span className="bg-gradient-to-b from-white to-sky-400 bg-clip-text text-transparent">Dragon</span>
            <span className="my-1 text-[0.31em] not-italic tracking-[0.18em] text-white/80">vs</span>
            <span className="bg-gradient-to-b from-amber-100 to-orange-500 bg-clip-text text-transparent">Tiger</span>
          </h1>
        </div>

        <div className="mx-auto w-full max-w-lg px-5 pb-6 pt-2 sm:px-8 sm:pb-8 sm:pt-4">
          {entry.status === "loading" ? (
            <>
              <div className="mb-2 flex items-center justify-between text-xs font-semibold sm:text-sm">
                <span className="text-white/80">Loading table</span>
                <span aria-hidden="true" className="font-bp-mono tabular-nums text-white/80">{entry.progress}%</span>
              </div>
              <div
                role="progressbar"
                aria-label="Dragon vs Tiger loading progress"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={entry.progress}
                className="h-2.5 overflow-hidden rounded-full border border-white/15 bg-black/65"
              >
                <div
                  className="h-full rounded-full bg-gradient-to-r from-sky-400 via-cyan-200 to-amber-400 transition-[width] duration-100 ease-linear motion-reduce:transition-none"
                  style={{ width: `${entry.progress}%` }}
                />
              </div>
            </>
          ) : (
            <div className="space-y-3 text-center">
              <p role="alert" className="text-sm font-semibold text-white/80">The table couldn’t load.</p>
              <div className="flex flex-wrap justify-center gap-2">
                <button type="button" onClick={retry} className="rounded-xl bg-amber-200 px-4 py-2 text-sm font-bold text-[#211707] hover:bg-amber-100">
                  Try again
                </button>
                {exitGame && (
                  <button type="button" onClick={exitGame} className="rounded-xl border border-white/20 px-4 py-2 text-sm font-semibold text-white/80 hover:bg-white/10">
                    Back to lobby
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
