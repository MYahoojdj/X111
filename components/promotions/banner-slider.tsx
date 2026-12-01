"use client";

import { useState, useEffect, useRef } from "react";
import { PromotionBannerCard } from "./promotion-cards";
import type { PromotionData } from "./promotion-cards";
import { usePromoCta } from "@/lib/use-promo-cta";
import { playClick } from "@/lib/sound";

const SLIDE_MS = 4500;

export function BannerSlider({ promos }: { promos: PromotionData[] }) {
  const resolve = usePromoCta();
  const [idx, setIdx] = useState(0);
  const touchX = useRef<number | null>(null);

  // setTimeout: resets naturally whenever idx changes (manual or auto)
  useEffect(() => {
    if (promos.length <= 1) return;
    const id = setTimeout(
      () => setIdx((i) => (i + 1) % promos.length),
      SLIDE_MS,
    );
    return () => clearTimeout(id);
  }, [idx, promos.length]);

  const goTo = (next: number) => {
    const n = ((next % promos.length) + promos.length) % promos.length;
    if (n !== idx) { playClick(); setIdx(n); }
  };

  const onTouchStart = (e: React.TouchEvent) => {
    touchX.current = e.touches[0].clientX;
  };
  const onTouchEnd = (e: React.TouchEvent) => {
    if (touchX.current === null) return;
    const dx = touchX.current - e.changedTouches[0].clientX;
    if (Math.abs(dx) > 44) goTo(idx + (dx > 0 ? 1 : -1));
    touchX.current = null;
  };

  if (promos.length === 0) return null;

  if (promos.length === 1) {
    return (
      <PromotionBannerCard
        promo={promos[0]}
        onCtaClick={resolve(promos[0].cta_action)}
      />
    );
  }

  return (
    <div className="relative space-y-3">
      <div
        className="relative overflow-hidden rounded-[32px] border border-blue-500/25 shadow-[0_0_40px_rgba(34,117,236,0.16)]"
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
      >
        <div
          className="flex transition-transform duration-[500ms] ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform"
          style={{ transform: `translateX(-${idx * 100}%)` }}
        >
          {promos.map((p) => (
            <div key={p.id} className="min-w-full">
              {/* variant="inSlider" strips individual border/rounding — container owns them */}
              <PromotionBannerCard
                promo={p}
                onCtaClick={resolve(p.cta_action)}
                variant="inSlider"
              />
            </div>
          ))}
        </div>
        <span className="pointer-events-none absolute right-4 top-4 rounded-full bg-black/45 px-2.5 py-1 font-bp-mono text-[10px] font-bold tabular-nums text-white/80 backdrop-blur">
          {idx + 1} / {promos.length}
        </span>
      </div>

      {/* Segmented progress bars — the active one fills over the slide interval */}
      <style>{"@keyframes pn-slide-fill{from{width:0}to{width:100%}}"}</style>
      <div className="flex items-center gap-1.5 px-1">
        {promos.map((_, i) => (
          <button
            key={i}
            onClick={() => goTo(i)}
            aria-label={`Slide ${i + 1}`}
            className="relative h-1 flex-1 overflow-hidden rounded-full bg-white/[0.12]"
          >
            <span
              key={i === idx ? `a-${idx}` : `i-${i}`}
              className="absolute inset-y-0 left-0 rounded-full bg-blue-500"
              style={{
                width: i < idx ? "100%" : i === idx ? undefined : "0%",
                animation: i === idx ? `pn-slide-fill ${SLIDE_MS}ms linear forwards` : undefined,
              }}
            />
          </button>
        ))}
      </div>
    </div>
  );
}
