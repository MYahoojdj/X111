export const CRYPTO_NETWORKS = {
  TRC20: { label: "Tron (TRC20)", contract: "TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t" },
  ERC20: { label: "Ethereum (ERC20)", contract: "0xdAC17F958D2ee523a2206206994597C13D831ec7" },
} as const;

export type CryptoNetwork = keyof typeof CRYPTO_NETWORKS;
export type CryptoWalletMode = "primary" | "standby" | "disabled";
export const CRYPTO_QUOTE_STATUS = "awaiting_payment";
export const MIN_CRYPTO_DEPOSIT = 5;
export const MAX_CRYPTO_DEPOSIT = 20_000;
export type CryptoDepositCurrency = "PKR" | "USDT";
export type CryptoDepositMethod = { network: CryptoNetwork; rate: string };

export type CryptoQuote = {
  network: CryptoNetwork;
  address: string;
  amount: string;
  rate: string;
  expiresAt: string;
};
export type CryptoCheckout = CryptoQuote & {
  id: string;
  pkr: string;
  bonus: number;
  createdAt: string;
  qrImage: string | null;
};

export function isCryptoNetwork(value: unknown): value is CryptoNetwork {
  return value === "TRC20" || value === "ERC20";
}

export function isCryptoWalletMode(value: unknown): value is CryptoWalletMode {
  return value === "primary" || value === "standby" || value === "disabled";
}

export function normalizeCryptoHash(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const hash = value.trim().toLowerCase().replace(/^0x/, "");
  return /^[a-f0-9]{64}$/.test(hash) ? hash : null;
}

export function isCryptoRate(value: unknown): value is string {
  return typeof value === "string" && /^\d{1,5}(\.\d{1,2})?$/.test(value) &&
    Number(value) >= 1;
}

export function getCryptoDepositLimits(rate: string) {
  const rateCents = Math.round(Number(rate) * 100);
  return {
    minPkr: MIN_CRYPTO_DEPOSIT * rateCents / 100,
    maxUsdt: Math.floor(MAX_CRYPTO_DEPOSIT * 10_000 / rateCents) / 100,
  };
}

export function cryptoDepositPkr(amount: number, currency: CryptoDepositCurrency, rate: string) {
  if (currency === "PKR") return amount;
  const usdtCents = Math.round(amount * 100);
  const rateCents = Math.round(Number(rate) * 100);
  return Math.round(usdtCents * rateCents / 100) / 100;
}

export function getCryptoQuote(metadata: unknown): CryptoQuote | null {
  if (!metadata || typeof metadata !== "object" || !("crypto_quote" in metadata)) return null;
  const data = metadata.crypto_quote as Partial<CryptoQuote> | null;
  return data && isCryptoNetwork(data.network) && typeof data.address === "string" &&
    typeof data.amount === "string" && /^\d+\.\d{6}$/.test(data.amount) &&
    isCryptoRate(data.rate) && typeof data.expiresAt === "string" &&
    Number.isFinite(Date.parse(data.expiresAt)) ? data as CryptoQuote : null;
}

export function nextCryptoAmount(pkr: string, rate: string, used: ReadonlySet<string | undefined>, requestedUsdt?: number): string | null {
  const cents = BigInt(pkr.replace(".", ""));
  const rateCents = BigInt(Number(rate).toFixed(2).replace(".", ""));
  const base = (cents * BigInt(1_000_000) + rateCents - BigInt(1)) / rateCents;
  const requestedUnits = BigInt(Math.round((requestedUsdt ?? 0) * 1_000_000));
  const firstUnits = base > requestedUnits ? base : requestedUnits;
  // Each open quote at the same address needs its own exact amount.
  for (let offset = BigInt(0); offset < BigInt(1000); offset++) {
    const units = firstUnits + offset;
    const exact = `${units / BigInt(1_000_000)}.${String(units % BigInt(1_000_000)).padStart(6, "0")}`;
    if (!used.has(exact)) return exact;
  }
  return null;
}
