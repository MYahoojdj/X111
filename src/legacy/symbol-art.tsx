"use client";

import { useEffect } from "react";
import Image from "./Image";
type SlotSymbol = "J" | "Q" | "K" | "A" | "GEM" | "BELL" | "SEVEN" | "WILD" | "SCATTER";

const SYMBOL_ASSET_PATHS: Record<SlotSymbol, string> = {
  J: "/games/nex-slots/symbols/j.svg",
  Q: "/games/nex-slots/symbols/q.svg",
  K: "/games/nex-slots/symbols/k.svg",
  A: "/games/nex-slots/symbols/a.svg",
  GEM: "/games/nex-slots/symbols/gem.svg",
  BELL: "/games/nex-slots/symbols/bell.svg",
  SEVEN: "/games/nex-slots/symbols/seven.svg",
  WILD: "/games/nex-slots/symbols/wild.svg",
  SCATTER: "/games/nex-slots/symbols/scatter.svg",
};

const SYMBOL_LABELS: Record<SlotSymbol, string> = {
  J: "J", Q: "Q", K: "K", A: "A",
  GEM: "Purple gem", BELL: "Golden bell", SEVEN: "Red seven",
  WILD: "Wild", SCATTER: "Nex scatter",
};

let symbolsPreloaded = false;

function preloadSymbolAssets() {
  if (symbolsPreloaded) return;
  symbolsPreloaded = true;
  Object.values(SYMBOL_ASSET_PATHS).forEach((href) => {
    const link = document.createElement("link");
    link.rel = "preload";
    link.as = "image";
    link.type = "image/svg+xml";
    link.href = href;
    document.head.appendChild(link);
  });
}

export function SymbolArt({ symbol, className = "h-full w-full" }: { symbol: SlotSymbol; className?: string }) {
  useEffect(preloadSymbolAssets, []);
  const label = SYMBOL_LABELS[symbol];
  return <Image src={SYMBOL_ASSET_PATHS[symbol]} alt={label} aria-label={label} width={128} height={128} unoptimized draggable={false} className={`${className} select-none object-contain`} />;
}
