import { createHash } from "node:crypto";
import { and, desc, eq, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { deposits, payment_accounts } from "@/lib/supabase/schema";
import { getOrCreateWallet } from "@/lib/actions/wallet";
import { calculateDepositBonus, fmtPkr, getDepositBonus } from "@/lib/finance-limits";
import {
  CRYPTO_QUOTE_STATUS, cryptoDepositPkr, getCryptoDepositLimits, getCryptoQuote, isCryptoNetwork,
  isCryptoRate, MAX_CRYPTO_DEPOSIT, MIN_CRYPTO_DEPOSIT, nextCryptoAmount,
  type CryptoCheckout, type CryptoDepositCurrency, type CryptoDepositMethod, type CryptoNetwork, type CryptoQuote,
} from "@/lib/crypto-deposits";

const BASE58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
const QUOTE_WINDOW_MS = 30 * 60_000;

export function validCryptoAddress(network: CryptoNetwork, address: string): boolean {
  if (network === "ERC20") return /^0x[a-f\d]{40}$/i.test(address) && !/^0x0{40}$/i.test(address);
  if (!/^T[1-9A-HJ-NP-Za-km-z]{33}$/.test(address)) return false;
  let decoded = BigInt(0);
  for (const digit of address) decoded = decoded * BigInt(58) + BigInt(BASE58.indexOf(digit));
  const bytes = Buffer.from(decoded.toString(16).padStart(50, "0"), "hex");
  if (bytes.length !== 25 || bytes[0] !== 0x41 || bytes.subarray(1, 21).every((byte) => byte === 0)) return false;
  const firstHash = createHash("sha256").update(bytes.subarray(0, 21)).digest();
  return bytes.subarray(21).equals(createHash("sha256").update(firstHash).digest().subarray(0, 4));
}

function readWallet(data: unknown) {
  const row = (data ?? {}) as Record<string, unknown>;
  if (row.crypto_mode !== "primary" || !isCryptoNetwork(row.network) ||
      typeof row.wallet_address !== "string" || !validCryptoAddress(row.network, row.wallet_address) ||
      !isCryptoRate(row.pkr_per_usdt)) return null;
  return {
    network: row.network,
    address: row.wallet_address,
    rate: row.pkr_per_usdt,
    qrImage: typeof row.qr_image === "string" ? row.qr_image : null,
  };
}

async function configuredWallets() {
  const rows = await db.select({ id: payment_accounts.id, credentials: payment_accounts.credentials })
    .from(payment_accounts)
    .where(and(eq(payment_accounts.gateway, "crypto_usdt"), eq(payment_accounts.is_active, true),
      eq(payment_accounts.is_deposit, true)))
    .orderBy(desc(payment_accounts.priority), payment_accounts.id);
  return rows.flatMap(({ id, credentials }) => {
    const wallet = readWallet(credentials);
    return wallet ? [{ id, ...wallet }] : [];
  });
}

export async function getCryptoDepositMethods() {
  const methods = new Map<CryptoNetwork, CryptoDepositMethod>();
  for (const { network, rate } of await configuredWallets()) {
    if (!methods.has(network)) methods.set(network, { network, rate });
  }
  return [...methods.values()].filter(({ rate }) => getCryptoDepositLimits(rate).minPkr <= MAX_CRYPTO_DEPOSIT);
}

function checkout(row: { id: string; amount: string; created_at: Date; metadata: unknown }): CryptoCheckout | null {
  const quote = getCryptoQuote(row.metadata);
  if (!quote) return null;
  const qr = (row.metadata as { crypto_qr?: unknown }).crypto_qr;
  return { ...quote, id: row.id, pkr: row.amount, bonus: getDepositBonus(row.metadata), createdAt: row.created_at.toISOString(),
    qrImage: typeof qr === "string" ? qr : null };
}

export async function listCryptoCheckouts(userId: string) {
  const rows = await db.select({ id: deposits.id, amount: deposits.amount, created_at: deposits.created_at, metadata: deposits.metadata })
    .from(deposits).where(and(eq(deposits.user_id, userId), eq(deposits.status, CRYPTO_QUOTE_STATUS)))
    .orderBy(desc(deposits.created_at)).limit(10);
  return rows.flatMap((row) => {
    const result = checkout(row);
    return result ? [result] : [];
  });
}

export async function createCryptoCheckout(userId: string, network: CryptoNetwork, value: number, currency: CryptoDepositCurrency) {
  const configured = (await configuredWallets()).find((wallet) => wallet.network === network);
  if (!configured) return null;
  const wallet = await getOrCreateWallet(userId);

  return db.transaction(async (tx) => {
    // Lock the destination while choosing an amount that identifies this request.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${"crypto-quote:" + network + ":" + configured.address.toLowerCase()}, 0))`);
    const [account] = await tx.select().from(payment_accounts).where(eq(payment_accounts.id, configured.id)).for("share");
    const current = readWallet(account?.credentials);
    if (!account?.is_active || !account.is_deposit || !current || current.network !== network ||
        current.address !== configured.address) return null;

    const { minPkr, maxUsdt } = getCryptoDepositLimits(current.rate);
    const principal = cryptoDepositPkr(value, currency, current.rate);
    if (principal < minPkr || (currency === "USDT" && value < MIN_CRYPTO_DEPOSIT)) {
      return { error: `Minimum crypto deposit is ${MIN_CRYPTO_DEPOSIT} USDT (${fmtPkr(minPkr)} before bonus on ${network}).` };
    }
    if (principal > MAX_CRYPTO_DEPOSIT || (currency === "USDT" && value > maxUsdt)) {
      return { error: `Maximum crypto deposit is ${fmtPkr(MAX_CRYPTO_DEPOSIT)} before bonus.` };
    }
    const pkr = principal.toFixed(2);
    const bonus = calculateDepositBonus(principal);
    const now = new Date();
    const recent = await tx.select({ id: deposits.id, amount: deposits.amount,
      created_at: deposits.created_at, metadata: deposits.metadata, user_id: deposits.user_id, status: deposits.status })
      .from(deposits).where(and(
        sql`${deposits.created_at} >= ${new Date(now.getTime() - QUOTE_WINDOW_MS).toISOString()}::timestamptz`,
        sql`${deposits.metadata}->'crypto_quote'->>'network' = ${network}`,
        sql`lower(${deposits.metadata}->'crypto_quote'->>'address') = ${current.address.toLowerCase()}`,
      ));
    const requestedUsdt = currency === "USDT" ? value : undefined;
    const existing = recent
      .filter((row) => row.user_id === userId && row.status === CRYPTO_QUOTE_STATUS && row.amount === pkr)
      .map(checkout)
      .find((item) => item && item.bonus === bonus && item.rate === current.rate && Number(item.amount) >= (requestedUsdt ?? MIN_CRYPTO_DEPOSIT));
    if (existing) return existing;
    if (recent.filter((row) => row.user_id === userId && row.status === CRYPTO_QUOTE_STATUS).length >= 5) return null;

    const used = new Set(recent.map((row) => getCryptoQuote(row.metadata)?.amount));
    const amount = nextCryptoAmount(pkr, current.rate, used, requestedUsdt);
    if (!amount) return null;

    const quote: CryptoQuote = { network, address: current.address, rate: current.rate, amount,
      expiresAt: new Date(now.getTime() + QUOTE_WINDOW_MS).toISOString() };
    const [created] = await tx.insert(deposits).values({
      user_id: userId, wallet_id: wallet.id, payment_account_id: account.id,
      amount: pkr, currency: "PKR", status: CRYPTO_QUOTE_STATUS, created_at: now,
      metadata: {
        manual: true, deposit_bonus: bonus, crypto_quote: quote,
        ...(current.qrImage && { crypto_qr: current.qrImage }),
      },
    }).returning({ id: deposits.id, amount: deposits.amount, created_at: deposits.created_at, metadata: deposits.metadata });
    return checkout(created);
  });
}
