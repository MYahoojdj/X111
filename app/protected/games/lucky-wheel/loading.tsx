"use client";

import { GameLoadingScreen, useGameLoader } from "@/components/games/game-loading-screen";

export default function LuckyWheelLoading() {
  const progress = useGameLoader(false);
  return <GameLoadingScreen gameId="lucky-wheel" progress={progress} />;
}
