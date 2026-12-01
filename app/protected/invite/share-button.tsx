"use client";

import { useState } from "react";
import { Share2 } from "lucide-react";

export function ShareButton({ url, text, className = "" }: { url: string; text: string; className?: string }) {
  const [done, setDone] = useState(false);

  const share = async () => {
    try {
      if (typeof navigator !== "undefined" && navigator.share) {
        await navigator.share({ title: "X111", text, url });
      } else {
        await navigator.clipboard.writeText(url);
        setDone(true);
        window.setTimeout(() => setDone(false), 1800);
      }
    } catch {
      /* cancelled */
    }
  };

  return (
    <button
      type="button"
      onClick={share}
      className={`inline-flex items-center justify-center gap-2 rounded-full border border-white/15 bg-white/[0.06] px-5 py-3 text-sm font-bold text-white transition-transform active:scale-95 ${className}`}
    >
      <Share2 className="h-4 w-4" />
      {done ? "Copied" : "Share"}
    </button>
  );
}
