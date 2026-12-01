import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import env from "@next/env";
import postgres from "postgres";
import { sourceLoader } from "./tower-source-loader.mjs";
if(!process.argv.includes("--confirm-development-db"))throw Error("Requires --confirm-development-db; never use production");
env.loadEnvConfig(process.cwd());
const sql=postgres(process.env.DB_URL,{prepare:false,max:1,connect_timeout:10}),owner=crypto.randomUUID(),load=sourceLoader(),real=load("lib/db.ts").db,engine=load("lib/games/tower-crash-engine.server.ts");
let inject=false,available=true;
const actions=sourceLoader({
  "@/lib/db":{db:{select:real.select.bind(real),transaction:(callback,config)=>real.transaction(async tx=>{const result=await callback(tx);if(inject)throw Error("QA_INJECTED_ROLLBACK");return result;},config)}},
  "@/lib/supabase/server":{createClient:async()=>({auth:{getClaims:async()=>({data:{claims:{sub:owner}}})}})},
  "@/lib/games-registry":{assertGamePlayable:async()=>{if(!available)throw Error("This game is currently unavailable");}},
  "@/lib/player-win-probability":{getPlayerWinProbability:async()=>({winProbability:100,isPromo:false,uncapped:false})},
})("lib/actions/tower-crash.ts");
const report={passed:false,fixtureOwner:owner,checks:[],cleanup:false},rid=()=>crypto.randomUUID();
try{
  await sql`insert into profiles(id,username,referral_code)values(${owner},${`tower_fault_${owner}`},${`qa_${owner}`})`;await sql`insert into wallets(user_id,balance)values(${owner},'100.00')`;
  const clientSeed=rid(),prep=await actions.prepareTowerCrash({amount:"10.01",risk:"easy",clientSeed,requestId:rid()});
  let seed;for(let n=0;n<10000;n++){seed=crypto.createHash('sha256').update(`fault-fixture-${n}`).digest('hex');if([1,2].every(f=>engine.towerCrashDraw(seed,`floor:${f}`,{clientSeed,nonce:0}).value<.9))break;}
  const seedHash=crypto.createHash('sha256').update(seed).digest('hex'),commitment=engine.canonicalTowerCrashCommitment({seedHash,clientSeed,nonce:0,risk:"easy",stakeMinor:"1001",winProbabilityBps:10000,drawScheme:"hmac-context-v2"});
  await sql`update tower_crash_preparations set server_seed=${seed},seed_hash=${seedHash},commitment=${commitment} where id=${prep.preparationId} and user_id=${owner}`;
  const start={preparationId:prep.preparationId,requestId:rid()};inject=true;await assert.rejects(()=>actions.startTowerCrash(start),/QA_INJECTED_ROLLBACK/);inject=false;
  let [wallet]=await sql`select balance,total_wagered from wallets where user_id=${owner}`;assert.equal(wallet.balance,"100.00");assert.equal(wallet.total_wagered,"0.00");const [empty]=await sql`select count(*)::int n from game_rounds where outcome->>'ownerId'=${owner}`;assert.equal(empty.n,0);const [unconsumed]=await sql`select consumed_round_id from tower_crash_preparations where id=${prep.preparationId}`;assert.equal(unconsumed.consumed_round_id,null);
  let state=await actions.startTowerCrash(start);assert.equal(state.latestBalance,"89.99");assert.equal(state.phase,"active");report.checks.push("injected failure after all start writes rolls back debit, counters, round, bet, preparation consumption and receipt; same-key retry succeeds");
  available=false;await assert.rejects(()=>actions.prepareTowerCrash({amount:"10.01",risk:"easy",clientSeed,requestId:rid()}),/currently unavailable/);await assert.rejects(()=>actions.startTowerCrash({preparationId:prep.preparationId,requestId:rid()}),/currently unavailable/);
  state=await actions.buildTowerCrash({roundId:state.roundId,expectedVersion:state.version,requestId:rid()});assert.equal(state.floorsCleared,2);
  const collect={roundId:state.roundId,expectedVersion:state.version,progressToken:state.progressToken,requestId:rid()};inject=true;await assert.rejects(()=>actions.collectTowerCrash(collect),/QA_INJECTED_ROLLBACK/);inject=false;
  [wallet]=await sql`select balance,total_won from wallets where user_id=${owner}`;assert.equal(wallet.balance,"89.99");assert.equal(wallet.total_won,"0.00");const [stillActive]=await sql`select outcome,status from game_rounds where id=${state.roundId}`;assert.equal(stillActive.status,"pending");assert.equal(stillActive.outcome.version,1);assert.equal(stillActive.outcome.result,"active");const [pointer]=await sql`select count(*)::int n from tower_crash_active_rounds where user_id=${owner}`;assert.equal(pointer.n,1);const [noReceipt]=await sql`select count(*)::int n from tower_crash_requests where user_id=${owner} and request_id=${collect.requestId}`;assert.equal(noReceipt.n,0);
  state=await actions.collectTowerCrash(collect);assert.equal(state.latestBalance,"102.10");assert.equal(state.event,"collected");const [ledger]=await sql`select count(*)::int n from transactions where reference_id=${state.roundId}`;assert.equal(ledger.n,2);report.checks.push("injected failure after all collect writes rolls back payout, counters, settlement, pointer deletion and receipt; retry pays once");
  assert.equal((await actions.getTowerCrashState({roundId:state.roundId})).state.event,"collected");assert.equal((await actions.verifyTowerCrash(state.roundId)).roundId,state.roundId);assert.equal((await actions.startTowerCrash(start)).event,"collected");report.checks.push("maintenance rejects new preparations/starts while existing build, collect, state, completed proof and accepted start replay remain available");report.passed=true;
}finally{
  try{await sql.begin(async tx=>{const rows=await tx`select id from game_rounds where game_type='tower-crash' and outcome->>'ownerId'=${owner}`,ids=rows.map(r=>r.id);await tx`delete from tower_crash_requests where user_id=${owner}`;await tx`delete from tower_crash_active_rounds where user_id=${owner}`;await tx`delete from tower_crash_preparations where user_id=${owner}`;if(ids.length){await tx`delete from bets where round_id in ${tx(ids)}`;await tx`delete from transactions where reference_id in ${tx(ids)}`;await tx`delete from game_rounds where id in ${tx(ids)}`;}await tx`delete from wallets where user_id=${owner}`;await tx`delete from profiles where id=${owner}`;});report.cleanup=true;}finally{await sql.end({timeout:2});await globalThis._pgClient?.end({timeout:2});fs.writeFileSync('artifacts/tower-crash-audit/faults.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));}
}
