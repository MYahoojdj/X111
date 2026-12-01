export const LOCAL_PAYMENT_GATEWAYS = ["jazzcash", "easypaisa"] as const;
export const PAYMENT_GATEWAYS = [...LOCAL_PAYMENT_GATEWAYS, "crypto_usdt", "crypto_eth"] as const;

export type GatewayType = (typeof PAYMENT_GATEWAYS)[number];

export function isPaymentGateway(value: unknown): value is GatewayType {
  return PAYMENT_GATEWAYS.some((gateway) => gateway === value);
}

export function isLocalPaymentGateway(value: unknown): value is (typeof LOCAL_PAYMENT_GATEWAYS)[number] {
  return LOCAL_PAYMENT_GATEWAYS.some((gateway) => gateway === value);
}

export const MAX_QR_IMAGE_BYTES = 400_000;

export function isPaymentImage(value: unknown, maxLength: number): value is string {
  return typeof value === "string" && value.length <= maxLength &&
    /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(value);
}

export function normalizePaymentReference(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 100) return null;
  const reference = value.trim().toUpperCase();
  return /^[A-Z0-9]+(?:[- ]+[A-Z0-9]+)*$/.test(reference) ? reference.replace(/[- ]/g, "") : null;
}

export function canReviewWithdrawal(status: string, metadata: unknown): boolean {
  const details = (metadata ?? {}) as { provider?: string; dispatch?: string };
  return status === "pending" && (!details.provider || details.dispatch === "manual_review");
}
