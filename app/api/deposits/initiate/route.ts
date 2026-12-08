import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { db } from "@/lib/db";
import { deposits } from "@/lib/supabase/schema";
import { getManualDepositAccount } from "@/lib/actions/payment-accounts";
import { getOrCreateWallet } from "@/lib/actions/wallet";
import { MIN_DEPOSIT, MAX_DEPOSIT, calculateDepositBonus, fmtPkr } from "@/lib/finance-limits";
import { isLocalPaymentGateway, isPaymentImage, normalizePaymentReference } from "@/lib/manual-payments";
import { notifyDeposit } from "@/lib/notifications/discord";

export async function POST(req: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: auth } = await supabase.auth.getClaims();
    if (!auth?.claims) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const userId = auth.claims.sub as string;
    const { gateway, accountId, amount, currency = "PKR", proof, senderRef } = await req.json();
    if (!isLocalPaymentGateway(gateway) || typeof amount !== "number" || !Number.isFinite(amount) ||
        Number(amount.toFixed(2)) !== amount || currency !== "PKR") {
      return NextResponse.json({ error: "Enter a valid deposit amount and payment method." }, { status: 400 });
    }
    if (amount < MIN_DEPOSIT || amount > MAX_DEPOSIT) {
      return NextResponse.json(
        { error: `Deposit must be between ${fmtPkr(MIN_DEPOSIT)} and ${fmtPkr(MAX_DEPOSIT)}.` },
        { status: 400 },
      );
    }
    if (typeof proof === "string" && proof.length > 3_000_000) {
      return NextResponse.json({ error: "Screenshot is too large. Retake or crop it." }, { status: 413 });
    }
    if (!isPaymentImage(proof, 3_000_000)) {
      return NextResponse.json({ error: "Attach a PNG, JPEG or WebP payment screenshot." }, { status: 400 });
    }

    if (senderRef != null && !normalizePaymentReference(senderRef)) {
      return NextResponse.json({ error: "Enter the transaction reference from your payment receipt." }, { status: 400 });
    }
    if (accountId != null && (typeof accountId !== "string" ||
        !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(accountId))) {
      return NextResponse.json({ error: "Choose a valid receiving account." }, { status: 400 });
    }
    const account = await getManualDepositAccount(gateway, accountId ?? undefined);
    if (!account || !(account.credentials.account_number || account.credentials.till_id || account.credentials.qr_image)) {
      return NextResponse.json({ error: "This receiving account is unavailable. Select another method." }, { status: 400 });
    }

    const wallet = await getOrCreateWallet(userId);
    const { data: deposit, error: depositError } = await createAdminClient()
      .from("deposits")
      .insert({
        user_id: userId,
        wallet_id: wallet.id,
        payment_account_id: account.id,
        amount: amount.toFixed(2),
        currency,
        status: "pending",
        proof_url: proof,
        metadata: {
          manual: true,
          deposit_bonus: calculateDepositBonus(amount),
          sender_ref: typeof senderRef === "string" ? senderRef.trim() : null,
          receiving_account: {
            title: account.credentials.account_title || null,
            number: account.credentials.account_number || null,
            till_id: account.credentials.till_id || null,
          },
        },
      })
      .select("id")
      .single();
    if (depositError) throw depositError;

    notifyDeposit(deposit.id, "deposit_requested");
    return NextResponse.json({ status: "pending", depositId: deposit.id });
  } catch (error) {
    console.error("[deposits/initiate]", error);
    return NextResponse.json({ error: "Unable to submit the deposit. Try again in a moment." }, { status: 500 });
  }
}
