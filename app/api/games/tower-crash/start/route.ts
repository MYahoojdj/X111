import { NextRequest } from "next/server"; import { prepareAndStartTowerCrash, startTowerCrash } from "@/lib/actions/tower-crash"; import { assertSameOrigin, privateJson, towerApiError } from "../_shared";
// One request debits the stake and returns the committed plan; the round then
// plays in the browser until a single settle request.
export async function POST(req: NextRequest) {
  try {
    assertSameOrigin(req);
    const input = await req.json();
    if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error("INVALID_INPUT");
    if (!input.preparationId) return privateJson(await prepareAndStartTowerCrash({ amount: input.amount, risk: input.risk, clientSeed: input.clientSeed, prepareRequestId: input.prepareRequestId, requestId: input.requestId, sessionId: input.sessionId }));
    return privateJson(await startTowerCrash({ preparationId: input.preparationId, requestId: input.requestId, sessionId: input.sessionId, browserPlay: true }));
  } catch (e) { return towerApiError(e); }
}
