import { playRound } from "../lib/games/nex-slots.ts";

const requestedRounds = Number.parseInt(process.argv[2] ?? "5000000", 10);
const rounds = Number.isFinite(requestedRounds) && requestedRounds > 0 ? requestedRounds : 5_000_000;

function createRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4_294_967_296;
  };
}

const rng = createRng(0x4e455831);
let totalPayout = 0;
let paidRounds = 0;
let winningRounds = 0;
let winningPayout = 0;
let losingPayout = 0;
let freeSpinTriggers = 0;
let maxWinSeen = 0;

for (let index = 0; index < rounds; index += 1) {
  const round = playRound(rng);
  totalPayout += round.totalPayout;
  if (round.totalPayout > 0) paidRounds += 1;
  maxWinSeen = Math.max(maxWinSeen, round.totalPayout);
  if (round.scatters >= 3) freeSpinTriggers += 1;

  if (round.totalPayout > 1) {
    winningRounds += 1;
    winningPayout += round.totalPayout;
  } else {
    losingPayout += round.totalPayout;
  }
}

const losingRounds = rounds - winningRounds;
const rtp = totalPayout / rounds;
const naturalWinProbability = (winningRounds / rounds) * 100;
const winMean = winningRounds > 0 ? winningPayout / winningRounds : 0;
const lossMean = losingRounds > 0 ? losingPayout / losingRounds : 0;

console.log(`Nex Slots natural-odds simulation (${rounds.toLocaleString("en-US")} rounds)`);
console.log(`RTP: ${(rtp * 100).toFixed(6)}%`);
console.log(`Hit rate (payout > 0): ${((paidRounds / rounds) * 100).toFixed(6)}%`);
console.log(`Win rate (payout > stake): ${naturalWinProbability.toFixed(6)}%`);
console.log(`WIN_MEAN: ${winMean.toFixed(9)}`);
console.log(`LOSS_MEAN: ${lossMean.toFixed(9)}`);
console.log(`Free-spin trigger rate: ${((freeSpinTriggers / rounds) * 100).toFixed(6)}%`);
console.log(`Max win seen: ${maxWinSeen.toFixed(4)}x`);
console.log("");
console.log("Constants:");
console.log(`NATURAL_WIN_PROBABILITY = ${naturalWinProbability.toFixed(9)};`);
console.log(`WIN_MEAN = ${winMean.toFixed(9)};`);
console.log(`LOSS_MEAN = ${lossMean.toFixed(9)};`);
