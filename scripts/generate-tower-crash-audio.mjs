import fs from "node:fs/promises";
import path from "node:path";
import { workspaceRoot } from "./tower-crash-pack-utils.mjs";

const SR = 44_100;
const root = workspaceRoot();
const OUT = path.join(root, "public/sounds/tower-crash");
const MANIFEST = path.join(root, "lib/games/tower-crash-audio.json");
const TAU = Math.PI * 2;

function rng(seed) { let state = seed >>> 0; return () => ((state = Math.imul(1664525, state) + 1013904223 >>> 0) / 4294967296) * 2 - 1; }
function buffer(seconds) { return new Float64Array(Math.round(seconds * SR)); }
function addTone(out, { start = 0, duration, from, to = from, gain = 1, type = "sine", attack = .003, decay = duration, phase = 0 }) {
  const a = Math.max(0, Math.round(start * SR)), count = Math.min(out.length - a, Math.round(duration * SR));
  let p = phase;
  for (let i = 0; i < count; i++) {
    const t = i / SR, progress = i / Math.max(1, count - 1), f = from * Math.pow(to / from, progress);
    p += TAU * f / SR;
    const wave = type === "triangle" ? 2 / Math.PI * Math.asin(Math.sin(p)) : Math.sin(p);
    const env = Math.min(1, t / attack) * Math.pow(Math.max(0, 1 - progress), Math.max(.25, duration / Math.max(.001, decay)));
    out[a + i] += wave * gain * env;
  }
}
function addNoise(out, { seed, start = 0, duration, gain = 1, attack = .001, lowpass = 8000, highpass = 0, decay = duration }) {
  const random = rng(seed), a = Math.max(0, Math.round(start * SR)), count = Math.min(out.length - a, Math.round(duration * SR));
  const lpCoef = Math.exp(-TAU * lowpass / SR), hpCoef = highpass ? Math.exp(-TAU * highpass / SR) : 0;
  let low = 0, hpLow = 0;
  for (let i = 0; i < count; i++) {
    const raw = random(); low = (1 - lpCoef) * raw + lpCoef * low; hpLow = (1 - hpCoef) * low + hpCoef * hpLow;
    const filtered = highpass ? low - hpLow : low;
    const t = i / SR, progress = i / Math.max(1, count - 1), env = Math.min(1, t / attack) * Math.pow(1 - progress, duration / Math.max(.001, decay));
    out[a + i] += filtered * gain * env;
  }
}
function addWhoosh(out, seed) {
  const random = rng(seed); let low = 0, band = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / out.length, centre = 1800 * Math.pow(350 / 1800, t), c = Math.exp(-TAU * centre / SR);
    low = (1 - c) * random() + c * low; band = .88 * band + .12 * (random() - low);
    const env = Math.sin(Math.PI * t) ** 1.3; out[i] += band * env * .58;
  }
}
function addBell(out, start, frequency, gain, duration = .3) {
  addTone(out, { start, duration, from: frequency, gain, decay: duration * .5 });
  addTone(out, { start, duration: duration * .8, from: frequency * 2.01, gain: gain * .23, decay: duration * .32 });
  addTone(out, { start, duration: duration * .6, from: frequency * 3.97, gain: gain * .08, decay: duration * .24 });
}
function crossfadeLoop(out, seconds = .12) {
  const n = Math.min(Math.floor(seconds * SR), Math.floor(out.length / 4));
  const from = out[out.length - n - 1], to = out[n];
  for (let i = 0; i < n * 2; i++) {
    const t = i / (n * 2 - 1), smooth = t * t * (3 - 2 * t);
    const value = from + (to - from) * smooth;
    if (i < n) out[out.length - n + i] = value;
    else out[i - n] = value;
  }
}
function finish(out, { loop = false, peak = .78 } = {}) {
  let mean = 0; for (const v of out) mean += v; mean /= out.length;
  let max = 1e-9; for (let i = 0; i < out.length; i++) { out[i] -= mean; max = Math.max(max, Math.abs(out[i])); }
  const scale = Math.min(1, peak / max); for (let i = 0; i < out.length; i++) out[i] = Math.tanh(out[i] * scale * 1.08) / Math.tanh(1.08);
  let saturatedPeak = 1e-9; for (const value of out) saturatedPeak = Math.max(saturatedPeak, Math.abs(value));
  if (saturatedPeak > peak) { const trim = peak / saturatedPeak; for (let i = 0; i < out.length; i++) out[i] *= trim; }
  if (!loop) { const fade = Math.min(128, Math.floor(out.length / 8)); for (let i = 0; i < fade; i++) { const g = i / fade; out[i] *= g; out[out.length - 1 - i] *= g; } }
  else crossfadeLoop(out);
  let measured = 0, dc = 0; for (const v of out) { measured = Math.max(measured, Math.abs(v)); dc += v; }
  return { peak: measured, dc: dc / out.length };
}
function wavBytes(samples) {
  const bytes = Buffer.alloc(44 + samples.length * 2); bytes.write("RIFF", 0); bytes.writeUInt32LE(36 + samples.length * 2, 4); bytes.write("WAVEfmt ", 8); bytes.writeUInt32LE(16, 16); bytes.writeUInt16LE(1, 20); bytes.writeUInt16LE(1, 22); bytes.writeUInt32LE(SR, 24); bytes.writeUInt32LE(SR * 2, 28); bytes.writeUInt16LE(2, 32); bytes.writeUInt16LE(16, 34); bytes.write("data", 36); bytes.writeUInt32LE(samples.length * 2, 40);
  for (let i = 0; i < samples.length; i++) bytes.writeInt16LE(Math.round(Math.max(-1, Math.min(1, samples[i])) * 32767), 44 + i * 2);
  return bytes;
}

const recipes = [
  { id: "S01", file: "button.wav", duration: .07, gain: .25, seed: 1101, make: o => { addTone(o,{duration:.065,from:600,to:300,gain:.7,type:"triangle",attack:.004,decay:.045}); addNoise(o,{seed:1101,duration:.025,gain:.25,highpass:2500,decay:.012}); } },
  { id: "S02", file: "crane-loop.wav", duration: 1.6, gain: .10, seed: 1102, loop: true, make: o => { addTone(o,{duration:1.6,from:120,gain:.08,attack:.05,decay:8}); addNoise(o,{seed:1102,duration:1.6,gain:.12,lowpass:1700,highpass:180,decay:8}); for(const t of [.18,.91]) { addTone(o,{start:t,duration:.22,from:750,gain:.06,decay:.07}); addTone(o,{start:t+.02,duration:.18,from:1190,gain:.04,decay:.05}); } } },
  { id: "S03", file: "release.wav", duration: .14, gain: .30, seed: 1103, make: o => { [1300,2100,3400].forEach((f,i)=>addTone(o,{duration:.13-i*.02,from:f,gain:.42/(i+1),attack:.002,decay:.035})); addNoise(o,{seed:1103,duration:.035,gain:.35,highpass:1700,decay:.012}); } },
  { id: "S04", file: "fall.wav", duration: .45, gain: .20, seed: 1104, make: o => addWhoosh(o,1104) },
];
for (let variant = 0; variant < 3; variant++) recipes.push({ id: "S05", file: `land-${variant+1}.wav`, duration: .32, gain: .65, seed: 1200+variant, make: o => { const p=[.96,1,1.05][variant]; addTone(o,{duration:.3,from:95*p,to:48*p,gain:.85,attack:.003,decay:.16}); addNoise(o,{seed:1200+variant,duration:.15,gain:.46,lowpass:800,highpass:180,decay:.055}); addTone(o,{start:.008,duration:.17,from:1000*p,gain:.16,decay:.055}); addTone(o,{start:.015,duration:.14,from:1700*p,gain:.1,decay:.04}); } });
recipes.push(
  { id:"S06",file:"perfect.wav",duration:.36,gain:.40,seed:1106,make:o=>[[0,587.33],[.045,739.99],[.09,880]].forEach(([t,f])=>addBell(o,t,f,.42,.27)) },
  { id:"S07",file:"combo.wav",duration:.18,gain:.25,seed:1107,make:o=>addBell(o,0,587.33,.56,.18), pitchMap:[1,1.122,1.26,1.335,1.498,1.682,1.888,2,2.245,2.52] },
  { id:"S08",file:"collect.wav",duration:1.2,gain:.65,seed:1108,make:o=>{ [293.66,369.99,440,587.33].forEach((f,i)=>addBell(o,i*.13,f,.38, .55)); [146.83,220,293.66].forEach(f=>addTone(o,{duration:1.05,from:f,gain:.07,attack:.04,decay:.8})); for(const t of [.09,.26,.44,.63]) addNoise(o,{seed:1108+Math.round(t*100),start:t,duration:.035,gain:.18,highpass:3000,decay:.012}); } },
  { id:"S09",file:"crash.wav",duration:.95,gain:.55,seed:1109,make:o=>{ addTone(o,{duration:.5,from:90,to:43,gain:.65,attack:.003,decay:.2}); addNoise(o,{seed:1109,duration:.85,gain:.38,lowpass:1800,highpass:100,decay:.36}); for(const [i,t] of [.08,.2,.35,.52].entries()){addTone(o,{start:t,duration:.23,from:700-i*80,to:350-i*45,gain:.18,decay:.07}); addNoise(o,{seed:1130+i,start:t,duration:.09,gain:.15,lowpass:1200,decay:.03});} } },
);
for(let v=0;v<2;v++) recipes.push({id:"S10",file:`debris-${v+1}.wav`,duration:.28,gain:.18,seed:1210+v,make:o=>{for(const [i,t] of [(.035+v*.018),(.145-v*.014)].entries()){addTone(o,{start:t,duration:.1,from:(v?820:680)+i*310,gain:.24,decay:.025});addNoise(o,{seed:1210+v*3+i,start:t,duration:.05,gain:.13,lowpass:1600,decay:.018});} addNoise(o,{seed:1250+v,duration:.25,gain:.05,lowpass:700,decay:.13});}});
recipes.push(
  { id:"S11",file:"top-reached.wav",duration:1.6,gain:.65,seed:1111,make:o=>{[146.83,220].forEach(f=>addTone(o,{duration:1.55,from:f,gain:.07,attack:.08,decay:1.3}));[293.66,369.99,440,659.25,587.33].forEach((f,i)=>addBell(o,.08+i*.16,f,.34,.55));[146.83,184.99,220].forEach(f=>addTone(o,{start:.88,duration:.7,from:f,gain:.09,attack:.03,decay:.55}));} },
  { id:"S12",file:"error.wav",duration:.18,gain:.20,seed:1112,make:o=>{addTone(o,{duration:.09,from:330,gain:.4,type:"triangle",attack:.003,decay:.05});addTone(o,{start:.075,duration:.105,from:294,gain:.34,type:"triangle",attack:.003,decay:.055});} },
  { id:"S13",file:"ambience.wav",duration:8,gain:.07,seed:1113,loop:true,make:o=>{addNoise(o,{seed:1113,duration:8,gain:.13,lowpass:2600,highpass:90,decay:20});addTone(o,{duration:8,from:72,gain:.025,attack:.1,decay:20});for(const [i,t] of [1.3,3.7,6.15].entries())addTone(o,{start:t,duration:.18,from:680+i*120,gain:.025,decay:.045});} },
  { id:"S14",file:"music.wav",duration:20,gain:.12,seed:1114,loop:true,make:o=>{const beat=.625,bass=[146.83,146.83,196,220,146.83,220,196,164.81];const chords=[[293.66,369.99,440],[293.66,392,440],[246.94,293.66,369.99],[220,293.66,369.99]];for(let bar=0;bar<8;bar++){const base=bar*4*beat;for(let b=0;b<4;b++){addTone(o,{start:base+b*beat,duration:.38,from:bass[bar],gain:.13,type:"triangle",attack:.008,decay:.2});addNoise(o,{seed:1400+bar*4+b,start:base+b*beat,duration:.06,gain:.04,highpass:4000,decay:.018});}const chord=chords[bar%4];chord.forEach((f)=>addTone(o,{start:base,duration:2.35,from:f,gain:.035,attack:.025,decay:1.4}));const motif=[0,2,1,2];motif.forEach((degree,i)=>{if(i===2&&bar%2) return;addBell(o,base+.22+i*beat,chord[degree],.11,.3);});}} },
);

await fs.mkdir(OUT, { recursive: true });
const manifest = { version: 1, sampleRate: SR, bitDepth: 16, channels: 1, generatedAt: new Date().toISOString(), files: [] };
for (const recipe of recipes) {
  const samples = buffer(recipe.duration); recipe.make(samples);
  const metrics = finish(samples, { loop: recipe.loop, peak: recipe.id === "S05" ? .82 : .74 });
  const target = path.join(OUT, recipe.file); await fs.writeFile(target, wavBytes(samples));
  const stat = await fs.stat(target);
  manifest.files.push({ id: recipe.id, file: `/sounds/tower-crash/${recipe.file}`, duration: samples.length / SR, gain: recipe.gain, loop: Boolean(recipe.loop), loopStart: recipe.loop ? 0 : null, loopEnd: recipe.loop ? samples.length / SR : null, seed: recipe.seed, peak: Number(metrics.peak.toFixed(6)), peakDbfs: Number((20*Math.log10(metrics.peak)).toFixed(2)), dcOffset: Number(metrics.dc.toExponential(3)), bytes: stat.size, pitchMap: recipe.pitchMap });
}
await fs.writeFile(MANIFEST, JSON.stringify(manifest, null, 2) + "\n");
console.log(`Rendered ${manifest.files.length} deterministic WAV files to ${OUT}`);
