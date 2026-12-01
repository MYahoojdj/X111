import { NextRequest } from "next/server";
import { settleTowerCrash } from "@/lib/actions/tower-crash";
import { assertSameOrigin, privateJson, towerApiError } from "../_shared";

export async function POST(req: NextRequest) {
  try { assertSameOrigin(req); return privateJson(await settleTowerCrash(await req.json())); }
  catch (error) { return towerApiError(error); }
}
