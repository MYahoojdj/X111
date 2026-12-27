# Public API contract (draft)

**Status:** route-level draft for the FE/BE boundary. BE implements profile setup/read/update, wallet summary/records, safe game history, Mines, Hi-Lo, Dragon Tower, Plinko, Teen Patti, Coin Flip, and support-contact reads; the current FE has wrappers only for account/history/support slices. The legacy route names below are still being migrated, and this document is not yet an approved OpenAPI contract. Do not infer trust from this draft or send real financial/game operations until BE publishes the finalized schemas.

## Tenant path and caller identity

The FE sends requests to:

```text
{API_BASE_URL}/{tenantId}/v1/{operation}
```

`tenantId` is public routing information and is created by a platform operator. It is not a password, API key, or authorization proof. New accounts may self-join only the active tenant selected in the request; a tenant ID alone never authenticates a user or grants access to another user's data. Protected requests still require a valid BE-issued opaque session, an active tenant membership, and per-user authorization. The BE owns tenant provisioning/uniqueness, authentication, authorization, rate limits, usage accounting, and data isolation. Buyers do not receive a confidential shared key for browser storage.

The BE foundation currently supports an atomic fixed UTC-minute request limit and UTC calendar-month request quota per tenant. Limits are operator-configured; enforcement returns `429` with a stable error code and `Retry-After`. Fixed-minute windows permit a burst around a minute boundary. Final API documentation must define whether authentication/bootstrap endpoints count toward quotas and how limits/overage are presented to users.

User operations use `Authorization: Bearer <BE-session-token>`. The BE calls Supabase Auth privately, creates accounts as email-confirmed through its private service-role key without an OTP, then issues a random opaque token whose hash alone is persisted in the tenant-scoped `api_sessions` table. Sessions expire after 12 hours; logout and membership/tenant revocation invalidate them. The FE stores only the BE token in `localStorage` and communicates only with the BE URL; it must not include a Supabase SDK, Supabase URL/key, or Supabase token. Because JavaScript can read the stored token, XSS could expose it; deploy a strict Content Security Policy and prevent unsafe script/HTML injection. A new account joins only the active tenant selected in the request. Login may self-join when no membership exists, but never revives a revoked membership. Public registration/login/logout endpoints have BE-side rate limiting, with additional Supabase Auth provider controls. Email ownership is not verified and must not be treated as identity evidence for sensitive actions.

| Method | Path | Behavior |
| --- | --- | --- |
| POST | `/{tenantId}/v1/auth/register` | Public but rate-limited. Creates a pre-confirmed Supabase Auth identity through the BE-only service-role API, joins the active tenant in the path, and returns a BE-issued session. |
| POST | `/{tenantId}/v1/auth/login` | Public but rate-limited. Verifies email/password through BE, joins the selected tenant only when the user has no membership there, and returns a BE-issued session. Revoked memberships stay denied. |
| POST | `/{tenantId}/v1/auth/logout` | Public, rate-limited and idempotent; revokes the BE session identified by the bearer token. |
| GET | `/{tenantId}/v1/auth/session` | Requires valid BE session, active membership, tenant quota; returns the caller ID and session expiry. |

## Wire format

JSON success responses use:

```json
{ "data": {}, "meta": {} }
```

`meta` is optional. Errors use:

```json
{
  "error": {
    "code": "STABLE_CODE",
    "message": "Safe message for the caller",
    "requestId": "opaque-correlation-id"
  }
}
```

Never return database details, stack traces, provider secrets, or another tenant's data. Expected status categories include `400`/`422` invalid input, `401` unauthenticated, `403` unauthorized, `404` not found or not visible to caller, `409` conflict/idempotency conflict, `413` payload too large, `429` rate/quota exceeded, and safe `5xx` failures. Use `Retry-After` where applicable. Money- and game-mutating calls require BE-defined idempotency and atomicity rules.

## Route mapping baseline

The table records every current API route and method. Proposed paths use the tenant prefix above. Query parameters remain query parameters; dynamic IDs are path segments. Changes from legacy `initiate` paths to resource POSTs are proposals, not finalized compatibility decisions.

| Method | Legacy path | Proposed suffix |
| --- | --- | --- |
| POST | `/api/auth/register` | `/auth/register` |
| POST | — | `/auth/login` |
| POST | — | `/auth/logout` |
| GET | — | `/auth/session` |
| POST | `/api/auth/setup-profile` | `/auth/setup-profile` |
| GET | — | `/me/profile` |
| PATCH | — | `/me/profile` |
| GET | `/api/daily-spin/status` | `/daily-spin/status` |
| POST | `/api/daily-spin/spin` | `/daily-spin/spin` |
| GET | `/api/deposits/methods` | `/deposits/methods` |
| POST | `/api/deposits/initiate` | `/deposits` |
| GET | `/api/deposits/status/{depositId}` | `/deposits/{depositId}` |
| POST | `/api/games/bet` | `/games/bet` |
| GET | `/api/games/colour-prediction/state` | `/games/colour-prediction/state` |
| POST | `/api/games/colour-prediction/bet` | `/games/colour-prediction/bet` |
| POST | `/api/games/colour-prediction/settle` | `/games/colour-prediction/settle` |
| POST | `/api/games/dragon-tiger/settle` | `/games/dragon-tiger/settle` |
| POST | `/api/games/dragon-tower` | `/games/dragon-tower` |
| POST | `/api/games/dragon-tower/reveal` | `/games/dragon-tower/reveal` |
| POST | `/api/games/dragon-tower/settle` | `/games/dragon-tower/settle` |
| POST | `/api/games/hi-lo` | `/games/hi-lo` |
| POST | `/api/games/hi-lo/draw` | `/games/hi-lo/draw` |
| POST | `/api/games/hi-lo/settle` | `/games/hi-lo/settle` |
| GET | `/api/games/history` | `/games/history` |
| POST | `/api/games/mines` | `/games/mines` |
| POST | `/api/games/mines/reveal` | `/games/mines/reveal` |
| POST | `/api/games/mines/settle` | `/games/mines/settle` |
| POST | `/api/games/plinko` | `/games/plinko` |
| GET, POST | `/api/games/skyrise` | `GET/POST /games/skyrise` |
| POST | `/api/games/skyrise/settle` | `/games/skyrise/settle` |
| GET, POST | `/api/games/teen-patti` | `GET/POST /games/teen-patti` |
| POST | `/api/games/tower-crash/build` | `/games/tower-crash/build` |
| POST | `/api/games/tower-crash/collect` | `/games/tower-crash/collect` |
| POST | `/api/games/tower-crash/prepare` | `/games/tower-crash/prepare` |
| POST | `/api/games/tower-crash/settle` | `/games/tower-crash/settle` |
| POST | `/api/games/tower-crash/start` | `/games/tower-crash/start` |
| GET | `/api/games/tower-crash/state` | `/games/tower-crash/state` |
| GET | `/api/games/tower-crash/verify` | `/games/tower-crash/verify` |
| GET | `/api/players/search` | `/players/search` |
| GET | `/api/time` | `/time` |
| GET | `/api/wallet/records` | `/wallet/records` |
| GET | `/api/wallet/summary` | `/wallet/summary` |
| POST | `/api/withdrawals/initiate` | `/withdrawals` |
| GET | `/api/withdrawals/methods` | `/withdrawals/methods` |
| GET | `/api/withdrawals/status/{withdrawalId}` | `/withdrawals/{withdrawalId}` |
| GET | `/api/x/{slug}/feed` | Not committed to public v1; review/remove or explicitly scope and authorize |

The route-level mapping is intentionally not a claim that the request bodies or response payloads are already compatible. In particular, deposit/withdrawal `initiate` naming, game settlement exposure, `/games/bet` versus per-game operations, and methods that are currently GET/POST on one URL need BE contract review.

### Implemented profile and wallet API slice

These are the currently implemented operations, not approval of the remaining draft:

| Method | Path | Behavior |
| --- | --- | --- |
| POST | `/{tenantId}/v1/auth/setup-profile` | Requires a valid BE session, active membership and tenant quota. Accepts no body, idempotently creates the caller's tenant profile and PKR wallet, and returns `{ "data": { "ok": true } }`. A referral code is generated by BE; client-supplied user IDs and auth metadata are not used. |
| GET | `/{tenantId}/v1/wallet/summary` | Requires a valid BE session, active membership and tenant quota. Returns only the caller's PKR wallet. If setup has not occurred, returns `404 PROFILE_SETUP_REQUIRED`. All money values are decimal strings to preserve precision. |
| GET | `/{tenantId}/v1/me/profile` | Returns only the caller's editable/public profile fields and referral code. Private authorization flags and admin fields are omitted. Returns `404 PROFILE_SETUP_REQUIRED` before setup. |
| PATCH | `/{tenantId}/v1/me/profile` | Accepts a non-empty subset of `username`, `displayName`, `phone`, and `avatarUrl`; omitted fields remain unchanged. Username is trimmed/lowercased and unique per tenant. Invalid fields return `400`; a taken username returns `409 USERNAME_TAKEN`. Avatar data URLs are limited to base64 PNG/JPEG/GIF/WebP; external URLs must use HTTP(S). |
| GET | `/{tenantId}/v1/wallet/records` | Returns the caller's recent transactions, bets, deposits, withdrawals and wallet totals (50 transaction/bet rows; 20 deposit/withdrawal rows). Money is represented as decimal strings. Provider data, payment proofs, transaction metadata/free-form descriptions, and raw bet choice/outcome are omitted; withdrawal destinations are masked. |
| GET | `/{tenantId}/v1/deposits/methods` | Returns active deposit methods plus only the whitelisted public display fields in `payment_accounts.metadata.public_payment_details`: `account_title`, `account_number`, `wallet_address`, `network`, `logo`, and `instructions`. Encrypted provider credentials are never returned. |
| GET | `/{tenantId}/v1/withdrawals/methods` | Returns distinct active withdrawal methods and their optional whitelisted public logo. |
| POST | `/{tenantId}/v1/deposits/initiate` | Creates a pending manual deposit using `{ gateway, accountId, amount, proof, senderRef }`. The amount is PKR 2,000–20,000; payment proof is required. |
| GET | `/{tenantId}/v1/deposits/status/{depositId}` | Returns the authenticated caller's status for a deposit. |
| POST | `/{tenantId}/v1/withdrawals/initiate` | Creates a pending withdrawal using `{ method, amount, destination, accountName? }`. The optional account holder name is trimmed, limited to 160 characters, and stored only in private withdrawal metadata. The amount is PKR 500–20,000; withdrawals unlock after PKR 5,000 lifetime deposits. |
| GET | `/{tenantId}/v1/withdrawals/status/{withdrawalId}` | Returns the authenticated caller's status and a masked destination. |
| GET | `/{tenantId}/v1/games/history` | Returns at most 30 records belonging to the authenticated caller. Optional `game` filter accepts 1–64 ASCII letters, digits, underscores, or hyphens. Results include ID, game type, amount, payout, profit, status, and timestamp as decimal strings/ISO date; the response excludes game choice, outcome, server seeds, and multiplier. |
| GET | `/{tenantId}/v1/support/contacts` | Returns only validated email, phone, WhatsApp, and Telegram contact values configured for the authenticated tenant. Missing settings return blank channels; malformed stored values fail closed. |
| GET | `/{tenantId}/v1/games/dragon-tower/config` | Returns supported Dragon Tower difficulties, board size, house edge, multiplier tables, and cap. |
| POST | `/{tenantId}/v1/games/dragon-tower` | Starts a server-owned round; body `{ amount, difficulty }`, with UUID `Idempotency-Key` header. |
| POST | `/{tenantId}/v1/games/dragon-tower/reveal` | Reveals the current server-selected row; body `{ roundId, tileIndex }`. |
| POST | `/{tenantId}/v1/games/dragon-tower/cashout` | Settles the caller's server-owned round; body `{ roundId }`. |
| GET | `/{tenantId}/v1/games/plinko/config` | Returns supported Plinko rows, risks, house edge, and paytables. |
| POST | `/{tenantId}/v1/games/plinko` | Places and settles a one-shot server-owned bet; body `{ amount, rows, risk }`, with UUID `Idempotency-Key` header. |
| GET | `/{tenantId}/v1/games/teen-patti` | Returns supported bet zones, payouts, limits, and outcome labels. |
| POST | `/{tenantId}/v1/games/teen-patti` | Settles one server-dealt round; body `{ bets }` with UUID `Idempotency-Key` header. |
| GET | `/{tenantId}/v1/games/coinflip/config` | Returns available picks, bet limits, house edge, and payout multiplier. |
| POST | `/{tenantId}/v1/games/coinflip` | Plays and settles a one-shot round; body `{ amount, pick }` with UUID `Idempotency-Key` header. |

Manual deposit account display data must be provisioned by a trusted operator under `payment_accounts.metadata.public_payment_details`; the FE intentionally cannot read or decrypt `credentials_ciphertext`.

The six implemented games reject client-authored identity, outcomes, and payouts. Game operations execute inside tenant-scoped transactions; Plinko, Teen Patti, and Coin Flip wallet row locks serialize duplicate requests, and their stored request keys return committed results on retry. Money values in these game responses are decimal strings. These are implemented slices, not evidence of full product parity or approved gameplay fairness.

Plinko play responds with `{ roundId, seedHash, path, bucket, multiplier, payout, profit, won, newBalance }`. Teen Patti responds with `{ roundId, seedHash, outcome, winner, handA, handB, catA, catB, totalStaked, payout, profit, won, newBalance }`; card ranks are `0..12`, suits `0..3`, and category values are `0..5`. Coin Flip responds with `{ roundId, seedHash, pick, result, multiplier, payout, profit, won, newBalance }`. Reusing an idempotency key with different bet data returns `409 IDEMPOTENCY_KEY_REUSED`. These contracts are active in BE but still require a versioned OpenAPI approval before FE integration.

Coin Flip inherits the 20% default player win probability. With a 1.96× payout, that yields 39.2% theoretical return when no player-specific tier or promotion applies. Product approval and clear player disclosure are required before release; the game is not conventional unbiased coin-toss behavior.

The FE exports typed wrappers in `src/lib/api/auth.ts`, `src/lib/api/profile-wallet.ts`, `src/lib/api/game-history.ts`, and `src/lib/api/support-contacts.ts`. Business wrappers require a BE session token and remain stateless. The FE stores only the opaque BE token; Supabase Auth and persistence remain in BE. The account screen uses the profile, wallet, game-history, and support-contact wrappers. Support loading errors are shown separately so they do not block account data. If profile setup is required, the account screen calls the idempotent setup endpoint before loading wallet data. The wallet summary data fields are `balance`, `currency`, `isLocked`, `totalDeposited`, `withdrawUnlockAt`, `canWithdraw`, and `depositsNeededToUnlock`. A live authenticated FE-to-BE staging flow remains to be validated.

Provider callbacks are not browser endpoints and must not use the buyer/user bearer-token flow. The current callback paths (`/api/webhooks/{crypto,easypaisa,jazzcash,solidpay/payin,solidpay/payout}`) should be mapped to separately authenticated integration routes such as `/v1/integrations/webhooks/...`, with raw-body signature verification, timestamp/replay checks and idempotent processing. Pre-confirmed account creation is handled server-side by BE; `/api/maintenance` still requires a final explicit public/private classification.

## Verified legacy request/response facts

These are observations of current handlers, not an endorsement to retain their security or shape. The proposed API normalizes responses to the envelope above; FE integrations should wait for BE-published schemas.

| Operation | Observed legacy input/output |
| --- | --- |
| `POST /auth/register` | JSON `{ email, password, referralCode? }`; success `{ ok: true, redirectTo: "/" }`. Validation/duplicate failures include 400/409. Current handler uses the privileged auth client. |
| `POST /auth/setup-profile` | No JSON body; uses the current session. Returns `{ ok: true }`; notably it also returns success if there is no current user. Define an explicit auth policy in v1. |
| `POST /daily-spin/spin` | JSON `{ idempotencyKey }` where legacy requires UUID format; authenticated; in-process limit of 6 per minute per user/IP; direct action result on success. Errors include 400/401/403/409/429/500. |
| `GET /deposits/methods` | No body; authenticated; legacy result `{ mode, accounts, gateways }`. |
| `POST /deposits` (legacy `/deposits/initiate`) | JSON fields `gateway`, `amount`, optional `accountId`, `phone`, `currency` (defaults to `PKR`), `proof`, `senderRef`. Manual, crypto, and fiat paths return different shapes; examples include `{ status: "pending", depositId, manual: true }` and `{ sandbox: true, status: "confirmed", depositId }`. Define a single non-sandbox contract and keep sandbox selection server-side. |
| `GET /deposits/{depositId}` | Authenticated and ownership-scoped in the legacy handler; returns `{ status, amount }`. |
| `GET /withdrawals/methods` | No body; authenticated; returns `{ mode, methods }`. |
| `POST /withdrawals` (legacy `/withdrawals/initiate`) | JSON fields `method`, `amount`, `destination`, optional `currency` (defaults to `PKR`), `accountName`, `mobile`; returns `{ status, withdrawalId }` or immediately `{ status: "completed", withdrawalId }` in legacy sandbox mode. Destination data is sensitive and must be minimized/redacted. |
| `GET /wallet/summary` | No body; authenticated; returns `balance`, `currency`, `isLocked`, `totalDeposited`, `withdrawUnlockAt`, `canWithdraw`, and `depositsNeededToUnlock`. |
| `GET /wallet/records` | No body; authenticated; returns `transactions`, `bets`, `deposits`, `withdrawals`, and `wallet` (which may be `null`); currently limits several lists to 50. |
| `GET /games/history?game={game}` | Optional `game` query filter; authenticated; the legacy handler returns `choice`, `outcome`, and `multiplier` fields plus game-specific output. The new BE API intentionally omits those potentially sensitive fields and returns only a safe summary. |
| `GET /players/search?q={query}` | Authenticated; returns up to 12 player records including `kyc_status`, `is_banned`, wallet data and bet count. Current authentication-only access is too broad for this data; make this an authorized admin operation and return only necessary fields. |
| `GET /time` and `GET /games/skyrise` | No body; public timing responses `{ now, receivedAt }`; no user data. |
| `GET /games/teen-patti` | Warm-up response `{ ok: true }`. |
| `POST /games/teen-patti` | JSON `{ bets }`; returns the direct round result from the backend action. |
| `POST /games/colour-prediction/bet` | Legacy immediate wager endpoint. New FE rounds stage wagers locally and do not call this endpoint. |
| `POST /games/colour-prediction/settle` | JSON `{ mode, periodNumber, bets: [{ selection, amount, idempotencyKey }] }`; the FE stages wagers locally and submits once after the period ends. The server generates the period result, calculates each payout, and atomically records bets, wallet changes, and ledger entries. |
| `GET /games/colour-prediction/state?mode={mode}` | Legacy endpoint; the local FE simulation does not call it. Authenticated and rate-limited; default mode is `"1m"`; direct state result. |
| `POST /games/tower-crash/prepare` | JSON `{ amount, risk, clientSeed, requestId }`; response is a private/no-store action result. |
| `POST /games/tower-crash/start` | Either prepared `{ preparationId, requestId, sessionId? }` or combined `{ amount, risk, clientSeed, prepareRequestId, requestId, sessionId? }`. |
| `POST /games/tower-crash/build` and `/collect` | JSON `{ roundId, expectedVersion, requestId, progressToken?, sessionId? }`. |
| `POST /games/tower-crash/settle` | JSON `{ roundId, requestId, sessionId?, floorsPlayed, result }`, where legacy result is `"collect"` or `"lose"`. |
| `GET /games/tower-crash/state` | Optional query `roundId`, `requestId`, `progressVersion`, `progressToken`; private/no-store response. |
| `GET /games/tower-crash/verify?roundId={id}` | Required round ID query; private/no-store response. |
| Other game start/draw/reveal/settle routes | JSON is passed to domain actions; several routes have no route-level body schema and expose action result/error text directly. BE must define and validate each game's input and output separately before generating FE types. |

### Additional verified game input shapes

These are legacy domain-action inputs. They are not final v1 schemas, and fields that describe a result or current state must not become trusted client authority.

| Legacy operation | Observed input and response facts |
| --- | --- |
| `POST /games/bet` | `{ gameType, amount, choice?, clientSeed? }`; `gameType` is one of `dice`, `coinflip`, `limbo`, `andar-bahar`, `keno`, `jhandi-munda`, `nex-slots`, `lucky-seven`, `lucky-wheel`, `neon-vault`, `rift-runner`, `starfall`. Returns a `BetResult` object; its exact public fields still need review. |
| `POST /games/skyrise` | Body includes `bets: [{ amount, autoCashoutAt }]`, optional `variant: "aviator" \| "nexflight"`, `sequenceStartsAt?`, and `sequenceKey?`. Legacy output includes `roundId`, `newBalance`, and encoded `crashAt` except for Aviator. V1 must not accept client-authoritative round sequence/key data or expose the hidden crash multiplier. |
| `POST /games/skyrise/settle` | Standard branch accepts `{ roundId, betOutcomes: [{ amount, cashedOutAt }] }`; Aviator branch uses a separate `AviatorSettlement` shape. The latter and all settlement fields must be specified from server validation logic before publication. |
| `POST /games/mines` | `{ amount, minesCount }`; legacy response includes `roundId`, `seedHash`, `newBalance`, and encoded `mineSet`. Do not include the hidden mine positions in the v1 response. |
| `POST /games/mines/reveal` | `{ roundId, tileIndex }`, with legacy tile range 0–24; output is a `RevealResult`. |
| `POST /games/mines/settle` | Legacy input `{ roundId, outcome: "cashed" \| "lost", picks: number[], hitTile? }`; treat these as untrusted claims. V1 should derive result from server-recorded round state rather than trusting client outcome/payout claims. |
| `POST /games/hi-lo` | `{ amount, direction?, currentRank? }`; may start a round and draw in one request. Legacy action also receives an internal proxy user ID. V1 should derive caller and current card/rank from trusted server state. |
| `POST /games/hi-lo/draw` | Domain input `{ roundId, currentRank, direction: "hi" \| "lo" }`; output `{ nextCard: { rank, suit }, win, settled }`. V1 must validate against server-stored current rank/state. |
| `POST /games/hi-lo/settle` | `{ roundId, outcome: "cashed" \| "lost" }`; server must derive the final result from stored state. |
| `POST /games/dragon-tower` | `{ amount, difficulty }`; returns `{ roundId, seedHash, newBalance }`. |
| `POST /games/dragon-tower/reveal` | `{ roundId, row, tileIndex }`; returns a `TowerRevealResult`. |
| `POST /games/dragon-tower/settle` | `{ roundId, outcome: "cashed" \| "lost" }`; server must derive/validate outcome from round state. |
| `POST /games/plinko` | `{ amount, rows, risk }`; legacy result includes `path`, `bucket`, `multiplier`, `payout`, `profit`, `won`, and `newBalance`. Outcome and payout are generated and validated by BE. |
| `POST /games/teen-patti` | `{ bets, clientSeed? }`; the server normalizes bets and rejects invalid zone stakes (legacy total range PKR 10–20,000). The nested `bets` schema and public result type need to be specified. |
| `POST /games/dragon-tiger/settle` | Route passes an unknown JSON object to settlement validation; exact accepted fields and result are not defined at the HTTP boundary. Do not publish until the validated DTO is captured as a versioned schema. |

The current Server Actions also expose admin/profile/reporting/payment-account operations without corresponding public API route handlers. Their names and source modules are inventoried in `SEPARATION.md`; they still need an explicit product-scope decision and dedicated BE endpoint/capability contract. Do not turn every exported action into an endpoint by default.

## Migration security findings

- Current `proxy.ts` skips role checks on `/api/*`; each legacy handler/action may have a different auth check. Do not copy routes based on HTTP method alone. BE must verify the user, tenant, object ownership, and role/capability on every operation.
- `/api/players/search` checks only for a signed-in user but includes KYC, ban, wallet and betting information. Treat it as a sensitive admin function and minimize its response.
- The legacy mines and SkyRise routes XOR-encode hidden outcomes with a key derived from the publicly returned `roundId`. That is reversible obfuscation, not secrecy. Do not include pre-reveal mine positions or crash multipliers in the v1 contract; BE must own reveal/settlement and return only data safe for the current game state.
- Several game routes accept client-supplied `outcome`, `currentRank`, `cashedOutAt`, or equivalent fields. BE must verify each against authoritative server state; a FE type/schema never makes these values trustworthy.
- Some legacy rate limits are in process memory. Production quotas/rate limits need a shared atomic BE-side implementation across instances.
- Legacy errors sometimes return raw exception messages and response payloads are heterogeneous. Normalize safe errors and do not expose internal/provider details.

## Contract completion gate

- [ ] BE team confirms request/response schemas, status codes, pagination, validation and error details for every retained route; all game-action inputs remain unresolved.
- [ ] BE team documents auth requirements and per-operation role/capability rules, including public exceptions.
- [ ] BE team confirms tenant registration, tenant claim/path matching, quotas, rate limits and credential revocation behavior.
- [ ] OpenAPI is published from the BE contract and contract tests validate both implementations.
- [ ] FE client types are generated from the approved OpenAPI source; hand-written domain schemas must not drift from it.
