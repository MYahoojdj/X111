// Explicitly opt in only against a development database. Uses disposable QA identities.
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { writeFileSync } from "node:fs";
import env from "@next/env";
import postgres from "postgres";
import { sourceLoader } from "./tower-source-loader.mjs";
if (!process.argv.includes("--confirm-development-db")) throw new Error("Requires --confirm-development-db; never run against production");
env.loadEnvConfig(process.cwd());
const sql = postgres(process.env.DB_URL, { prepare:false, max:5, connect_timeout:10 });
const owners = [crypto.randomUUID(),crypto.randomUUID()]; let owner=owners[0],probability=100;
const load = sourceLoader({
  "@/lib/supabase/server":{createClient:async()=>({auth:{getClaims:async()=>({data:{claims:{sub:owner}}})}})},
  "@/lib/games-registry":{assertGamePlayable:async()=>{}},
  "@/lib/player-win-probability":{getPlayerWinProbability:async()=>({winProbability:probability,isPromo:false,uncapped:false})},
});
const actions=load("lib/actions/tower-crash.ts"),engine=load("lib/games/tower-crash-engine.server.ts");
const report={passed:false,fixtureOwners:owners,checks:[],cleanup:false};
const check=(name)=>report.checks.push(name),rid=()=>crypto.randomUUID();
async function prep({risk="easy",amount="10.01",safeFloors=2,failFloor=0}={}) {
  const input={risk,amount,clientSeed:rid(),requestId:rid()};
  const [a,b]=await Promise.all([actions.prepareTowerCrash(input),actions.prepareTowerCrash(input)]);assert.equal(a.preparationId,b.preparationId);
  let seed,seedHash; const percent={easy:.9,normal:.8,hard:.65,extreme:.5}[risk];
  for(let n=0;n<200000;n++) {
    seed=crypto.createHash("sha256").update(`tower-fixture-${n}`).digest("hex");
    const context={clientSeed:input.clientSeed,nonce:0};
    if(Array.from({length:safeFloors},(_,i)=>engine.towerCrashDraw(seed,`floor:${i+1}`,context).value).every(v=>v<percent)&&(!failFloor||engine.towerCrashDraw(seed,`floor:${failFloor}`,context).value>=percent))break;
  }
  seedHash=crypto.createHash("sha256").update(seed).digest("hex");
  const commitment=engine.canonicalTowerCrashCommitment({seedHash,clientSeed:input.clientSeed,nonce:0,risk,stakeMinor:amount.replace(".",""),winProbabilityBps:probability*100,drawScheme:"hmac-context-v2"});
  // Seed control is restricted to this script's private QA preparations.
  await sql`update tower_crash_preparations set server_seed=${seed}, seed_hash=${seedHash}, commitment=${commitment} where id=${a.preparationId} and user_id=${owner}`;
  return a;
}
try {
  for(const user of owners){await sql`insert into profiles(id,username,referral_code) values(${user},${`tower_qa_${user}`},${`qa_${user}`})`;await sql`insert into wallets(user_id,currency,balance) values(${user},'PKR','100000.00')`;}
  await assert.rejects(()=>actions.prepareTowerCrash(null),/INVALID_INPUT/);await assert.rejects(()=>actions.prepareTowerCrash({requestId:rid(),amount:"10.001",risk:"easy",clientSeed:"qa"}),/INVALID_AMOUNT/);check("runtime input validation");
  const p=await prep(),startInput={preparationId:p.preparationId,requestId:rid()};
  const starts=await Promise.all([actions.startTowerCrash(startInput),actions.startTowerCrash(startInput)]);assert.equal(starts[0].roundId,starts[1].roundId);let state=starts[0];assert.equal(state.phase,"active");check("parallel preparation/start retries create one round and debit");
  const startState=await actions.getTowerCrashState({requestId:startInput.requestId});assert.equal(startState.receiptFound,true);assert.equal((await actions.getTowerCrashState({requestId:rid()})).receiptFound,false);check("saved request receipt recovery");
  const buildInput={roundId:state.roundId,expectedVersion:state.version,requestId:rid()};
  const builds=await Promise.all([actions.buildTowerCrash(buildInput),actions.buildTowerCrash(buildInput)]);state=builds[0];assert.equal(state.version,2);assert.equal(state.floorsCleared,2);check("parallel build retries advance exactly once");
  assert.equal((await actions.buildTowerCrash({...buildInput,requestId:rid()})).version,2);await assert.rejects(()=>actions.collectTowerCrash({roundId:state.roundId,expectedVersion:state.version,progressToken:"0".repeat(64),requestId:rid()}),/STALE_VERSION/);const [unsaved]=await sql`select outcome from game_rounds where id=${state.roundId}`;assert.equal(unsaved.outcome.version,1);check("safe retries are deterministic, forged progress rejected, safe steps do not update history");
  const collectInput={roundId:state.roundId,expectedVersion:state.version,progressToken:state.progressToken,requestId:rid()};const collects=await Promise.all([actions.collectTowerCrash(collectInput),actions.collectTowerCrash(collectInput)]);state=collects[0];assert.equal(state.event,"collected");assert.equal(state.terminalPayout,"12.11");
  const [ledger]=await sql`select count(*)::int n,sum(amount)::text sum from transactions where reference_id=${state.roundId}`;assert.equal(ledger.n,2);assert.equal(ledger.sum,"2.10");const [wallet]=await sql`select balance,total_wagered,total_won from wallets where user_id=${owner}`;assert.equal(wallet.balance,"100002.10");assert.equal(wallet.total_wagered,"10.01");assert.equal(wallet.total_won,"12.11");check("single terminal payout, exact ledger and counters");
  assert.equal((await actions.startTowerCrash(startInput)).event,"collected");check("replayed older start returns latest round state");
  const proof=await actions.verifyTowerCrash(state.roundId);for(const draw of proof.drawAudit)assert.equal(engine.towerCrashDraw(proof.serverSeed,draw.purpose,{clientSeed:proof.clientSeed,nonce:0}).proof,draw.proof);check("completed-round proofs reproduce from revealed seed");
  owner=owners[1];await assert.rejects(()=>actions.getTowerCrashState({roundId:state.roundId}),/ROUND_NOT_FOUND/);await assert.rejects(()=>actions.collectTowerCrash({...collectInput,requestId:rid()}),/ROUND_NOT_FOUND/);await assert.rejects(()=>actions.verifyTowerCrash(state.roundId),/ROUND_NOT_FOUND/);owner=owners[0];check("cross-owner state, action and proof isolation");
  const p2=await prep({safeFloors:1,failFloor:2});const s2=await actions.startTowerCrash({preparationId:p2.preparationId,requestId:rid()});const collision=await Promise.allSettled([actions.buildTowerCrash({roundId:s2.roundId,expectedVersion:1,requestId:rid()}),actions.collectTowerCrash({roundId:s2.roundId,expectedVersion:1,requestId:rid()})]);assert.equal(collision.filter(r=>r.status==="fulfilled").length,1);check("concurrent build/collect has one winner");
  const capped=await prep({safeFloors:20});let top=await actions.startTowerCrash({preparationId:capped.preparationId,requestId:rid()});
  assert.equal((await actions.getTowerCrashState({roundId:state.roundId})).state.roundId,top.roundId);await assert.rejects(()=>actions.verifyTowerCrash(top.roundId),/ROUND_NOT_FOUND/);check("active tower takes precedence over an old saved result; active proof stays private");
  while(top.phase==="active")top=await actions.buildTowerCrash({roundId:top.roundId,expectedVersion:top.version,progressToken:top.progressToken,requestId:rid()});assert.equal(top.event,"auto-collected");assert.equal(top.floorsCleared,20);const [capLedger]=await sql`select count(*)::int n from transactions where reference_id=${top.roundId}`;assert.equal(capLedger.n,2);check("maximum-floor auto-collect settles once");
  const [one,two]=await Promise.all([prep(),prep()]);const parallelStarts=await Promise.allSettled([actions.startTowerCrash({preparationId:one.preparationId,requestId:rid()}),actions.startTowerCrash({preparationId:two.preparationId,requestId:rid()})]);assert.equal(parallelStarts.filter(r=>r.status==="fulfilled").length,1);const only=parallelStarts.find(r=>r.status==="fulfilled").value;assert.match(parallelStarts.find(r=>r.status==="rejected").reason.message,/ACTIVE_ROUND_EXISTS/);await actions.collectTowerCrash({roundId:only.roundId,expectedVersion:only.version,requestId:rid()});check("different concurrent starts cannot open two active towers");
  probability=0;const p3=await prep({safeFloors:1});const s3=await actions.startTowerCrash({preparationId:p3.preparationId,requestId:rid()});assert.equal(s3.event,"crashed");assert.equal(s3.floorsCleared,0);assert.equal(s3.terminalPayout,"0.00");check("first-build probability gate and immediate loss settlement");
  await sql`update wallets set balance='90071992547409.93' where user_id=${owner}`;const precise=await prep();const preciseLoss=await actions.startTowerCrash({preparationId:precise.preparationId,requestId:rid()});assert.equal(preciseLoss.latestBalance,"90071992547399.92");check("database decimal balances survive beyond floating-point cent precision");
  const blocked=await prep();await sql`update wallets set is_locked=true where user_id=${owner}`;await assert.rejects(()=>actions.startTowerCrash({preparationId:blocked.preparationId,requestId:rid()}),/WALLET_LOCKED/);await sql`update wallets set is_locked=false,balance='0.00' where user_id=${owner}`;await assert.rejects(()=>actions.startTowerCrash({preparationId:blocked.preparationId,requestId:rid()}),/INSUFFICIENT_BALANCE/);await sql`update wallets set balance='100000.00' where user_id=${owner}`;check("locked and insufficient wallets reject before debit");
  probability=100;const expired=await prep();await sql`update tower_crash_preparations set expires_at=now()-interval '1 minute' where id=${expired.preparationId} and user_id=${owner}`;await assert.rejects(()=>actions.startTowerCrash({preparationId:expired.preparationId,requestId:rid()}),/PREPARATION_EXPIRED/);check("expired preparation cannot debit");
  report.passed=true;
} finally {
  try {await sql.begin(async tx=>{
    const rounds=await tx`select id from game_rounds where game_type='tower-crash' and outcome->>'ownerId' in ${tx(owners)}`;const ids=rounds.map(r=>r.id);
    await tx`delete from tower_crash_requests where user_id in ${tx(owners)}`;await tx`delete from tower_crash_active_rounds where user_id in ${tx(owners)}`;await tx`delete from tower_crash_preparations where user_id in ${tx(owners)}`;
    if(ids.length){await tx`delete from bets where round_id in ${tx(ids)}`;await tx`delete from transactions where reference_id in ${tx(ids)}`;await tx`delete from game_rounds where id in ${tx(ids)}`;}
    await tx`delete from wallets where user_id in ${tx(owners)}`;await tx`delete from profiles where id in ${tx(owners)}`;
  });report.cleanup=true;} finally {await sql.end({timeout:3});await globalThis._pgClient?.end({timeout:3});writeFileSync("artifacts/tower-crash-audit/database.json",JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));}
}
