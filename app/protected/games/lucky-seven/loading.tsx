"use client";

import { GameLoadingScreen, useGameLoader } from "@/components/games/game-loading-screen";

export default function LuckySevenLoading() {
  const progress = useGameLoader(false);
  return <GameLoadingScreen gameId="lucky-seven" progress={progress} />;
}
