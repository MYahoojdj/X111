"use client";

import { useId } from "react";

const PIP_LAYOUT: Record<number, [number, number][]> = {
  1: [[50, 50]],
  2: [[28, 28], [72, 72]],
  3: [[28, 28], [50, 50], [72, 72]],
  4: [[28, 28], [72, 28], [28, 72], [72, 72]],
  5: [[28, 28], [72, 28], [50, 50], [28, 72], [72, 72]],
  6: [[28, 28], [72, 28], [28, 50], [72, 50], [28, 72], [72, 72]],
};

/** Flat SVG die — used by the no-WebGL fallback and the result banner. */
export function DieFace({
  value,
  size = 28,
  className = "",
}: {
  value: number;
  size?: number;
  className?: string;
}) {
  const id = useId();
  const pips = PIP_LAYOUT[value] ?? [];
  return (
    <svg
      viewBox="0 0 100 100"
      width={size}
      height={size}
      className={className}
      role="img"
      aria-label={`Die showing ${value}`}
    >
      <defs>
        <linearGradient id={`${id}-b`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#d11c40" />
          <stop offset="1" stopColor="#8a0c26" />
        </linearGradient>
      </defs>
      <rect x="4" y="4" width="92" height="92" rx="20" fill={`url(#${id}-b)`} />
      <rect x="4" y="4" width="92" height="92" rx="20" fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth="2" />
      {pips.map(([x, y]) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r={value === 1 ? 14 : 9.5} fill="#fff7f0" />
      ))}
    </svg>
  );
}
