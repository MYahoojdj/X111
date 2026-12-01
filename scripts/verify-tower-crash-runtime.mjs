import assert from "node:assert/strict";
import { sourceLoader } from "./tower-source-loader.mjs";
const load = sourceLoader();
const { towerCrashMultiplierScaled: scaled, towerCrashTerminal: terminal, towerCrashPayoutMinor: payout, parsePkrMinor, formatPkrMinor, isTowerCrashRisk } = load("lib/games/tower-crash.ts");
const { towerCrashDraw: draw, canonicalTowerCrashCommitment: commit } = load("lib/games/tower-crash-engine.server.ts");
const { practiceDrop } = load("lib/games/tower-crash-practice.ts");
const { DeterministicDropClock } = load("lib/games/tower-crash/tower-renderer.ts");
const { towerCrashPublicState, sanitizeTowerCrashOutcome } = load("lib/games/tower-crash-public.ts");
assert.equal(scaled("normal",1),12375n); assert.equal(scaled("normal",5),29021n); assert.equal(scaled("normal",10),84227n);
assert.deepEqual(["easy","normal","hard","extreme"].map((risk)=>Array.from({length:20},(_,i)=>i+1).find((floor)=>terminal(risk,floor))),[20,20,19,12]);
for(const risk of ["easy","normal","hard","extreme"])for(let floor=1;floor<=20;floor++){assert(scaled(risk,floor)>=scaled(risk,floor-1));assert(scaled(risk,floor)<=20000000n);}
assert.equal(payout(1001n,12375n),1238n); assert.equal(parsePkrMinor("9999999999999999.99"),999999999999999999n);assert.equal(formatPkrMinor(-1001n),"-10.01");
for(const invalid of ["1.001","01","1e3","-1","NaN",null])assert.throws(()=>parsePkrMinor(invalid));
assert.equal(isTowerCrashRisk("toString"),false);assert.equal(isTowerCrashRisk("__proto__"),false);
const seed="01".repeat(32),context={clientSeed:"test",nonce:0};
assert.deepEqual(draw(seed,"floor:1",context),draw(seed,"floor:1",context));assert.notEqual(draw(seed,"floor:1",context).proof,draw(seed,"gate",context).proof);assert.notEqual(draw(seed,"gate",context).proof,draw(seed,"gate",{...context,clientSeed:"other"}).proof);
for(let i=0;i<1000;i++){const value=draw(seed,`floor:${i}`,context).value;assert(value>=0&&value<1);}
const commitment={seedHash:"a",clientSeed:"b",nonce:0,risk:"easy",stakeMinor:"1000",winProbabilityBps:5000,drawScheme:"hmac-context-v2"};assert.notEqual(commit(commitment),commit({...commitment,stakeMinor:"1001"}));
let stack=[],combo=0,score=0;for(let i=0;i<14;i++){const result=practiceDrop(stack,0,combo);assert(result.safe);assert(result.perfect);combo=result.combo;score+=result.points;stack.push(result.placement);}assert.equal(combo,10);assert.equal(score,6150);assert.equal(practiceDrop(stack,1.1,combo).safe,false);assert.equal(practiceDrop([],0.3,9).combo,0);
const clock=new DeterministicDropClock();clock.start({startedAt:0,duration:700,fromY:3,toY:1,safe:true});clock.setHidden(true,200);assert.equal(clock.sample(800).progress,200/700);clock.setHidden(false,1000);assert.equal(clock.sample(1200).progress,400/700);assert(clock.sample(1500).complete);
const privateOutcome={version:1,ownerId:"owner",risk:"easy",stakeMinor:"1000",floorsCleared:1,result:"active",serverSeed:"SECRET",seedHash:"hash",commitment:"commit",clientSeed:"PRIVATE",winProbabilityBps:5000,isPromo:false,uncapped:false,gatePassed:true,drawAudit:[{proof:"PRIVATE"}],placements:[]};
for(const output of [towerCrashPublicState(privateOutcome,10000n,"id"),sanitizeTowerCrashOutcome(privateOutcome)]){const json=JSON.stringify(output);assert(!json.includes("SECRET"));assert(!json.includes("PRIVATE"));assert(!json.includes("gatePassed"));}
console.log(JSON.stringify({passed:true,sourceModules:true,checks:["integer schedule and caps","exact money and invalid inputs","HMAC client seed, nonce and purpose separation","53-bit sample range","commitment policy binding","practice scoring, combo cap and support","paused animation clock","public seed redaction"]},null,2));
