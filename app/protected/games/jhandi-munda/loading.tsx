"use client";

import { GameLoadingScreen, useGameLoader } from "@/components/games/game-loading-screen";

export default function JhandiMundaLoading() {
  const progress = useGameLoader(false);
  return <GameLoadingScreen gameId="jhandi-munda" progress={progress} />;
}
