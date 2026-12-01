import { NextRequest } from "next/server"; import { buildTowerCrash } from "@/lib/actions/tower-crash"; import { assertSameOrigin, privateJson, towerApiError } from "../_shared";
export async function POST(req: NextRequest) { try { assertSameOrigin(req); return privateJson(await buildTowerCrash(await req.json())); } catch (e) { return towerApiError(e); } }
