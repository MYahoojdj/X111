import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getCryptoDepositMethods } from "@/lib/finance/crypto-deposits";
import { getActiveDepositMethods } from "@/lib/actions/payment-accounts";

export async function GET() {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const [accounts, cryptoMethods] = await Promise.all([getActiveDepositMethods(), getCryptoDepositMethods()]);
  return NextResponse.json({ accounts, cryptoMethods, cryptoNetworks: cryptoMethods.map(({ network }) => network) });
}
