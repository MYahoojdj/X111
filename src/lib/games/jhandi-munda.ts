// Jhandi Munda — six dice, each showing one of six symbols. Client-safe: shared
// by the server action and the future UI so the displayed odds and payouts stay
// aligned. For a chosen symbol, its match count follows Binomial(6, 1/6).

export const JHANDI_SYMBOLS = ["heart", "spade", "diamond", "club", "flag", "crown"] as const;

export type JhandiSymbol = (typeof JHANDI_SYMBOLS)[number];

// Index = number of matching dice (0..6). A 1x result returns the stake only.
export const JHANDI_PAYTABLE = [0, 1, 2, 2.5, 3.5, 6, 50] as const;
export const JHANDI_HOUSE_EDGE = 0.029;

export function isJhandiSymbol(value: unknown): value is JhandiSymbol {
  return typeof value === "string" && (JHANDI_SYMBOLS as readonly string[]).includes(value);
}

function comb(n: number, r: number): number {
  if (r < 0 || r > n) return 0;
  const k = Math.min(r, n - r);
  let result = 1;
  for (let i = 1; i <= k; i++) result = (result * (n - k + i)) / i;
  return result;
}

/** P(matches = k), k = 0..6, for six independent dice and one chosen symbol. */
export function jhandiMatchProbabilities(): number[] {
  const hit = 1 / JHANDI_SYMBOLS.length;
  const miss = 1 - hit;
  return Array.from(
    { length: 7 },
    (_, k) => comb(6, k) * hit ** k * miss ** (6 - k),
  );
}

export function jhandiMultiplier(k: number): number {
  return Number.isInteger(k) && k >= 0 && k < JHANDI_PAYTABLE.length
    ? JHANDI_PAYTABLE[k]
    : 0;
}

/** Exact natural expected return for the configured paytable. */
export function jhandiRtp(): number {
  return jhandiMatchProbabilities().reduce(
    (rtp, probability, k) => rtp + probability * jhandiMultiplier(k),
    0,
  );
}
