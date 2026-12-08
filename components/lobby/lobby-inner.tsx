"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { DoorOpen, X } from "lucide-react";
import { useFinanceDrawer } from "@/components/protected/finance-drawer-provider";
import { useAuthModal } from "@/components/auth/auth-modal-provider";
import { LobbyHeader } from "@/components/protected/lobby-header";
import { LobbyGrid } from "./lobby-grid";
import { GameView, preloadGame } from "./game-view";
import { GameExitProvider } from "./game-exit-context";
import { gameLobbyHref, gameTitle, parseGameParam, type GameSlug, type RegistryGame } from "@/lib/games-catalogue";
import { Nex11Button } from "@/components/ui/nex11-button";
import { GameResultFxLayer } from "@/components/games/game-result-fx";

type Promos = {
  banner: React.ComponentProps<typeof LobbyGrid>["banner"];
  toast: React.ComponentProps<typeof LobbyGrid>["toast"];
  modal: React.ComponentProps<typeof LobbyGrid>["modal"];
};

export function LobbyInner({
  isLoggedIn,
  playerId,
  email,
  initialGame,
  serverBalance,
  userName,
  avatarUrl,
  promos,
  games,
}: {
  isLoggedIn: boolean;
  playerId?: string;
  email?: string;
  initialGame: GameSlug | null;
  serverBalance: number;
  userName?: string;
  avatarUrl?: string;
  promos: Promos;
  games: RegistryGame[];
}) {
  const { balance, refresh } = useFinanceDrawer();
  const { openAuth } = useAuthModal();
  const [exitConfirm, setExitConfirm] = useState(false);

  // Only "live" games are openable. coming_soon / maintenance / hidden are blocked
  // here (and the server actions reject them too — this is just the UX layer).
  const liveSlugs = useMemo(
    () => new Set(games.filter((g) => g.status === "live").map((g) => g.slug)),
    [games],
  );
  const canPlay = useCallback((slug: GameSlug | null): slug is GameSlug => !!slug && liveSlugs.has(slug), [liveSlugs]);

  // Active game is client state (instant, no route navigation); the URL is kept
  // in sync via the History API so links/refresh/back still work.
  const [activeGame, setActiveGame] = useState<GameSlug | null>(
    isLoggedIn && canPlay(initialGame) ? initialGame : null,
  );
  const activeGameRef = useRef<GameSlug | null>(activeGame);
  useEffect(() => { activeGameRef.current = activeGame; }, [activeGame]);

  // Sync the active game with what the server resolved from the URL:
  //  • logged-out + ?game=<live> → prompt login (with a return path) and clean the URL
  //  • logged-in → open whatever the URL asked for, if it's a live game
  useEffect(() => {
    if (!isLoggedIn) {
      if (canPlay(initialGame)) {
        openAuth("login", { next: gameLobbyHref(initialGame) });
        window.history.replaceState(window.history.state, "", "/");
      }
      return;
    }
    setActiveGame(canPlay(initialGame) ? initialGame : null);
  }, [isLoggedIn, initialGame, openAuth, canPlay]);

  const openGame = useCallback(
    (slug: GameSlug) => {
      // Never open a non-live game, even from a stale link or the header menu.
      if (!liveSlugs.has(slug)) return;
      if (!isLoggedIn) {
        openAuth("login", { next: gameLobbyHref(slug) });
        return;
      }
      preloadGame(slug);
      setExitConfirm(false);
      setActiveGame(slug);
      window.history.pushState({ ...window.history.state, nex11Game: slug }, "", gameLobbyHref(slug));
      refresh();
    },
    [isLoggedIn, openAuth, refresh, liveSlugs],
  );

  const closeGame = useCallback(() => {
    // Fullscreen belongs to the game, not the lobby — drop it on the way out.
    if (document.fullscreenElement) document.exitFullscreen?.().catch(() => { });
    setActiveGame(null);
    setExitConfirm(false);
    // Replace (not push) so the in-app back button doesn't leave a dangling
    // "/?game=…" entry that browser-back would reopen.
    window.history.replaceState(window.history.state, "", "/");
    refresh();
  }, [refresh]);

  const requestCloseGame = useCallback(() => {
    if (activeGameRef.current) setExitConfirm(true);
  }, []);

  useEffect(() => {
    window.dispatchEvent(new CustomEvent("nex11:game-view", { detail: !!activeGame }));
    if (!activeGame) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = previous; };
  }, [activeGame]);

  useEffect(() => {
    if (!activeGame) return;
    const onKey = (event: KeyboardEvent) => {
      if (!event.defaultPrevented && event.key === "Escape" && !document.fullscreenElement) requestCloseGame();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [activeGame, requestCloseGame]);

  // Sync with browser back/forward.
  useEffect(() => {
    if (!isLoggedIn) return;
    const onPop = () => {
      const g = new URLSearchParams(window.location.search).get("game");
      const current = activeGameRef.current;
      if (current && !g) {
        window.history.pushState({ ...window.history.state, nex11Game: current }, "", gameLobbyHref(current));
        setExitConfirm(true);
        return;
      }
      const slug = parseGameParam(g);
      const next = canPlay(slug) ? slug : null;
      if (next) preloadGame(next);
      setActiveGame(next);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [isLoggedIn, canPlay]);

  const liveBalance = balance ?? serverBalance;

  return (
    <>
      <div className="x111-player-layout relative flex min-h-[calc(100dvh-var(--player-nav-height))] flex-col bg-bp-bg font-bp-ui">
        <LobbyHeader
          email={email}
          userName={userName}
          avatarUrl={avatarUrl}
          serverBalance={serverBalance}
          isLoggedIn={isLoggedIn}
          onHome={() => { closeGame(); window.scrollTo({ top: 0 }); }}
        />
        <LobbyGrid
          isLoggedIn={isLoggedIn}
          playerId={playerId}
          gameOpen={Boolean(activeGame)}
          games={games}
          banner={promos.banner}
          toast={promos.toast}
          modal={promos.modal}
          onSelectGame={openGame}
          onPreloadGame={preloadGame}
        />
      </div>

      <AnimatePresence mode="wait">
        {activeGame && isLoggedIn && (
          <motion.div
            key={activeGame}
            role="dialog"
            aria-modal="true"
            aria-label={gameTitle(activeGame)}
            initial={{ opacity: 0, scale: 0.985, y: 18 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.99, y: 12 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            className="fixed inset-0 z-[70] flex justify-center overflow-hidden bg-[#030712]"
          >
            <div className="h-full w-full max-w-none overflow-y-auto bg-bp-bg shadow-[0_0_80px_rgba(0,0,0,0.7)]">
              <GameExitProvider onExit={closeGame}>
                <GameView
                  slug={activeGame}
                  initialBalance={liveBalance}
                  userName={userName}
                  avatarUrl={avatarUrl}
                />
              </GameExitProvider>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {exitConfirm && activeGame && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[160] grid place-items-center bg-[#070d17]/86 p-4 backdrop-blur-xl"
            onMouseDown={(event) => { if (event.target === event.currentTarget) setExitConfirm(false); }}
          >
            <motion.div
              initial={{ opacity: 0, y: 18, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 12, scale: 0.98 }}
              transition={{ duration: 0.2 }}
              className="relative w-full max-w-sm overflow-hidden rounded-[28px] border border-blue-300/[0.15] bg-[linear-gradient(155deg,rgba(19,33,53,0.98),rgba(10,17,29,0.99)_64%)] p-5 shadow-[0_32px_100px_rgba(0,0,0,0.82),0_0_48px_rgba(20,105,230,0.15),inset_0_1px_0_rgba(255,255,255,0.07)]"
              role="alertdialog"
              aria-labelledby="exit-game-title"
            >
              <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-blue-300/70 to-transparent" />
              <div className="flex items-start justify-between gap-4">
                <div className="grid h-12 w-12 place-items-center rounded-[16px] border border-blue-300/20 bg-blue-400/10 text-blue-200 shadow-[0_10px_28px_rgba(17,67,139,0.25)]">
                  <DoorOpen className="h-5 w-5" />
                </div>
                <Nex11Button onClick={() => setExitConfirm(false)} aria-label="Keep playing" variant="secondary" size="icon">
                  <X className="h-4 w-4" />
                </Nex11Button>
              </div>
              <h2 id="exit-game-title" className="mt-4 text-xl font-black text-white">Leave this game?</h2>
              <p className="mt-2 text-sm leading-6 text-white/50">Your current game screen will close and you’ll return to the lobby.</p>
              <div className="mt-5 grid grid-cols-2 gap-3">
                <Nex11Button onClick={() => setExitConfirm(false)} variant="secondary">Keep playing</Nex11Button>
                <Nex11Button onClick={closeGame}>Leave game</Nex11Button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
      <GameResultFxLayer />
    </>
  );
}
