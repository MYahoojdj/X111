"use client";

import { SEVEN_COMBOS, type SevenSide } from "@/lib/games/lucky-seven";

export const SIDE_META: Record<
  SevenSide,
  { label: string; range: string; bar: string; text: string; key: string }
> = {
  under: { label: "Under 7", range: "2–6", bar: "bg-sky-400", text: "text-sky-300", key: "1" },
  seven: { label: "Seven", range: "7", bar: "bg-rose-500", text: "text-rose-300", key: "2" },
  over: { label: "Over 7", range: "8–12", bar: "bg-violet-400", text: "text-violet-300", key: "3" },
};

const ORDER: SevenSide[] = ["under", "seven", "over"];
const TOTALS = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

function zoneOf(total: number): SevenSide {
  return total < 7 ? "under" : total > 7 ? "over" : "seven";
}

/** 15 / 6 / 15 split of the 36 equally likely outcomes. */
export function ProbabilityBar({ picked, landed }: { picked: SevenSide; landed: SevenSide | null }) {
  return (
    <div
      className="flex h-9 w-full gap-0.5 overflow-hidden rounded-full"
      role="img"
      aria-label="Outcome split of 36 combinations: 15 under 7, 6 exactly 7, 15 over 7"
    >
      {ORDER.map((s) => (
        <div
          key={s}
          style={{ flexGrow: SEVEN_COMBOS[s], flexBasis: 0 }}
          className={`relative flex items-center justify-center font-bp-mono text-[12px] font-bold tabular-nums text-black/80 transition-opacity duration-300 ${SIDE_META[s].bar} ${
            picked === s ? "opacity-100" : "opacity-30"
          } ${landed === s ? "ring-2 ring-inset ring-white" : ""}`}
        >
          {SEVEN_COMBOS[s]}
          <span className="ml-0.5 text-[10px] font-semibold opacity-70">/36</span>
        </div>
      ))}
    </div>
  );
}

/** 2–12 distribution; the landed total is flagged once the dice settle. */
export function TotalStrip({ picked, landedTotal }: { picked: SevenSide; landedTotal: number | null }) {
  return (
    <div className="w-full" role="img" aria-label="Distribution of dice totals from 2 to 12">
      <div className="grid grid-cols-11 gap-1">
        {TOTALS.map((t) => (
          <div key={t} className="flex h-3 items-end justify-center text-[10px] leading-none text-white" aria-hidden="true">
            {landedTotal === t ? "▼" : ""}
          </div>
        ))}
      </div>
      <div className="grid h-12 grid-cols-11 items-end gap-1">
        {TOTALS.map((t) => {
          const z = zoneOf(t);
          const ways = 6 - Math.abs(7 - t);
          return (
            <div
              key={t}
              style={{ height: `${(ways / 6) * 100}%` }}
              className={`rounded-t-[4px] transition-opacity duration-300 ${SIDE_META[z].bar} ${
                picked === z ? "opacity-90" : "opacity-25"
              } ${landedTotal === t ? "!opacity-100 ring-2 ring-white" : ""}`}
            />
          );
        })}
      </div>
      <div className="mt-1 grid grid-cols-11 gap-1 font-bp-mono text-[11px] tabular-nums text-white/45" aria-hidden="true">
        {TOTALS.map((t) => (
          <span key={t} className={`text-center ${landedTotal === t ? "font-bold text-white" : ""}`}>
            {t}
          </span>
        ))}
      </div>
    </div>
  );
}
