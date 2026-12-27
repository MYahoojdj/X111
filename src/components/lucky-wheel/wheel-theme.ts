// Semantic slot colours (red / black / green are game meaning, not theme).
import type { WheelColor } from "../../lib/games/lucky-wheel";

export interface SlotPalette {
  base: string;
  hi: string;
  lo: string;
  /** Bright tone used for LEDs / glows / dots. */
  glow: string;
  label: string;
}

export const SLOT_PALETTE: Record<WheelColor, SlotPalette> = {
  red: { base: "#c4222f", hi: "#ef4b57", lo: "#7a111a", glow: "#ff4d5a", label: "Red" },
  black: { base: "#1c1f2b", hi: "#3b4057", lo: "#08090e", glow: "#d9dff0", label: "Black" },
  green: { base: "#10934f", hi: "#3fe08f", lo: "#07522b", glow: "#2cf0a0", label: "Green" },
};

export const COLOR_LABEL: Record<WheelColor, string> = {
  red: "Red",
  black: "Black",
  green: "Green",
};
