"use client";

import { useEffect, useState } from "react";
import type { PromotionData } from "./promotion-cards";
import { PromotionModalCard } from "./promotion-cards";
import { usePromoCta } from "@/lib/use-promo-cta";

function shouldShow(promo: PromotionData): boolean {
  const freq = promo.show_frequency ?? "always";

  if (freq === "always") return true;

  if (freq === "once") {
    const key = `promo_seen_${promo.id}`;
    if (sessionStorage.getItem(key)) return false;
    sessionStorage.setItem(key, "1");
    return true;
  }

  if (freq === "daily") {
    const key = `promo_daily_${promo.id}`;
    const today = new Date().toDateString();
    if (localStorage.getItem(key) === today) return false;
    localStorage.setItem(key, today);
    return true;
  }

  return true;
}

export function LobbyPromotionModals({ modals }: { modals: PromotionData[] }) {
  const resolve = usePromoCta();
  const [visible, setVisible] = useState<PromotionData | null>(null);

  useEffect(() => {
    const eligible = modals.find(shouldShow);
    if (eligible) setVisible(eligible);
  }, [modals]);

  if (!visible) return null;

  const ctaClick = resolve(visible.cta_action);

  return (
    <div className="x111-dialog-backdrop fixed inset-0 !-mt-4 z-50 flex items-center justify-center overflow-y-auto p-4" onClick={(event) => { if (event.target === event.currentTarget) setVisible(null); }}>
      <div role="dialog" aria-modal="true" aria-label={visible.title} className="my-auto w-full max-w-[420px]">
        <PromotionModalCard promo={visible} onCtaClick={ctaClick && (() => {
          setVisible(null);
          ctaClick();
        })} />
        <button
          type="button"
          onClick={() => setVisible(null)}
          className="x111-secondary x111-dialog-action mx-auto mt-3 flex min-w-36"
        >
          Dismiss
        </button>
      </div>
    </div>
  );
}
