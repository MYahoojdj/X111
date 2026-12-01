import { NextRequest } from "next/server";
import { verifyTowerCrash } from "@/lib/actions/tower-crash";
import { privateJson, towerApiError } from "../_shared";
export async function GET(req: NextRequest) { try { return privateJson(await verifyTowerCrash(req.nextUrl.searchParams.get("roundId") ?? "")); } catch (error) { return towerApiError(error); } }
