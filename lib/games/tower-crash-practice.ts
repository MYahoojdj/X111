import type { BlockPalette } from "./tower-crash/tower-models";
export type PracticePlacement = { floor: number; x: number; palette: BlockPalette; perfect: boolean };
export const PRACTICE_PALETTES: BlockPalette[] = ["green", "yellow", "red", "charcoal", "blue"];
export function practiceDrop(placements: readonly PracticePlacement[], releaseX: number, combo: number) {
  const supportX = placements.at(-1)?.x ?? 0;
  const offset = Math.abs(releaseX - supportX);
  const perfect = offset <= .06;
  const x = perfect ? supportX : releaseX;
  const overlap = Math.max(0, 1 - Math.abs(x - supportX));
  const stack = [...placements.map((p) => p.x), x];
  const supported = stack.every((baseX, index) => {
    const above = stack.slice(index), centre = above.reduce((sum, value) => sum + value, 0) / above.length;
    return Math.abs(centre - baseX) <= .45;
  });
  const safe = overlap >= .55 && supported;
  const nextCombo = safe && perfect ? Math.min(10, combo + 1) : 0;
  const floor = placements.length + 1;
  return { safe, perfect: safe && perfect, combo: nextCombo, points: safe ? 100 + 50 * nextCombo : 0,
    placement: { floor, x, palette: PRACTICE_PALETTES[(floor - 1) % PRACTICE_PALETTES.length], perfect: safe && perfect } };
}
