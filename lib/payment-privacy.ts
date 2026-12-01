const BULLETS = "••••••••";

/** Player-facing account reference: reveal only the final three characters. */
export function maskPaymentDestination(value: string | null | undefined) {
  const clean = value?.trim() ?? "";
  if (!clean) return "";
  return `${BULLETS}${clean.slice(-3)}`;
}

/** Sanitise legacy ledger descriptions that stored the full payout destination. */
export function maskWithdrawalDescription(description: string | null | undefined) {
  if (!description) return description ?? null;
  return description.replace(
    /^(Withdrawal via\s+.+?\s+to\s+)(.+)$/i,
    (_, prefix: string, destination: string) => `${prefix}${maskPaymentDestination(destination)}`,
  );
}

/** Extract a supported provider from a ledger description for its brand icon. */
export function paymentGatewayFromDescription(description: string | null | undefined) {
  const match = description?.match(/\bvia\s+(jazzcash|easypaisa)\b/i);
  return match?.[1]?.toLowerCase() ?? null;
}
