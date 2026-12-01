"use server";

import { db } from "@/lib/db";
import { payment_accounts } from "@/lib/supabase/schema";
import { and, desc, eq, inArray, ne, sql } from "drizzle-orm";
import { isCryptoNetwork, isCryptoRate, isCryptoWalletMode, type CryptoNetwork } from "@/lib/crypto-deposits";
import { validCryptoAddress } from "@/lib/finance/crypto-deposits";
import { revalidatePath } from "next/cache";
import { verifyCapability } from "@/lib/auth/permissions";
import {
  isLocalPaymentGateway, isPaymentGateway, isPaymentImage, MAX_QR_IMAGE_BYTES,
  PAYMENT_GATEWAYS, type GatewayType,
} from "@/lib/manual-payments";

export type { GatewayType } from "@/lib/manual-payments";

export interface PaymentAccountCredentials {
  account_number?: string;
  account_title?: string;
  till_id?: string;
  qr_image?: string;
  wallet_address?: string;
  network?: string;
  crypto_mode?: string;
  pkr_per_usdt?: string;
  logo?: string;
  instructions?: string;
}

export interface DepositMethod {
  id: string;
  gateway: GatewayType;
  label: string;
  account_title: string | null;
  account_number: string | null;
  till_id: string | null;
  qr_image: string | null;
  wallet_address: string | null;
  network: string | null;
  logo: string | null;
  instructions: string | null;
}

const supported = inArray(payment_accounts.gateway, PAYMENT_GATEWAYS);
const verifyAccountAccess = () => verifyCapability("manage_payment_accounts");
const text = (value: unknown) => typeof value === "string" ? value.trim() : "";

function accountDetails(gateway: GatewayType, value: unknown): PaymentAccountCredentials {
  const current = (value ?? {}) as PaymentAccountCredentials;
  const display = {
    account_title: text(current.account_title),
    logo: text(current.logo),
    instructions: text(current.instructions),
  };
  return isLocalPaymentGateway(gateway) ? {
    ...display,
    account_number: text(current.account_number),
    till_id: text(current.till_id),
    qr_image: text(current.qr_image),
  } : {
    ...display,
    wallet_address: text(current.wallet_address),
    network: text(current.network),
    crypto_mode: text(current.crypto_mode) || "disabled",
    pkr_per_usdt: text(current.pkr_per_usdt),
    qr_image: text(current.qr_image),
  };
}

function validateDetails(gateway: GatewayType, input: PaymentAccountCredentials, isDeposit: boolean) {
  const details = accountDetails(gateway, input);
  if (details.qr_image && !isPaymentImage(details.qr_image, Math.ceil(MAX_QR_IMAGE_BYTES / 3) * 4 + 32)) {
    throw new Error("Upload a PNG, JPEG or WebP QR image under 400 KB.");
  }
  if (isLocalPaymentGateway(gateway)) {
    if ((details.account_number?.length ?? 0) > 64 || (details.till_id?.length ?? 0) > 64) {
      throw new Error("Account number and Till ID must be at most 64 characters.");
    }
    if (isDeposit && (!details.account_title || !(details.account_number || details.till_id || details.qr_image))) {
      throw new Error("Enter the account name and at least one of an account number, Till ID or QR image.");
    }
  }
  if (gateway === "crypto_usdt" && isDeposit && details.crypto_mode !== "disabled") {
    if (!isCryptoWalletMode(details.crypto_mode) || !isCryptoNetwork(details.network) ||
        !validCryptoAddress(details.network, details.wallet_address ?? "")) {
      throw new Error("Enter a valid public USDT address for the selected network.");
    }
    if (!isCryptoRate(details.pkr_per_usdt)) throw new Error("Enter the PKR rate for one USDT, with up to two decimals.");
  }
  return details;
}

export async function getPaymentAccounts() {
  await verifyAccountAccess();
  const rows = await db.select().from(payment_accounts).where(supported).orderBy(payment_accounts.priority);
  return rows.flatMap((row) => isPaymentGateway(row.gateway) ? [
    { ...row, credentials: accountDetails(row.gateway, row.credentials) },
  ] : []);
}

export async function getPaymentAccountById(id: string) {
  await verifyAccountAccess();
  const [row] = await db.select().from(payment_accounts)
    .where(and(eq(payment_accounts.id, id), supported)).limit(1);
  if (!row || !isPaymentGateway(row.gateway)) return null;
  return { ...row, gateway: row.gateway, credentials: accountDetails(row.gateway, row.credentials) };
}

export async function getManualDepositAccount(gateway: GatewayType, id?: string) {
  if (!isPaymentGateway(gateway)) return null;
  const [account] = await db
    .select()
    .from(payment_accounts)
    .where(and(
      eq(payment_accounts.gateway, gateway),
      eq(payment_accounts.is_active, true),
      eq(payment_accounts.is_deposit, true),
      id ? eq(payment_accounts.id, id) : undefined,
    ))
    .orderBy(desc(payment_accounts.priority), payment_accounts.daily_used)
    .limit(1);
  return account ? { ...account, credentials: accountDetails(gateway, account.credentials) } : null;
}

export async function getActiveDepositMethods(): Promise<DepositMethod[]> {
  const rows = await db.select({
    id: payment_accounts.id, gateway: payment_accounts.gateway, label: payment_accounts.label,
    credentials: payment_accounts.credentials,
  }).from(payment_accounts)
    .where(and(supported, eq(payment_accounts.is_active, true), eq(payment_accounts.is_deposit, true)))
    .orderBy(desc(payment_accounts.priority), payment_accounts.daily_used);

  return rows.flatMap((row) => {
    if (!isLocalPaymentGateway(row.gateway)) return [];
    const c = accountDetails(row.gateway, row.credentials);
    if (!(c.account_number || c.till_id || c.qr_image)) return [];
    return [{
      id: row.id, gateway: row.gateway, label: row.label,
      account_title: c.account_title || null,
      account_number: c.account_number || null,
      till_id: c.till_id || null,
      qr_image: c.qr_image || null,
      wallet_address: c.wallet_address || null,
      network: c.network || null,
      logo: c.logo || null,
      instructions: c.instructions || null,
    }];
  });
}

export async function getActiveWithdrawalMethods(): Promise<{ gateway: string; logo: string | null }[]> {
  const rows = await db.select({ gateway: payment_accounts.gateway, credentials: payment_accounts.credentials })
    .from(payment_accounts)
    .where(and(supported, eq(payment_accounts.is_active, true), eq(payment_accounts.is_withdrawal, true)))
    .orderBy(desc(payment_accounts.priority));
  const methods = new Map<string, { gateway: string; logo: string | null }>();
  for (const row of rows) {
    if (methods.has(row.gateway)) continue;
    methods.set(row.gateway, { gateway: row.gateway, logo: text((row.credentials as PaymentAccountCredentials)?.logo) || null });
  }
  return Array.from(methods.values());
}

export async function isActiveWithdrawalMethod(gateway: GatewayType) {
  const [row] = await db.select({ id: payment_accounts.id }).from(payment_accounts)
    .where(and(eq(payment_accounts.gateway, gateway), eq(payment_accounts.is_active, true), eq(payment_accounts.is_withdrawal, true)))
    .limit(1);
  return Boolean(row);
}

type AccountTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

async function promoteCryptoWallet(tx: AccountTransaction, network: CryptoNetwork, except?: string) {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${"crypto-primary:" + network}, 0))`);
  await tx.update(payment_accounts).set({
    credentials: sql`jsonb_set(${payment_accounts.credentials}, '{crypto_mode}', '"standby"'::jsonb)`,
  }).where(and(eq(payment_accounts.gateway, "crypto_usdt"),
    sql`${payment_accounts.credentials}->>'network' = ${network}`,
    sql`${payment_accounts.credentials}->>'crypto_mode' = 'primary'`,
    except ? ne(payment_accounts.id, except) : undefined));
}

export async function createPaymentAccount(data: {
  gateway: GatewayType;
  label: string;
  credentials: PaymentAccountCredentials;
  daily_limit: number;
  priority: number;
  is_deposit: boolean;
  is_withdrawal: boolean;
}) {
  await verifyAccountAccess();
  if (!isPaymentGateway(data.gateway)) throw new Error("Unsupported payment method.");
  const credentials = validateDetails(data.gateway, data.credentials, data.is_deposit);
  await db.transaction(async (tx) => {
    if (data.gateway === "crypto_usdt" && data.is_deposit && credentials.crypto_mode === "primary" && isCryptoNetwork(credentials.network)) {
      await promoteCryptoWallet(tx, credentials.network);
    }
    await tx.insert(payment_accounts).values({ ...data, credentials, daily_limit: String(data.daily_limit) });
  });
  revalidatePath("/admin/payment-accounts");
}

export async function updatePaymentAccount(id: string, data: {
  label?: string;
  credentials?: PaymentAccountCredentials;
  daily_limit?: number;
  priority?: number;
  is_active?: boolean;
  is_deposit?: boolean;
  is_withdrawal?: boolean;
}) {
  await verifyAccountAccess();
  const [account] = await db.select().from(payment_accounts)
    .where(and(supported, eq(payment_accounts.id, id))).limit(1);
  if (!account || !isPaymentGateway(account.gateway)) throw new Error("Payment account not found.");

  const current = account.credentials as PaymentAccountCredentials;
  const merged = { ...current, ...data.credentials };
  if (account.gateway === "crypto_usdt" &&
      (merged.wallet_address !== current.wallet_address || merged.network !== current.network) &&
      merged.qr_image === current.qr_image) {
    merged.qr_image = "";
  }
  const credentials = validateDetails(account.gateway, merged, data.is_deposit ?? account.is_deposit);
  await db.transaction(async (tx) => {
    if (account.gateway === "crypto_usdt" && (data.is_deposit ?? account.is_deposit) &&
        (data.is_active ?? account.is_active) && credentials.crypto_mode === "primary" && isCryptoNetwork(credentials.network)) {
      await promoteCryptoWallet(tx, credentials.network, id);
    }
    await tx.update(payment_accounts).set({
      label: data.label,
      credentials,
      daily_limit: data.daily_limit === undefined ? undefined : String(data.daily_limit),
      priority: data.priority,
      is_active: data.is_active,
      is_deposit: data.is_deposit,
      is_withdrawal: data.is_withdrawal,
    }).where(and(supported, eq(payment_accounts.id, id)));
  });
  revalidatePath("/admin/payment-accounts");
}

export async function togglePaymentAccount(id: string, isActive: boolean) {
  await verifyAccountAccess();
  if (isActive) {
    await updatePaymentAccount(id, { is_active: true });
    return;
  }
  await db.update(payment_accounts).set({ is_active: false })
    .where(and(supported, eq(payment_accounts.id, id)));
  revalidatePath("/admin/payment-accounts");
}

export async function resetDailyUsed(id: string) {
  await verifyAccountAccess();
  await db.update(payment_accounts).set({ daily_used: "0" })
    .where(and(supported, eq(payment_accounts.id, id)));
  revalidatePath("/admin/payment-accounts");
}

export async function deletePaymentAccount(id: string) {
  await verifyAccountAccess();
  await db.delete(payment_accounts).where(and(supported, eq(payment_accounts.id, id)));
  revalidatePath("/admin/payment-accounts");
}
