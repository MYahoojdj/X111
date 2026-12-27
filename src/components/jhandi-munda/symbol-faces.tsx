import type { JhandiSymbol } from "../../lib/games/jhandi-munda";

export const JHANDI_SYMBOL_LABELS: Record<JhandiSymbol, string> = {
  heart: "Heart",
  spade: "Spade",
  diamond: "Diamond",
  club: "Club",
  flag: "Flag",
  crown: "Crown",
};

const COLORS: Record<JhandiSymbol, string> = {
  heart: "#dc2626",
  spade: "#171717",
  diamond: "#dc2626",
  club: "#171717",
  flag: "#15803d",
  crown: "#c8922e",
};

// Spade and club are near-black for ivory die faces; on the dark UI (picker,
// history) they switch to ivory so they stay visible.
const DARK_SURFACE_COLORS: Partial<Record<JhandiSymbol, string>> = {
  spade: "#ece7f7",
  club: "#ece7f7",
};

export function SymbolFace({
  symbol,
  className = "",
  surface = "die",
}: {
  symbol: JhandiSymbol;
  className?: string;
  surface?: "die" | "dark";
}) {
  const color = (surface === "dark" ? DARK_SURFACE_COLORS[symbol] : undefined) ?? COLORS[symbol];
  const common = {
    fill: color,
    stroke: color,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
  };

  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 64 64"
      className={className}
      focusable="false"
    >
      {symbol === "heart" && (
        <path {...common} strokeWidth="2" d="M32 53C17 43 8 34 8 22.5 8 14.5 13.8 9 21.3 9c4.7 0 8.4 2.3 10.7 6.1C34.3 11.3 38 9 42.7 9 50.2 9 56 14.5 56 22.5 56 34 47 43 32 53Z" />
      )}
      {symbol === "diamond" && (
        <path {...common} strokeWidth="2" d="M32 6 54 32 32 58 10 32 32 6Z" />
      )}
      {symbol === "spade" && (
        <path {...common} strokeWidth="2" d="M32 7C26 17 10 25 10 38c0 7 5 12 12 12 4.2 0 7.8-2.2 10-5.6-.8 5.5-3 9.4-7 12.6h14c-4-3.2-6.2-7.1-7-12.6 2.2 3.4 5.8 5.6 10 5.6 7 0 12-5 12-12C54 25 38 17 32 7Z" />
      )}
      {symbol === "club" && (
        <g {...common} strokeWidth="2">
          <circle cx="32" cy="18" r="11" />
          <circle cx="19" cy="34" r="11" />
          <circle cx="45" cy="34" r="11" />
          <path d="M31 31c1 12-2 19-8 26h18c-6-7-9-14-8-26Z" />
        </g>
      )}
      {symbol === "flag" && (
        <g {...common} strokeWidth="4" fill="none">
          <path d="M17 57V8" />
          <path fill={COLORS.flag} strokeWidth="2" d="M19 10h31l-8 10 8 11H19Z" />
          <path d="M10 57h20" />
        </g>
      )}
      {symbol === "crown" && (
        <g {...common} strokeWidth="2">
          <path d="m9 19 13 10 10-18 10 18 13-10-6 29H15L9 19Z" />
          <path fill="#f6d27a" d="M17 51h30v6H17z" />
          <circle fill="#f6d27a" cx="9" cy="17" r="4" />
          <circle fill="#f6d27a" cx="32" cy="9" r="4" />
          <circle fill="#f6d27a" cx="55" cy="17" r="4" />
        </g>
      )}
    </svg>
  );
}
