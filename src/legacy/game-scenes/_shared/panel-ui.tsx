"use client";

import React from "react";

/**
 * Shared control-panel atoms for every in-game layout.
 * Desktop: the sheet is a single tall glass card on the LEFT (wrapper reverses the row).
 * Mobile: the sheet is a raised rounded-t-[32px] panel with a grab bar under the scene.
 */

// Outer controls container (apply with className={CONTROL_SHEET}).
export const CONTROL_SHEET =
  "relative z-10 flex w-full flex-shrink-0 flex-col gap-4 overflow-y-auto rounded-t-[32px] border-t border-white/[0.12] bg-[linear-gradient(180deg,rgba(16,30,64,0.94)_0%,rgba(7,13,30,0.98)_100%)] px-5 pb-5 pt-7 shadow-[0_-18px_50px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.08)] backdrop-blur-xl before:pointer-events-none before:absolute before:left-1/2 before:top-2.5 before:h-1 before:w-11 before:-translate-x-1/2 before:rounded-full before:bg-white/25 before:content-[''] sm:px-8 lg:my-3 lg:ml-6 lg:mr-0 lg:w-[400px] lg:flex-none lg:rounded-[32px] lg:border lg:p-6 lg:pt-6 lg:shadow-[0_24px_70px_rgba(0,0,0,0.5),inset_0_1px_0_rgba(255,255,255,0.1)] lg:before:hidden";

// A divider-separated section inside the sheet (replaces separate bordered boxes).
export function ControlCard({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={`flex-shrink-0 border-b border-white/[0.07] pb-5 last:border-b-0 ${className}`}>
      {children}
    </section>
  );
}

export function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <div className="mb-3 text-[11px] font-bold uppercase tracking-[2.5px] text-white/45">{children}</div>
  );
}

// Two-way segmented pill with a sliding blue thumb.
export function SegmentedToggle<T extends string>({
  options,
  value,
  onChange,
  disabled = false,
}: {
  options: [{ id: T; label: React.ReactNode }, { id: T; label: React.ReactNode }];
  value: T;
  onChange: (v: T) => void;
  disabled?: boolean;
}) {
  const first = value === options[0].id;
  return (
    <div className="relative grid grid-cols-2 rounded-full border border-white/[0.06] bg-black/40 p-1.5">
      <div
        className={`absolute bottom-1.5 top-1.5 rounded-full bg-gradient-to-b from-[#4aa3ff] to-[#0b63d6] shadow-[0_4px_18px_rgba(43,140,255,0.5),inset_0_1px_0_rgba(255,255,255,0.3)] transition-all duration-300 ${first ? "left-1.5 right-[50%]" : "left-[50%] right-1.5"}`}
      />
      {options.map((o) => (
        <button
          type="button"
          key={o.id}
          onClick={() => onChange(o.id)}
          disabled={disabled}
          className={`relative z-[1] flex min-h-[44px] items-center justify-center gap-2 rounded-full bg-transparent py-3 text-[16px] font-extrabold uppercase tracking-wider transition-colors disabled:cursor-not-allowed ${value === o.id ? "text-[#ffffff]" : "text-white/55"}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

// Round quick-chips.
export function ChipRow({
  values,
  selected,
  onSelect,
  disabled = false,
  format = (v: number) => (v >= 1000 ? `${v / 1000}k` : String(v)),
}: {
  values: number[];
  selected: number;
  onSelect: (v: number) => void;
  disabled?: boolean;
  format?: (v: number) => string;
}) {
  return (
    <div className="grid grid-cols-4 gap-2">
      {values.map((p) => (
        <button
          type="button"
          key={p}
          onClick={() => onSelect(p)}
          disabled={disabled}
          className={`min-h-[44px] rounded-full border py-2 font-bp-mono text-[16px] font-bold transition-all disabled:cursor-not-allowed disabled:opacity-60 ${selected === p
            ? "border-bp-accent/60 bg-bp-accent/25 text-white shadow-[0_0_18px_rgba(43,140,255,0.35)]"
            : "border-white/[0.07] bg-white/[0.04] text-white/75 hover:bg-white/[0.08]"
            }`}
        >
          {format(p)}
        </button>
      ))}
    </div>
  );
}

export function StatTile({
  label,
  value,
  accent = false,
}: {
  label: string;
  value: string;
  accent?: boolean;
}) {
  return (
    <div className="rounded-[22px] border border-white/[0.08] bg-gradient-to-b from-white/[0.08] to-white/[0.02] px-2 py-3 text-center shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]">
      <div className="text-[10px] font-semibold uppercase tracking-[1.5px] text-white/40">{label}</div>
      <div className={`mt-1 font-bp-mono text-[17px] font-bold tabular-nums sm:text-[19px] ${accent ? "text-bp-accent" : "text-white"}`}>
        {value}
      </div>
    </div>
  );
}

export function StatTiles({
  items,
}: {
  items: { label: string; value: string; accent?: boolean }[];
}) {
  return (
    <div className="grid grid-cols-3 gap-2">
      {items.map((s) => (
        <StatTile key={s.label} {...s} />
      ))}
    </div>
  );
}

// Full-width tall primary pill with blue gradient + glow.
export function ActionButton({
  children,
  className = "",
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      {...rest}
      className={`flex-1 rounded-full bg-gradient-to-r from-[#4aa3ff] via-bp-accent to-[#0b63d6] py-[18px] font-bp-ui text-[16px] font-black uppercase tracking-[2px] text-[#ffffff] shadow-[0_10px_30px_rgba(43,140,255,0.5),inset_0_1px_0_rgba(255,255,255,0.35)] transition-all hover:brightness-110 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50 ${className}`}
    >
      {children}
    </button>
  );
}

// Back-compat names used by games that previously defined these locally.
export const GlassPanel = ControlCard;
export const StatCard = StatTile;
