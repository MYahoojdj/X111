import { NextRequest, NextResponse } from "next/server";
export function assertSameOrigin(req: NextRequest) { const origin = req.headers.get("origin"); if (origin && origin !== req.nextUrl.origin) throw new Error("BAD_ORIGIN"); }
const KNOWN = new Set(["UNAUTHORIZED","WALLET_LOCKED","WALLET_NOT_FOUND","ROUND_NOT_FOUND","PREPARATION_NOT_FOUND","REQUEST_CONFLICT","ACTIVE_ROUND_EXISTS","STALE_VERSION","ROUND_COMPLETED","PREPARATION_CONSUMED","PREPARATION_EXPIRED","INVALID_REQUEST_ID","INVALID_RISK","INVALID_CLIENT_SEED","INVALID_AMOUNT","INVALID_VERSION","AMOUNT_OUT_OF_RANGE","INSUFFICIENT_BALANCE","NOT_COLLECTABLE","BAD_ORIGIN","INVALID_INPUT","SESSION_CLOSED"]);
export function towerApiError(error: unknown) {
  let current: unknown = error, databaseCode = "";
  for (let i=0;i<5 && current && typeof current === "object";i++) { const item=current as {code?:string;cause?:unknown}; if(item.code)databaseCode=item.code; current=item.cause; }
  const message=error instanceof Error?error.message:"";
  const code=error instanceof SyntaxError?"INVALID_INPUT":databaseCode==="42P01"?"GAME_NOT_CONFIGURED":KNOWN.has(message)?message:message.includes("currently unavailable")?"GAME_UNAVAILABLE":"SERVICE_UNAVAILABLE";
  const status=code==="UNAUTHORIZED"?401:["WALLET_LOCKED","BAD_ORIGIN"].includes(code)?403:["ROUND_NOT_FOUND","PREPARATION_NOT_FOUND"].includes(code)?404:["REQUEST_CONFLICT","ACTIVE_ROUND_EXISTS","STALE_VERSION","ROUND_COMPLETED","PREPARATION_CONSUMED","SESSION_CLOSED"].includes(code)?409:["GAME_NOT_CONFIGURED","GAME_UNAVAILABLE","SERVICE_UNAVAILABLE"].includes(code)?503:422;
  if(code==="SERVICE_UNAVAILABLE")console.error("[tower-crash] request failed",{databaseCode:databaseCode||"unknown"});
  return NextResponse.json({error:code},{status,headers:{"Cache-Control":"private, no-store"}});
}
export const privateJson = (value: unknown) => NextResponse.json(value, { headers: { "Cache-Control": "private, no-store" } });
