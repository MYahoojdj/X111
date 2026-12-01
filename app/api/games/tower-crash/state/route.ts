import { NextRequest } from "next/server";
import { getTowerCrashState } from "@/lib/actions/tower-crash";
import { privateJson, towerApiError } from "../_shared";
export async function GET(req: NextRequest) { try { return privateJson(await getTowerCrashState({ roundId: req.nextUrl.searchParams.get("roundId") ?? undefined, requestId: req.nextUrl.searchParams.get("requestId") ?? undefined, progressVersion: req.nextUrl.searchParams.has("progressVersion") ? Number(req.nextUrl.searchParams.get("progressVersion")) : undefined, progressToken: req.nextUrl.searchParams.get("progressToken") ?? undefined })); } catch (error) { return towerApiError(error); } }
