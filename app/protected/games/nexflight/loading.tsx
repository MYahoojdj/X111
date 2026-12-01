"use client";

import { GameLoadingScreen, useGameLoader } from "@/components/games/game-loading-screen";

export default function NexFlightLoading() {
  return <GameLoadingScreen gameId="nexflight" progress={useGameLoader(false)} />;
}
