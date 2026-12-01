import { NextRequest } from "next/server"; import { collectTowerCrash } from "@/lib/actions/tower-crash"; import { assertSameOrigin, privateJson, towerApiError } from "../_shared";
export async function POST(req: NextRequest) { try { assertSameOrigin(req); return privateJson(await collectTowerCrash(await req.json())); } catch (e) { return towerApiError(e); } }
