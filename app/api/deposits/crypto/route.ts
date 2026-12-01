import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { db } from "@/lib/db";
import { deposits } from "@/lib/supabase/schema";
import { and, eq } from "drizzle-orm";
import { isCryptoNetwork, normalizeCryptoHash, getCryptoQuote, CRYPTO_QUOTE_STATUS, MAX_CRYPTO_DEPOSIT } from "@/lib/crypto-deposits";
import { createCryptoCheckout, listCryptoCheckouts } from "@/lib/finance/crypto-deposits";
import { notifyDeposit } from "@/lib/notifications/discord";

export async function GET() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims?.sub) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  return NextResponse.json({ checkouts: await listCryptoCheckouts(data.claims.sub) });
}

export async function POST(req: NextRequest) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const body = await req.json();
    if (body.action === "quote") {
      const { amount, network, currency = "PKR" } = body;
      if (!isCryptoNetwork(network) || (currency !== "PKR" && currency !== "USDT") || typeof amount !== "number" ||
          !Number.isFinite(amount) || Number(amount.toFixed(2)) !== amount ||
          amount <= 0 || amount > MAX_CRYPTO_DEPOSIT) {
        return NextResponse.json({ error: "Choose a network and enter a valid deposit amount." }, { status: 400 });
      }
      const quote = await createCryptoCheckout(userId, network, amount, currency);
      if (quote && "error" in quote) return NextResponse.json({ error: quote.error }, { status: 400 });
      return quote ? NextResponse.json({ quote }) :
        NextResponse.json({ error: "A new quote is unavailable. Check your open requests or try again shortly." }, { status: 409 });
    }

    const hash = normalizeCryptoHash(body.hash);
    if (body.action !== "submit" || !hash || typeof body.id !== "string" ||
        !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(body.id)) {
      return NextResponse.json({ error: "Enter a valid transaction hash." }, { status: 400 });
    }

    const result = await db.transaction(async (tx) => {
      const [deposit] = await tx.select().from(deposits)
        .where(and(eq(deposits.id, body.id), eq(deposits.user_id, userId))).for("update");
      if (!deposit || !getCryptoQuote(deposit.metadata)) return "missing";
      if (deposit.status !== CRYPTO_QUOTE_STATUS) {
        return deposit.gateway_ref === hash ? "already" : "closed";
      }

      const { crypto_qr, ...metadata } = deposit.metadata as Record<string, unknown>;
      void crypto_qr;
      await tx.update(deposits).set({ status: "pending", gateway_ref: hash,
        metadata: { ...metadata, sender_ref: hash },
      }).where(eq(deposits.id, deposit.id));
      return "submitted";
    });
    if (result === "missing" || result === "closed") {
      return NextResponse.json({ error: "This payment request is unavailable." }, { status: 404 });
    }
    if (result === "submitted") notifyDeposit(body.id, "deposit_requested");
    return NextResponse.json({ depositId: body.id, status: "pending" });
  } catch (error) {
    console.error("[deposits/crypto]", error);
    return NextResponse.json({ error: "Unable to process the crypto payment request." }, { status: 500 });
  }
}
