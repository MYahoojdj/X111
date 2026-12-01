import assert from "node:assert/strict";
import crypto from "node:crypto";
import { sourceLoader } from "./tower-source-loader.mjs";

const owner = crypto.randomUUID(), roundId = crypto.randomUUID();
const engine = sourceLoader()("lib/games/tower-crash-engine.server.ts");
let seed;
for (let i = 0; i < 10000; i++) {
  seed = crypto.createHash("sha256").update(`progress-${i}`).digest("hex");
  if ([1, 2, 3, 4].every(f => engine.towerCrashDraw(seed, `floor:${f}`).value < .8)
    && engine.towerCrashDraw(seed, "floor:5").value >= .8) break;
}
const schema = Object.fromEntries(["bets", "game_rounds", "tower_crash_active_rounds", "tower_crash_preparations", "tower_crash_requests", "transactions", "wallets"].map(name => [name, new Proxy({ name }, { get(target, key) { return key in target ? target[key] : { table: name, key }; } })]));
const sessionId = crypto.randomUUID(), preparationId = crypto.randomUUID();
let persisted, wallet, receipts, writes, active;
const preparation = { id: preparationId, user_id: owner, expires_at: new Date(Date.now() + 60000), consumed_round_id: null, stake_minor: "10000", risk: "normal", server_seed: seed, client_seed: "client", seed_hash: "hash", commitment: "commit", policy_snapshot: { winProbabilityBps: 10000, isPromo: false, uncapped: false } };
function reset() {
  persisted = { id: roundId, game_type: "tower-crash", outcome: { sessionId, version: 1, ownerId: owner, risk: "normal", stakeMinor: "10000", floorsCleared: 1, result: "active", serverSeed: seed, seedHash: "hash", commitment: "commit", clientSeed: "client", winProbabilityBps: 10000, isPromo: false, uncapped: false, gatePassed: true, drawAudit: [], placements: [{ floor: 1, x: 0, palette: "green", perfect: false }] } };
  wallet = { id: "wallet", user_id: owner, currency: "PKR", balance: "900.00", total_won: "0.00", total_wagered: "100.00" };
  receipts = []; writes = []; active = true;
}
const matches = (row, filters) => filters.every(filter => row[filter.column.key] === filter.value);
const tx = {
  // Mock writes apply when built; the action then sends them in one tx.execute.
  execute: async () => [],
  select(selection) {
    let table, filters = [];
    const query = { from(value) { table = value.name; return query; }, where(value) { filters = Array.isArray(value) ? value : [value]; return query; }, for() { return query; }, limit() {
      const rows = table === "wallets" ? [wallet] : table === "game_rounds" ? [persisted] : table === "tower_crash_preparations" ? [preparation] : table === "tower_crash_active_rounds" ? (active ? [{ round_id: persisted.id, user_id: owner, currency: "PKR" }] : []) : receipts;
      const found = structuredClone(rows.filter(row => matches(row, filters)));
      // Round lock + receipt subquery: { round, receipt } with the receipt filters taken from the sql`` values.
      if (selection?.round) { const lookup = selection.receipt.values.find(Array.isArray); return Promise.resolve(found.map(round => ({ round, receipt: structuredClone(receipts.find(row => matches(row, lookup)) ?? null) }))); }
      return Promise.resolve(found);
    } };
    return query;
  },
  insert(table) { return { values(value) { writes.push(table.name); if (table.name === "tower_crash_requests") receipts.push(...[value].flat()); if (table.name === "tower_crash_active_rounds") active = true; if (table.name === "game_rounds" && value.id) persisted = structuredClone(value); const result = Promise.resolve(); result.returning = async () => { persisted = { id: crypto.randomUUID(), ...structuredClone(value) }; return [structuredClone(persisted)]; }; return result; } }; },
  update(table) { return { set(value) { return { where() { writes.push(table.name); if (table.name === "wallets" || table.name === "game_rounds") Object.assign(table.name === "wallets" ? wallet : persisted, structuredClone(value)); return Promise.resolve(); } }; } }; },
  delete(table) { return { where() { writes.push(table.name); if (table.name === "tower_crash_active_rounds") active = false; return Promise.resolve(); } }; },
};
const actions = sourceLoader({
  "@/lib/db": { db: { transaction: callback => callback(tx) } },
  "@/lib/supabase/schema": schema,
  "drizzle-orm": { and: (...filters) => filters, desc() {}, eq: (column, value) => ({ column, value }), sql: Object.assign((strings, ...values) => ({ strings, values }), { join: items => ({ items }), raw: text => ({ text }) }) },
  "@/lib/supabase/server": { createClient: async () => ({ auth: { getClaims: async () => ({ data: { claims: { sub: owner } } }) } }) },
  "@/lib/games-registry": { assertGamePlayable: async () => {} },
  "@/lib/player-win-probability": {},
})("lib/actions/tower-crash.ts");
const command = state => ({ roundId, sessionId, expectedVersion: state.version, progressToken: state.progressToken, requestId: crypto.randomUUID() });
reset();
const first = command({ version: 1 });
let state = await actions.buildTowerCrash(first);
assert.equal(state.floorsCleared, 2);
assert.deepEqual(await actions.buildTowerCrash(first), state, "safe retry returns the same signed state");
state = await actions.buildTowerCrash(command(state));
assert.equal(state.floorsCleared, 3);
assert.equal(persisted.outcome.version, 1, "safe floors do not update history");
assert.equal(writes.length, 0, "safe floors do not write receipts, history or wallet");
await assert.rejects(() => actions.collectTowerCrash({ ...command(state), progressToken: "0".repeat(64) }), /STALE_VERSION/);
assert.equal(writes.length, 0, "forged progress cannot change the wallet");
const restored = await actions.getTowerCrashState({ roundId, progressVersion: state.version, progressToken: state.progressToken });
assert.equal(restored.state.floorsCleared, 3);
const collect = command(state);
const completed = await actions.collectTowerCrash(collect);
assert.equal(completed.event, "collected");
assert.equal(persisted.outcome.floorsCleared, 3);
assert.equal(writes.filter(name => name === "wallets").length, 1);
await actions.collectTowerCrash(collect);
assert.equal(writes.filter(name => name === "wallets").length, 1, "settlement retry pays once");
reset(); state = { version: 1 };
for (let floor = 2; floor <= 5; floor++) state = await actions.buildTowerCrash(command(state));
assert.equal(state.event, "crashed");
assert.equal(state.terminalPayout, "0.00");
assert.equal(writes.filter(name => name === "game_rounds").length, 1, "only the crash persists the round");
reset();
await assert.rejects(() => actions.startTowerCrash({ preparationId, requestId: crypto.randomUUID(), sessionId }), /ACTIVE_ROUND_EXISTS/, "the same round session cannot open a second tower");
assert.equal(writes.length, 0);
reset();
const abandoned = persisted;
const nextRound = crypto.randomUUID();
await actions.startTowerCrash({ preparationId, requestId: crypto.randomUUID(), sessionId: nextRound });
assert.equal(abandoned.outcome.result, "crashed", "an unsettled earlier tower is lost, never resumed");
assert.equal(abandoned.outcome.terminalPayoutMinor, "0");
assert.equal(persisted.outcome.sessionId, nextRound);
assert.equal(writes.filter(name => name === "game_rounds").length, 2, "next start loses the unsettled tower before registering a fresh round");
assert.equal(wallet.balance, "800.00", "leaving never refunds; the new round charges exactly one new stake");
console.log("Passed: no safe-step writes, signed progress, deterministic retry, payout once, crash settlement, one tower per round session, unsettled tower lost on next start.");

const { advanceTowerInBrowser } = sourceLoader()("lib/games/tower-crash-client.ts");
reset();
const browserSession = crypto.randomUUID();
let local = await actions.startTowerCrash({ preparationId, requestId: crypto.randomUUID(), sessionId: browserSession, browserPlay: true });
assert.equal(local.floorsCleared, 0, "registration has no played steps");
assert.equal(local.phase, "active");
const steps = local.localSteps;
const registrationWrites = writes.length;
const originalFetch = globalThis.fetch;
globalThis.fetch = () => { throw new Error("A build must never make a network request"); };
try { for (let i = 0; i < 3; i++) local = advanceTowerInBrowser(local, steps); }
finally { globalThis.fetch = originalFetch; }
assert.equal(local.floorsCleared, 3);
assert.equal(writes.length, registrationWrites, "all intermediate play stays in the browser");
assert.equal(persisted.outcome.floorsCleared, 0, "backend remains at registration until settlement");
const settlement = { roundId: local.roundId, sessionId: browserSession, floorsPlayed: 3, result: "collect", requestId: crypto.randomUUID() };
const paid = await actions.settleTowerCrash(settlement);
assert.equal(paid.terminalPayout, local.collectablePayout);
const afterSettlement = writes.length;
await actions.settleTowerCrash(settlement);
assert.equal(writes.length, afterSettlement, "terminal retry never credits twice");
reset();
local = await actions.startTowerCrash({ preparationId, requestId: crypto.randomUUID(), sessionId: browserSession, browserPlay: true });
const lossSteps = local.localSteps;
while (local.phase === "active") local = advanceTowerInBrowser(local, lossSteps);
assert.equal(local.event, "crashed");
const lost = await actions.settleTowerCrash({ roundId: local.roundId, sessionId: browserSession, floorsPlayed: local.floorsCleared + 1, result: "lose", requestId: crypto.randomUUID() });
assert.equal(lost.terminalPayout, "0.00");
reset();
local = await actions.startTowerCrash({ preparationId, requestId: crypto.randomUUID(), sessionId: browserSession, browserPlay: true });
const forged = await actions.settleTowerCrash({ roundId: local.roundId, sessionId: browserSession, floorsPlayed: 20, result: "collect", requestId: crypto.randomUUID() });
assert.equal(forged.event, "crashed", "server rejects a payout beyond a failed step");
assert.equal(forged.terminalPayout, "0.00");
console.log("Passed: browser builds with fetch blocked, registration-only backend state, cashout, automatic loss settlement, retry pays once, forged payout blocked.");
