"use client";

import { SkyRiseGame } from "@/components/games/skyrise/sky-rise-game";

export function X111FlyGame({ initialBalance, userName }: { initialBalance?: number; userName?: string }) {
  return <SkyRiseGame initialBalance={initialBalance} userName={userName} variant="nexflight" />;
}
