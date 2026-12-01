"use server";

import crypto from "crypto";
import { and, desc, eq, sql, type SQLWrapper } from "drizzle-orm";
import { db } from "@/lib/db";
import { createClient } from "@/lib/supabase/server";
import { bets, game_rounds, tower_crash_active_rounds, tower_crash_preparations, tower_crash_requests, transactions, wallets } from "@/lib/supabase/schema";
import { assertGamePlayable } from "@/lib/games-registry";
import { getPlayerWinProbability } from "@/lib/player-win-probability";
import { MIN_BET, MAX_BET } from "@/lib/finance-limits";
import { TOWER_CRASH_PUBLIC_CONFIG, TOWER_CRASH_RISKS, formatMultiplier, formatPkrMinor, isTowerCrashRisk, parsePkrMinor, towerCrashMultiplierScaled, towerCrashPayoutMinor, towerCrashTerminal, type TowerCrashRisk } from "@/lib/games/tower-crash";
import { canonicalTowerCrashCommitment, createTowerCrashSeed, towerCrashDraw, towerCrashProgressToken, settleTowerCrashLocalOutcome } from "@/lib/games/tower-crash-engine.server";
import { towerCrashPublicState, type TowerCrashPrivateOutcome } from "@/lib/games/tower-crash-public";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const hashPayload = (value: unknown) => crypto.createHash("sha256").update(JSON.stringify(value)).digest("hex");
const palette = (floor: number) => (["green", "charcoal", "yellow", "red"] as const)[(floor - 1) % 4];
const placement = (floor: number, proof: string) => ({ floor, x: (parseInt(proof.slice(0, 6), 16) / 0xffffff - .5) * .16, palette: palette(floor), perfect: parseInt(proof.slice(6, 10), 16) % 5 === 0 });

async function userId() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const id = data?.claims?.sub as string | undefined;
  if (!id) throw new Error("UNAUTHORIZED");
  return id;
}

function validInput(value: unknown) { if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("INVALID_INPUT"); }
function validRequestId(value: string) { if (typeof value !== "string" || !UUID.test(value)) throw new Error("INVALID_REQUEST_ID"); }
function outcomeOf(value: unknown) { return value as TowerCrashPrivateOutcome; }
function balanceMinor(balance: string) { return parsePkrMinor(balance); }

type TowerTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];
type PreparationRow = typeof tower_crash_preparations.$inferSelect;
type ReceiptRef = { request_id?: string; action: string; payload_hash: string; preparation_id?: string | null; round_id: string | null };
const parseJson = <T,>(value: unknown) => (typeof value === "string" ? JSON.parse(value) : value) as T;

// The database is far away and every parameterized statement costs two network
// round trips (prepare:false), so a step's writes go out as ONE statement: each
// write is a data-modifying CTE. Postgres runs every one exactly once, atomically,
// inside the caller's transaction (still under its wallet lock), and checks
// foreign keys at the end of the statement. Callers must never touch the same row
// twice in one call: sibling CTEs run in an unspecified order.
async function writeTogether(tx: TowerTransaction, writes: SQLWrapper[]) {
  await tx.execute(sql`with ${sql.join(writes.map((write, i) => sql`${sql.raw(`w${i}`)} as ${write}`), sql`, `)} select 1`);
}

async function loseAbandonedRound(tx: TowerTransaction, round: typeof game_rounds.$inferSelect) {
  const outcome = outcomeOf(round.outcome);
  if (outcome.result !== "active") return;
  outcome.version++; outcome.result = "crashed"; outcome.abandoned = true; outcome.terminalPayoutMinor = "0";
  await tx.update(game_rounds).set({ outcome, multiplier: "0.0000", status: "completed", completed_at: new Date() }).where(eq(game_rounds.id, round.id));
  await tx.update(bets).set({ payout: "0.00", profit: formatPkrMinor(-BigInt(outcome.stakeMinor)), status: "settled", choice: { risk: outcome.risk, result: "abandoned" } }).where(eq(bets.round_id, round.id));
  await tx.delete(tower_crash_active_rounds).where(eq(tower_crash_active_rounds.round_id, round.id));
}

// Safe steps are carried by a server-signed receipt in page memory. Only
// start and settlement write round history. Never accept client-chosen results.
function restoreProgress(outcome: TowerCrashPrivateOutcome, roundId: string, version?: number, token?: string) {
  if (outcome.result !== "active" || version === undefined || version <= outcome.version) return;
  if (!Number.isInteger(version) || version > 20 || typeof token !== "string" || !/^[a-f0-9]{64}$/.test(token)) throw new Error("STALE_VERSION");
  const expected = towerCrashProgressToken(outcome.serverSeed, roundId, version);
  if (!crypto.timingSafeEqual(Buffer.from(token, "hex"), Buffer.from(expected, "hex"))) throw new Error("STALE_VERSION");
  while (outcome.version < version) {
    const floor = outcome.floorsCleared + 1;
    const draw = towerCrashDraw(outcome.serverSeed, `floor:${floor}`, outcome.drawScheme ? { clientSeed: outcome.clientSeed, nonce: 0 } : undefined);
    if (draw.value >= TOWER_CRASH_RISKS[outcome.risk].safePercent / 100 || towerCrashTerminal(outcome.risk, floor)) throw new Error("STALE_VERSION");
    outcome.version++; outcome.floorsCleared = floor;
    outcome.placements.push(placement(floor, draw.proof));
    outcome.drawAudit.push({ purpose: `floor:${floor}`, value: draw.value, proof: draw.proof, passed: true });
  }
}

export async function prepareTowerCrash(input: { amount: string; risk: string; clientSeed: string; requestId: string }) {
  const owner = await userId(); validInput(input); validRequestId(input.requestId);
  if (!isTowerCrashRisk(input.risk)) throw new Error("INVALID_RISK");
  const risk = input.risk;
  if (typeof input.clientSeed !== "string" || input.clientSeed.length < 1 || input.clientSeed.length > 128) throw new Error("INVALID_CLIENT_SEED");
  const stakeMinor = parsePkrMinor(input.amount);
  if (stakeMinor < BigInt(MIN_BET * 100) || stakeMinor > BigInt(MAX_BET * 100)) throw new Error("AMOUNT_OUT_OF_RANGE");
  await assertGamePlayable("tower-crash");
  const payload = { amount: formatPkrMinor(stakeMinor), risk, clientSeed: input.clientSeed };
  const payloadHash = hashPayload(payload);
  const probability = await getPlayerWinProbability(owner, Number(stakeMinor) / 100);
  const winProbabilityBps = Math.round(Math.min(100, Math.max(0, probability.winProbability)) * 100);

  return db.transaction(async (tx) => {
    const [wallet] = await tx.select().from(wallets).where(and(eq(wallets.user_id, owner), eq(wallets.currency, "PKR"))).for("update").limit(1);
    if (!wallet) throw new Error("WALLET_NOT_FOUND");
    const [existing] = await tx.select().from(tower_crash_requests).where(and(eq(tower_crash_requests.user_id, owner), eq(tower_crash_requests.request_id, input.requestId))).limit(1);
    if (existing) {
      if (existing.action !== "prepare" || existing.payload_hash !== payloadHash) throw new Error("REQUEST_CONFLICT");
      return existing.response;
    }
    const { seed, seedHash } = createTowerCrashSeed();
    const commitment = canonicalTowerCrashCommitment({ seedHash, clientSeed: input.clientSeed, nonce: 0, risk, stakeMinor: stakeMinor.toString(), winProbabilityBps, drawScheme: "hmac-context-v2" });
    const expiresAt = new Date(Date.now() + 5 * 60_000);
    const [prep] = await tx.insert(tower_crash_preparations).values({
      user_id: owner, request_id: input.requestId, stake_minor: stakeMinor.toString(), risk,
      client_seed: input.clientSeed, server_seed: seed, seed_hash: seedHash, commitment,
      policy_snapshot: { modelVersion: "tower-crash-v1", drawScheme: "hmac-context-v2", winProbabilityBps, isPromo: probability.isPromo, uncapped: probability.uncapped, conditionalSafePercent: TOWER_CRASH_RISKS[risk].safePercent },
      expires_at: expiresAt,
    }).returning();
    const response = { preparationId: prep.id, requestId: input.requestId, seedHash, commitment, expiresAt: expiresAt.toISOString(), publicConfig: TOWER_CRASH_PUBLIC_CONFIG, winProbabilityPercent: winProbabilityBps / 100, firstBuildSuccessPercent: (winProbabilityBps / 100) * TOWER_CRASH_RISKS[risk].safePercent / 100 };
    await tx.insert(tower_crash_requests).values({ user_id: owner, request_id: input.requestId, action: "prepare", payload_hash: payloadHash, preparation_id: prep.id, response });
    return response;
  });
}

async function clearAbandonedRound(tx: TowerTransaction, owner: string, activeRoundId: string | undefined, sessionId: string | undefined) {
  if (!activeRoundId) return;
  const [previous] = await tx.select().from(game_rounds).where(and(eq(game_rounds.id, activeRoundId), eq(game_rounds.game_type, "tower-crash"))).for("update").limit(1);
  if (!sessionId || !previous || outcomeOf(previous.outcome).ownerId !== owner || outcomeOf(previous.outcome).sessionId === sessionId) throw new Error("ACTIVE_ROUND_EXISTS");
  // Rounds are never resumed: a tower left unsettled (page closed, or its loss
  // settlement never arrived) is lost when the player starts the next one.
  await loseAbandonedRound(tx, previous);
}

// Draws the round from its committed preparation and returns the stake's writes
// (round, debit, ledger, bet, active marker) and response. Both start paths use it,
// so they book a round identically; the caller sends the writes in one statement.
function stakeRound(tx: TowerTransaction, owner: string, wallet: typeof wallets.$inferSelect, prep: PreparationRow, input: { requestId: string; sessionId?: string; browserPlay?: boolean }) {
  const stakeMinor = BigInt(prep.stake_minor); const before = balanceMinor(wallet.balance);
  if (before < stakeMinor) throw new Error("INSUFFICIENT_BALANCE");
  const snap = prep.policy_snapshot as { winProbabilityBps: number; isPromo: boolean; uncapped: boolean; drawScheme?: "hmac-context-v2" };
  const context = snap.drawScheme ? { clientSeed: prep.client_seed, nonce: 0 } : undefined;
  const gate = towerCrashDraw(prep.server_seed, "gate", context); const floorDraw = towerCrashDraw(prep.server_seed, "floor:1", context);
  const gatePassed = gate.value < snap.winProbabilityBps / 10_000;
  const safe = gatePassed && floorDraw.value < TOWER_CRASH_RISKS[prep.risk as TowerCrashRisk].safePercent / 100;
  const outcome: TowerCrashPrivateOutcome = {
    sessionId: input.sessionId, browserPlay: input.browserPlay,
    version: 1, ownerId: owner, risk: prep.risk as TowerCrashRisk, stakeMinor: prep.stake_minor, drawScheme: snap.drawScheme,
    floorsCleared: safe ? 1 : 0, result: safe ? "active" : "crashed", serverSeed: prep.server_seed,
    seedHash: prep.seed_hash, commitment: prep.commitment, clientSeed: prep.client_seed,
    winProbabilityBps: snap.winProbabilityBps, isPromo: snap.isPromo, uncapped: snap.uncapped,
    gatePassed, drawAudit: [
      { purpose: "gate", value: gate.value, proof: gate.proof, passed: gatePassed },
      { purpose: "floor:1", value: floorDraw.value, proof: floorDraw.proof, passed: safe },
    ], placements: safe ? [placement(1, floorDraw.proof)] : [], terminalPayoutMinor: safe ? undefined : "0",
  };
  if (input.browserPlay) {
    outcome.floorsCleared = 0; outcome.result = "active"; outcome.placements = [];
    outcome.drawAudit = outcome.drawAudit.filter(draw => draw.purpose === "gate");
    outcome.terminalPayoutMinor = undefined;
  }
  const registered = outcome.result === "active";
  const roundId = crypto.randomUUID();
  const after = before - stakeMinor;
  const writes: SQLWrapper[] = [
    tx.insert(game_rounds).values({
      id: roundId, game_type: "tower-crash", server_seed: prep.server_seed, server_seed_hash: prep.seed_hash, client_seed: prep.client_seed, nonce: 0,
      outcome, multiplier: outcome.floorsCleared ? formatMultiplier(towerCrashMultiplierScaled(outcome.risk, 1)) : "0.0000", house_edge: "0.0100",
      win_probability: (snap.winProbabilityBps / 100).toFixed(2), effective_win_probability: (snap.winProbabilityBps / 100).toFixed(2), expected_rtp: null,
      is_promo: snap.isPromo, is_win_round: gatePassed, status: registered ? "pending" : "completed", completed_at: registered ? null : new Date(),
    }),
    tx.update(wallets).set({ balance: formatPkrMinor(after), total_wagered: formatPkrMinor(balanceMinor(wallet.total_wagered) + stakeMinor), updated_at: new Date() }).where(eq(wallets.id, wallet.id)),
    tx.insert(transactions).values({ wallet_id: wallet.id, type: "bet", amount: formatPkrMinor(-stakeMinor), balance_before: formatPkrMinor(before), balance_after: formatPkrMinor(after), reference_type: "game_round", reference_id: roundId, description: "tower-crash — stake placed", metadata: { action: "start", requestId: input.requestId } }),
    tx.insert(bets).values({ user_id: owner, round_id: roundId, amount: formatPkrMinor(stakeMinor), currency: "PKR", choice: { risk: outcome.risk }, payout: "0.00", profit: registered ? "0.00" : formatPkrMinor(-stakeMinor), status: registered ? "placed" : "settled" }),
  ];
  if (registered) writes.push(tx.insert(tower_crash_active_rounds).values({ user_id: owner, currency: "PKR", round_id: roundId }));
  return { roundId, writes, response: { requestId: input.requestId, ...towerCrashPublicState(outcome, after, roundId) } };
}

export async function startTowerCrash(input: { preparationId: string; requestId: string; sessionId?: string; browserPlay?: boolean }) {
  const owner = await userId(); validInput(input); validRequestId(input.requestId); validRequestId(input.preparationId);
  if (input.sessionId !== undefined) validRequestId(input.sessionId);
  if (input.browserPlay !== undefined && typeof input.browserPlay !== "boolean") throw new Error("INVALID_INPUT");
  const payloadHash = hashPayload({ preparationId: input.preparationId, ...(input.sessionId ? { sessionId: input.sessionId } : {}), ...(input.browserPlay ? { browserPlay: true } : {}) });
  return db.transaction(async (tx) => {
    const [wallet] = await tx.select().from(wallets).where(and(eq(wallets.user_id, owner), eq(wallets.currency, "PKR"))).for("update").limit(1);
    if (!wallet) throw new Error("WALLET_NOT_FOUND");
    const [receipt] = await tx.select().from(tower_crash_requests).where(and(eq(tower_crash_requests.user_id, owner), eq(tower_crash_requests.request_id, input.requestId))).limit(1);
    if (receipt) {
      if (receipt.action !== "start" || receipt.payload_hash !== payloadHash) throw new Error("REQUEST_CONFLICT");
      const [current] = await tx.select().from(game_rounds).where(eq(game_rounds.id, receipt.round_id!)).limit(1);
      if (!current || outcomeOf(current.outcome).ownerId !== owner) throw new Error("ROUND_NOT_FOUND");
      return { requestId: input.requestId, ...towerCrashPublicState(outcomeOf(current.outcome), balanceMinor(wallet.balance), current.id), replayed: true };
    }
    await assertGamePlayable("tower-crash");
    if (wallet.is_locked) throw new Error("WALLET_LOCKED");
    const [prep] = await tx.select().from(tower_crash_preparations).where(and(eq(tower_crash_preparations.id, input.preparationId), eq(tower_crash_preparations.user_id, owner))).for("update").limit(1);
    if (!prep) throw new Error("PREPARATION_NOT_FOUND");
    if (prep.consumed_round_id) throw new Error("PREPARATION_CONSUMED");
    if (prep.expires_at.getTime() <= Date.now()) throw new Error("PREPARATION_EXPIRED");
    const [active] = await tx.select().from(tower_crash_active_rounds).where(and(eq(tower_crash_active_rounds.user_id, owner), eq(tower_crash_active_rounds.currency, "PKR"))).limit(1);
    await clearAbandonedRound(tx, owner, active?.round_id, input.sessionId);
    const stake = stakeRound(tx, owner, wallet, prep, input);
    await writeTogether(tx, [
      ...stake.writes,
      tx.update(tower_crash_preparations).set({ consumed_round_id: stake.roundId }).where(eq(tower_crash_preparations.id, prep.id)),
      tx.insert(tower_crash_requests).values({ user_id: owner, request_id: input.requestId, action: "start", payload_hash: payloadHash, preparation_id: prep.id, round_id: stake.roundId, response: stake.response }),
    ]);
    return stake.response;
  });
}

// The browser's single start request: prepare + start in ONE transaction (one
// wallet lock, one receipt lookup, one write statement) instead of two. The seed
// and commitment are still fixed before the stake is drawn against them, and both
// request receipts are written, so retries of either id replay exactly as before.
export async function prepareAndStartTowerCrash(input: { amount: string; risk: string; clientSeed: string; prepareRequestId: string; requestId: string; sessionId?: string }) {
  const owner = await userId(); validInput(input); validRequestId(input.prepareRequestId);
  if (!isTowerCrashRisk(input.risk)) throw new Error("INVALID_RISK");
  const risk = input.risk;
  if (typeof input.clientSeed !== "string" || input.clientSeed.length < 1 || input.clientSeed.length > 128) throw new Error("INVALID_CLIENT_SEED");
  const stakeMinor = parsePkrMinor(input.amount);
  if (stakeMinor < BigInt(MIN_BET * 100) || stakeMinor > BigInt(MAX_BET * 100)) throw new Error("AMOUNT_OUT_OF_RANGE");
  const payloadHash = hashPayload({ amount: formatPkrMinor(stakeMinor), risk, clientSeed: input.clientSeed });
  validRequestId(input.requestId);
  if (input.sessionId !== undefined) validRequestId(input.sessionId);
  // The game-status gate and the win probability (both cached, but a cache miss is
  // a remote query) run on their own pooled connections while the transaction
  // takes the wallet lock, and are awaited inside it before anything is decided.
  // The catches only stop an early transaction failure from leaving a rejection
  // unhandled; the awaited promises still throw.
  const playable = assertGamePlayable("tower-crash");
  const probabilityPending = getPlayerWinProbability(owner, Number(stakeMinor) / 100);
  playable.catch(() => {}); probabilityPending.catch(() => {});

  const result = await db.transaction(async (tx) => {
    const [wallet] = await tx.select().from(wallets).where(and(eq(wallets.user_id, owner), eq(wallets.currency, "PKR"))).for("update").limit(1);
    await playable;
    if (!wallet) throw new Error("WALLET_NOT_FOUND");
    // Read after the wallet lock is held, as a separate statement, so it sees every
    // receipt/active round committed by an earlier holder of that lock.
    const rows = await tx.execute(sql`select
      (select coalesce(json_agg(json_build_object('request_id', r.request_id, 'action', r.action, 'payload_hash', r.payload_hash, 'preparation_id', r.preparation_id, 'round_id', r.round_id)), '[]'::json)
         from ${tower_crash_requests} r where r.user_id = ${owner} and r.request_id in (${input.prepareRequestId}, ${input.requestId})) as receipts,
      (select a.round_id from ${tower_crash_active_rounds} a where a.user_id = ${owner} and a.currency = 'PKR' limit 1) as active_round_id`);
    const found = rows[0] as { receipts: unknown; active_round_id: string | null };
    const receipts = parseJson<ReceiptRef[]>(found.receipts);
    const prepared = receipts.find(receipt => receipt.request_id === input.prepareRequestId);
    if (prepared) {
      if (prepared.action !== "prepare" || prepared.payload_hash !== payloadHash) throw new Error("REQUEST_CONFLICT");
      // A retry of a start that already committed: replay it right here (what
      // startTowerCrash's receipt check returns). Anything else (a prepare that was
      // never started, or a mismatched start receipt) goes through startTowerCrash
      // in its own transaction, exactly as the two-step path always did.
      const started = receipts.find(receipt => receipt !== prepared && receipt.request_id === input.requestId);
      const startHash = hashPayload({ preparationId: prepared.preparation_id, ...(input.sessionId ? { sessionId: input.sessionId } : {}), browserPlay: true });
      if (started && started.action === "start" && started.payload_hash === startHash) {
        const [current] = await tx.select().from(game_rounds).where(eq(game_rounds.id, started.round_id!)).limit(1);
        if (!current || outcomeOf(current.outcome).ownerId !== owner) throw new Error("ROUND_NOT_FOUND");
        return { response: { requestId: input.requestId, ...towerCrashPublicState(outcomeOf(current.outcome), balanceMinor(wallet.balance), current.id), replayed: true } };
      }
      return { replayPreparationId: prepared.preparation_id! };
    }
    // Without a prepare receipt the old path made a brand-new preparation, so an
    // existing start receipt (or reusing one id for both) could only conflict.
    if (receipts.length || input.requestId === input.prepareRequestId) throw new Error("REQUEST_CONFLICT");
    if (wallet.is_locked) throw new Error("WALLET_LOCKED");

    const probability = await probabilityPending;
    const winProbabilityBps = Math.round(Math.min(100, Math.max(0, probability.winProbability)) * 100);
    const { seed, seedHash } = createTowerCrashSeed();
    const commitment = canonicalTowerCrashCommitment({ seedHash, clientSeed: input.clientSeed, nonce: 0, risk, stakeMinor: stakeMinor.toString(), winProbabilityBps, drawScheme: "hmac-context-v2" });
    const expiresAt = new Date(Date.now() + 5 * 60_000);
    const prep: PreparationRow = {
      id: crypto.randomUUID(), user_id: owner, request_id: input.prepareRequestId, stake_minor: stakeMinor.toString(), risk,
      client_seed: input.clientSeed, server_seed: seed, seed_hash: seedHash, commitment,
      policy_snapshot: { modelVersion: "tower-crash-v1", drawScheme: "hmac-context-v2", winProbabilityBps, isPromo: probability.isPromo, uncapped: probability.uncapped, conditionalSafePercent: TOWER_CRASH_RISKS[risk].safePercent },
      expires_at: expiresAt, consumed_round_id: null, created_at: new Date(),
    };
    const prepareResponse = { preparationId: prep.id, requestId: input.prepareRequestId, seedHash, commitment, expiresAt: expiresAt.toISOString(), publicConfig: TOWER_CRASH_PUBLIC_CONFIG, winProbabilityPercent: winProbabilityBps / 100, firstBuildSuccessPercent: (winProbabilityBps / 100) * TOWER_CRASH_RISKS[risk].safePercent / 100 };

    await clearAbandonedRound(tx, owner, found.active_round_id ?? undefined, input.sessionId);
    const startInput = { preparationId: prep.id, requestId: input.requestId, sessionId: input.sessionId, browserPlay: true };
    const stake = stakeRound(tx, owner, wallet, prep, startInput);
    const startHash = hashPayload({ preparationId: prep.id, ...(input.sessionId ? { sessionId: input.sessionId } : {}), browserPlay: true });
    await writeTogether(tx, [
      tx.insert(tower_crash_preparations).values({ ...prep, created_at: undefined, consumed_round_id: stake.roundId }),
      ...stake.writes,
      tx.insert(tower_crash_requests).values([
        { user_id: owner, request_id: input.prepareRequestId, action: "prepare", payload_hash: payloadHash, preparation_id: prep.id, response: prepareResponse },
        { user_id: owner, request_id: input.requestId, action: "start", payload_hash: startHash, preparation_id: prep.id, round_id: stake.roundId, response: stake.response },
      ]),
    ]);
    return { response: stake.response };
  });
  if (result.replayPreparationId) return startTowerCrash({ preparationId: result.replayPreparationId, requestId: input.requestId, sessionId: input.sessionId, browserPlay: true });
  return result.response!;
}

type TowerMutation = { roundId: string; expectedVersion?: number; requestId: string; progressToken?: string; sessionId?: string; floorsPlayed?: number; result?: "collect" | "lose" };
async function mutateActive(input: TowerMutation, action: "build" | "collect" | "settle") {
  const owner = await userId(); validInput(input); validRequestId(input.requestId); validRequestId(input.roundId);
  if (action !== "settle" && (!Number.isInteger(input.expectedVersion) || input.expectedVersion! < 1)) throw new Error("INVALID_VERSION");
  if (action === "settle" && (!Number.isInteger(input.floorsPlayed) || input.floorsPlayed! < 1 || input.floorsPlayed! > 20 || !["collect", "lose"].includes(input.result!))) throw new Error("INVALID_INPUT");
  const payloadHash = hashPayload(action === "settle" ? { roundId: input.roundId, floorsPlayed: input.floorsPlayed, result: input.result } : { roundId: input.roundId, expectedVersion: input.expectedVersion });
  return db.transaction(async (tx) => {
    const [wallet] = await tx.select().from(wallets).where(and(eq(wallets.user_id, owner), eq(wallets.currency, "PKR"))).for("update").limit(1);
    if (!wallet) throw new Error("WALLET_NOT_FOUND");
    // Round lock and receipt lookup in one statement, still after the wallet lock:
    // receipts are only written under that lock, so this snapshot sees them all.
    const receiptLookup = and(eq(tower_crash_requests.user_id, owner), eq(tower_crash_requests.request_id, input.requestId));
    const [locked] = await tx.select({
      round: game_rounds,
      receipt: sql<unknown>`(select json_build_object('action', ${tower_crash_requests.action}, 'payload_hash', ${tower_crash_requests.payload_hash}, 'round_id', ${tower_crash_requests.round_id}) from ${tower_crash_requests} where ${receiptLookup} limit 1)`,
    }).from(game_rounds).where(and(eq(game_rounds.id, input.roundId), eq(game_rounds.game_type, "tower-crash"))).for("update").limit(1);
    const receipt = locked ? parseJson<ReceiptRef | null>(locked.receipt) : (await tx.select().from(tower_crash_requests).where(receiptLookup).limit(1))[0];
    if (receipt) {
      if (receipt.action !== action || receipt.payload_hash !== payloadHash) throw new Error("REQUEST_CONFLICT");
      const [current] = locked && locked.round.id === receipt.round_id ? [locked.round] : await tx.select().from(game_rounds).where(eq(game_rounds.id, receipt.round_id!)).limit(1);
      if (!current || outcomeOf(current.outcome).ownerId !== owner) throw new Error("ROUND_NOT_FOUND");
      return { requestId: input.requestId, ...towerCrashPublicState(outcomeOf(current.outcome), balanceMinor(wallet.balance), current.id), replayed: true };
    }
    const round = locked?.round;
    if (!round) throw new Error("ROUND_NOT_FOUND");
    let outcome = outcomeOf(round.outcome);
    if (outcome.ownerId !== owner) throw new Error("ROUND_NOT_FOUND");
    if (outcome.sessionId && outcome.sessionId !== input.sessionId) throw new Error("SESSION_CLOSED");
    if (outcome.result !== "active") throw new Error("ROUND_COMPLETED");
    if (action === "settle" ? !outcome.browserPlay : outcome.browserPlay) throw new Error("INVALID_INPUT");
    if (action !== "settle") {
      restoreProgress(outcome, round.id, input.expectedVersion, input.progressToken);
      if (outcome.version !== input.expectedVersion) throw new Error("STALE_VERSION");
    }
    const before = balanceMinor(wallet.balance); const stakeMinor = BigInt(outcome.stakeMinor);
    let payout = BigInt(0);
    if (action === "settle") {
      outcome = settleTowerCrashLocalOutcome(outcome, input.floorsPlayed!, input.result!);
      if (outcome.result !== "crashed") payout = towerCrashPayoutMinor(stakeMinor, towerCrashMultiplierScaled(outcome.risk, outcome.floorsCleared));
    } else if (action === "build") {
      const nextFloor = outcome.floorsCleared + 1; const draw = towerCrashDraw(outcome.serverSeed, `floor:${nextFloor}`, outcome.drawScheme ? { clientSeed: outcome.clientSeed, nonce: 0 } : undefined);
      const safe = draw.value < TOWER_CRASH_RISKS[outcome.risk].safePercent / 100;
      outcome.version += 1; outcome.drawAudit.push({ purpose: `floor:${nextFloor}`, value: draw.value, proof: draw.proof, passed: safe });
      if (safe) {
        outcome.floorsCleared = nextFloor; outcome.placements.push(placement(nextFloor, draw.proof));
        if (towerCrashTerminal(outcome.risk, nextFloor)) { outcome.result = "auto-collected"; payout = towerCrashPayoutMinor(stakeMinor, towerCrashMultiplierScaled(outcome.risk, nextFloor)); }
      } else { outcome.result = "crashed"; outcome.terminalPayoutMinor = "0"; }
    } else {
      if (outcome.floorsCleared < 1) throw new Error("NOT_COLLECTABLE");
      outcome.version += 1; outcome.result = "collected";
      payout = towerCrashPayoutMinor(stakeMinor, towerCrashMultiplierScaled(outcome.risk, outcome.floorsCleared));
    }
    const terminal = outcome.result !== "active";
    if (!terminal) return { requestId: input.requestId, ...towerCrashPublicState(outcome, before, round.id) };
    if (terminal) outcome.terminalPayoutMinor = payout.toString();
    const after = before + payout;
    const response = { requestId: input.requestId, ...towerCrashPublicState(outcome, after, round.id) };
    const writes: SQLWrapper[] = [];
    if (payout > BigInt(0)) {
      writes.push(tx.update(wallets).set({ balance: formatPkrMinor(after), total_won: formatPkrMinor(balanceMinor(wallet.total_won) + payout), updated_at: new Date() }).where(eq(wallets.id, wallet.id)));
      writes.push(tx.insert(transactions).values({ wallet_id: wallet.id, type: "bet", amount: formatPkrMinor(payout), balance_before: formatPkrMinor(before), balance_after: formatPkrMinor(after), reference_type: "game_round", reference_id: round.id, description: `tower-crash — ${outcome.result}`, metadata: { action, requestId: input.requestId } }));
    }
    writes.push(tx.update(game_rounds).set({ outcome, multiplier: outcome.floorsCleared ? formatMultiplier(towerCrashMultiplierScaled(outcome.risk, outcome.floorsCleared)) : "0.0000", status: terminal ? "completed" : "pending", completed_at: terminal ? new Date() : null }).where(eq(game_rounds.id, round.id)));
    if (terminal) {
      writes.push(tx.update(bets).set({ payout: formatPkrMinor(payout), profit: formatPkrMinor(payout - stakeMinor), status: "settled", choice: { risk: outcome.risk, floorsCleared: outcome.floorsCleared, result: outcome.result } }).where(eq(bets.round_id, round.id)));
      writes.push(tx.delete(tower_crash_active_rounds).where(and(eq(tower_crash_active_rounds.user_id, owner), eq(tower_crash_active_rounds.round_id, round.id))));
    }
    writes.push(tx.insert(tower_crash_requests).values({ user_id: owner, request_id: input.requestId, action, payload_hash: payloadHash, round_id: round.id, response }));
    await writeTogether(tx, writes);
    return response;
  });
}

export async function buildTowerCrash(input: { roundId: string; expectedVersion: number; requestId: string; progressToken?: string; sessionId?: string }) { return mutateActive(input, "build"); }
export async function collectTowerCrash(input: { roundId: string; expectedVersion: number; requestId: string; progressToken?: string; sessionId?: string }) { return mutateActive(input, "collect"); }
export async function settleTowerCrash(input: { roundId: string; requestId: string; sessionId?: string; floorsPlayed: number; result: "collect" | "lose" }) { return mutateActive(input, "settle"); }

export async function getTowerCrashState(input: { roundId?: string; requestId?: string; progressVersion?: number; progressToken?: string }) {
  const owner = await userId(); validInput(input);
  return db.transaction(async (tx) => {
  const [wallet] = await tx.select().from(wallets).where(and(eq(wallets.user_id, owner), eq(wallets.currency, "PKR"))).limit(1);
  if (!wallet) return { state: null, latestBalance: "0.00" };
  let roundId = input.roundId, receiptFound = false;
  if (input.requestId) {
    validRequestId(input.requestId);
    const [receipt] = await tx.select().from(tower_crash_requests).where(and(eq(tower_crash_requests.user_id, owner), eq(tower_crash_requests.request_id, input.requestId))).limit(1);
    roundId = receipt?.round_id ?? undefined;
    receiptFound = !!receipt?.round_id;
  }
  if (!input.requestId || !roundId) {
    const [active] = await tx.select().from(tower_crash_active_rounds).where(and(eq(tower_crash_active_rounds.user_id, owner), eq(tower_crash_active_rounds.currency, "PKR"))).limit(1);
    roundId = active?.round_id ?? roundId;
  }
  if (!roundId) return { state: null, latestBalance: formatPkrMinor(balanceMinor(wallet.balance)), receiptFound };
  validRequestId(roundId);
  const [round] = await tx.select().from(game_rounds).where(and(eq(game_rounds.id, roundId), eq(game_rounds.game_type, "tower-crash"))).limit(1);
  if (!round || outcomeOf(round.outcome).ownerId !== owner) throw new Error("ROUND_NOT_FOUND");
  const outcome = outcomeOf(round.outcome);
  if (round.id === input.roundId) restoreProgress(outcome, round.id, input.progressVersion, input.progressToken);
  return { state: towerCrashPublicState(outcome, balanceMinor(wallet.balance), round.id), latestBalance: formatPkrMinor(balanceMinor(wallet.balance)), receiptFound };
  }, { isolationLevel: "repeatable read", accessMode: "read only" });
}

export async function verifyTowerCrash(roundId: string) {
  const owner = await userId(); validRequestId(roundId);
  const [round] = await db.select().from(game_rounds).where(and(eq(game_rounds.id, roundId), eq(game_rounds.game_type, "tower-crash"), eq(game_rounds.status, "completed"))).orderBy(desc(game_rounds.created_at)).limit(1);
  if (!round) throw new Error("ROUND_NOT_FOUND");
  const outcome = outcomeOf(round.outcome); if (outcome.ownerId !== owner) throw new Error("ROUND_NOT_FOUND");
  return { roundId, modelVersion: "tower-crash-v1", drawScheme: outcome.drawScheme ?? "legacy-v1", nonce: 0, serverSeed: outcome.serverSeed, seedHash: outcome.seedHash, commitment: outcome.commitment, clientSeed: outcome.clientSeed, risk: outcome.risk, stakeMinor: outcome.stakeMinor, winProbabilityBps: outcome.winProbabilityBps, drawAudit: outcome.drawAudit };
}
