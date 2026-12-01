"use client";

import { TowerIcon } from "./tower-icons";

type Props = {
  collectableLabel: string;
  pending?: "collect" | "build" | null;
  disabled?: boolean;
  canCollect?: boolean;
  canBuild?: boolean;
  buildLabel?: string;
  onCollect: () => void;
  onBuild: () => void;
};

const base = "relative min-h-12 flex-1 rounded-xl border-2 px-4 py-3 font-black tracking-wide text-white outline-none transition enabled:active:translate-y-1 disabled:cursor-not-allowed disabled:opacity-[0.55] focus-visible:ring-4 focus-visible:ring-white/80";

export function TowerControls({ collectableLabel, pending = null, disabled = false, canCollect = false, canBuild = true, buildLabel = "BUILD", onCollect, onBuild }: Props) {
  const locked = disabled || pending !== null;
  return <div className="flex w-full gap-3" aria-label="Tower actions">
    <button type="button" className={`${base} border-[#21354c] bg-[#148ecb] shadow-[0_6px_0_#21354c,inset_0_2px_0_#60c8f2]`} disabled={locked || !canCollect} aria-busy={pending === "collect"} onClick={onCollect}>
      <span className="flex items-center justify-center gap-2"><TowerIcon name="coin" className="size-5"/><span>{pending === "collect" ? "COLLECTING…" : `COLLECT ${collectableLabel}`}</span></span>
    </button>
    <button type="button" className={`${base} border-[#6f5017] bg-[#ffd23d] text-[#21354c] shadow-[0_6px_0_#6f5017,inset_0_2px_0_#fff0a1]`} disabled={locked || !canBuild} aria-busy={pending === "build"} onClick={onBuild}>
      <span className="flex items-center justify-center gap-2"><TowerIcon name="hook" className="size-5"/><span>{pending === "build" ? "BUILDING…" : buildLabel}</span></span>
    </button>
  </div>;
}
