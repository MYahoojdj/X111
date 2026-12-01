export type SlotsWinTier = "small" | "big" | "mega" | "epic";
export type ReelIndex = 0 | 1 | 2 | 3 | 4;

export const SPIN_GAIN = 0.35;
export const STOP_GAIN = 0.8;
export const WIN_SMALL_GAIN = 0.7;
export const WIN_BIG_GAIN = 0.85;
export const WIN_MEGA_GAIN = 0.9;
export const SCATTER_GAIN = 0.7;

type SoundKey = "spin" | "stop" | "winSmall" | "winBig" | "winMega" | "scatter";

const AUDIO_URLS: Record<SoundKey, string> = {
  spin: "/sounds/nex-slots/spin-loop.mp3",
  stop: "/sounds/nex-slots/reel-stop.mp3",
  winSmall: "/sounds/nex-slots/win-small.mp3",
  winBig: "/sounds/nex-slots/win-big.mp3",
  winMega: "/sounds/nex-slots/win-mega.mp3",
  scatter: "/sounds/nex-slots/scatter.mp3",
};

const REEL_STOP_RATES = [1, 1.06, 1.12, 1.19, 1.26] as const;
const REEL_STOP_LEVELS = [0.94, 1.05, 0.98, 1.08, 0.96] as const;

type AudioContextWindow = Window & typeof globalThis & {
  webkitAudioContext?: typeof AudioContext;
};

type Voice = {
  sources: AudioScheduledSourceNode[];
  nodes: AudioNode[];
  cleanup: () => void;
};

type FadingVoice = Voice & { gain: GainNode };

let context: AudioContext | null = null;
let compressor: DynamicsCompressorNode | null = null;
let masterGain: GainNode | null = null;
let volume = 0;
let spinVoice: FadingVoice | null = null;
let countVoice: FadingVoice | null = null;
let winVoices: Voice[] = [];
let collectingWinVoices: Voice[] | null = null;
let preloadPromise: Promise<void> | null = null;
let decodePromise: Promise<void> | null = null;
let warnedAboutAssets = false;
const activeVoices = new Set<Voice>();
const encodedAudio = new Map<SoundKey, ArrayBuffer>();
const decodedAudio = new Map<SoundKey, AudioBuffer>();

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.max(minimum, Math.min(maximum, value));
}

function warnAssetFailure(reason: unknown): void {
  if (warnedAboutAssets) return;
  warnedAboutAssets = true;
  const detail = reason instanceof Error ? reason.message : String(reason);
  console.warn(`[Nex Slots audio] Some audio assets could not be loaded; using synthesized fallbacks. ${detail}`);
}

function preloadAudioFiles(): Promise<void> {
  if (preloadPromise) return preloadPromise;
  if (typeof window === "undefined") return Promise.resolve();
  preloadPromise = Promise.all((Object.entries(AUDIO_URLS) as [SoundKey, string][]).map(async ([key, url]) => {
    try {
      const response = await fetch(url, { cache: "force-cache" });
      if (!response.ok) throw new Error(`${response.status} ${url}`);
      encodedAudio.set(key, await response.arrayBuffer());
    } catch (reason) {
      warnAssetFailure(reason);
    }
  })).then(() => undefined);
  return preloadPromise;
}

function decodeAudioFiles(audioContext: AudioContext): Promise<void> {
  if (decodePromise) return decodePromise;
  decodePromise = preloadAudioFiles().then(async () => {
    await Promise.all((Array.from(encodedAudio.entries())).map(async ([key, data]) => {
      if (decodedAudio.has(key)) return;
      try {
        decodedAudio.set(key, await audioContext.decodeAudioData(data.slice(0)));
      } catch (reason) {
        warnAssetFailure(reason);
      }
    }));
  });
  return decodePromise;
}

function ensureContext(): AudioContext | null {
  if (context && context.state !== "closed") return context;
  if (typeof window === "undefined") return null;
  const audioWindow = window as AudioContextWindow;
  const AudioContextClass = audioWindow.AudioContext ?? audioWindow.webkitAudioContext;
  if (!AudioContextClass) return null;
  try {
    context = new AudioContextClass();
    compressor = context.createDynamicsCompressor();
    compressor.threshold.value = -12;
    compressor.knee.value = 10;
    compressor.ratio.value = 6;
    compressor.attack.value = 0.003;
    compressor.release.value = 0.18;
    masterGain = context.createGain();
    masterGain.gain.value = volume * 0.48;
    compressor.connect(masterGain);
    masterGain.connect(context.destination);
    return context;
  } catch {
    context = null;
    compressor = null;
    masterGain = null;
    return null;
  }
}

function output(): AudioNode | null {
  return compressor;
}

function createVoice(sources: AudioScheduledSourceNode[], nodes: AudioNode[]): Voice {
  let remaining = sources.length;
  let cleaned = false;
  const voice: Voice = {
    sources,
    nodes,
    cleanup: () => {
      if (cleaned) return;
      cleaned = true;
      activeVoices.delete(voice);
      new Set([...sources, ...nodes]).forEach((node) => {
        try { node.disconnect(); } catch { /* The node may already be disconnected. */ }
      });
    },
  };
  activeVoices.add(voice);
  collectingWinVoices?.push(voice);
  sources.forEach((source) => source.addEventListener("ended", () => {
    remaining -= 1;
    if (remaining <= 0) voice.cleanup();
  }, { once: true }));
  return voice;
}

function playBuffer(
  key: SoundKey,
  level: number,
  options: { delay?: number; fadeIn?: number; loop?: boolean; playbackRate?: number; winVoice?: boolean } = {},
): FadingVoice | null {
  const audioContext = ensureContext();
  const destination = output();
  const buffer = decodedAudio.get(key);
  if (!audioContext || !destination || !buffer || volume <= 0) return null;
  const source = audioContext.createBufferSource();
  const gain = audioContext.createGain();
  const start = audioContext.currentTime + (options.delay ?? 0);
  source.buffer = buffer;
  source.loop = options.loop ?? false;
  source.playbackRate.value = options.playbackRate ?? 1;
  if ((options.fadeIn ?? 0) > 0) {
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0001, level), start + (options.fadeIn ?? 0));
  } else {
    gain.gain.setValueAtTime(level, start);
  }
  source.connect(gain).connect(destination);
  source.start(start);
  const voice = createVoice([source], [gain]) as FadingVoice;
  voice.gain = gain;
  if (options.winVoice) {
    winVoices.push(voice);
    source.addEventListener("ended", () => { winVoices = winVoices.filter((item) => item !== voice); }, { once: true });
  }
  return voice;
}

function stopWinSounds(): void {
  const now = context?.currentTime ?? 0;
  winVoices.forEach((voice) => stopSources(voice, now));
  winVoices = [];
}

function stopSources(voice: Voice, when: number): void {
  voice.sources.forEach((source) => {
    try { source.stop(when); } catch { /* A naturally ended source needs no further work. */ }
  });
}

function makeNoiseBuffer(audioContext: AudioContext, duration: number): AudioBuffer {
  const length = Math.max(1, Math.ceil(audioContext.sampleRate * duration));
  const buffer = audioContext.createBuffer(1, length, audioContext.sampleRate);
  const data = buffer.getChannelData(0);
  for (let index = 0; index < length; index += 1) data[index] = Math.random() * 2 - 1;
  return buffer;
}

function makeRatchetBuffer(audioContext: AudioContext, rate: number, duration = 1): AudioBuffer {
  const length = Math.ceil(audioContext.sampleRate * duration);
  const buffer = audioContext.createBuffer(1, length, audioContext.sampleRate);
  const data = buffer.getChannelData(0);
  const interval = audioContext.sampleRate / rate;
  const clickLength = Math.floor(audioContext.sampleRate * 0.025);
  const squarePeriod = Math.max(2, Math.floor(audioContext.sampleRate / 1150));
  for (let start = 0; start < length; start += interval) {
    for (let offset = 0; offset < clickLength && start + offset < length; offset += 1) {
      const decay = Math.exp(-offset / (audioContext.sampleRate * 0.006));
      data[Math.floor(start + offset)] += (offset % squarePeriod < squarePeriod / 2 ? 1 : -1) * decay * 0.32;
    }
  }
  return buffer;
}

function envelope(gain: AudioParam, start: number, peak: number, end: number, attack = 0.006): void {
  gain.setValueAtTime(0.0001, start);
  gain.exponentialRampToValueAtTime(Math.max(0.0001, peak), start + attack);
  gain.exponentialRampToValueAtTime(0.0001, end);
}

function bellNote(frequency: number, start: number, duration: number, level = 0.08): void {
  const audioContext = ensureContext();
  const destination = output();
  if (!audioContext || !destination || volume <= 0) return;
  const carrier = audioContext.createOscillator();
  const harmonic = audioContext.createOscillator();
  const carrierGain = audioContext.createGain();
  const harmonicGain = audioContext.createGain();
  carrier.type = "sine";
  carrier.frequency.setValueAtTime(frequency, start);
  harmonic.type = "sine";
  harmonic.frequency.setValueAtTime(frequency * 2.01, start);
  envelope(carrierGain.gain, start, level, start + duration);
  envelope(harmonicGain.gain, start, level * 0.34, start + duration * 0.62, 0.003);
  carrier.connect(carrierGain).connect(destination);
  harmonic.connect(harmonicGain).connect(destination);
  carrier.start(start);
  harmonic.start(start);
  carrier.stop(start + duration + 0.02);
  harmonic.stop(start + duration + 0.02);
  createVoice([carrier, harmonic], [carrierGain, harmonicGain]);
}

function coinShower(start: number, duration: number, count: number): void {
  const notes = [1046.5, 1174.7, 1318.5, 1568, 1760, 2093];
  for (let index = 0; index < count; index += 1) {
    const position = (index + Math.random() * 0.7) / count;
    const note = notes[Math.floor(Math.random() * notes.length)];
    bellNote(note, start + position * duration, 0.12 + Math.random() * 0.12, 0.025 + Math.random() * 0.018);
  }
}

function risingSweep(start: number, duration: number): void {
  const audioContext = ensureContext();
  const destination = output();
  if (!audioContext || !destination || volume <= 0) return;
  const oscillator = audioContext.createOscillator();
  const filter = audioContext.createBiquadFilter();
  const gain = audioContext.createGain();
  oscillator.type = "sawtooth";
  oscillator.frequency.setValueAtTime(150, start);
  oscillator.frequency.exponentialRampToValueAtTime(980, start + duration);
  filter.type = "lowpass";
  filter.frequency.setValueAtTime(700, start);
  filter.frequency.exponentialRampToValueAtTime(4200, start + duration);
  filter.Q.value = 1.2;
  envelope(gain.gain, start, 0.045, start + duration, 0.04);
  oscillator.connect(filter).connect(gain).connect(destination);
  oscillator.start(start);
  oscillator.stop(start + duration + 0.02);
  createVoice([oscillator], [filter, gain]);
}

function fanfare(start: number, duration: number, root = 392): void {
  const audioContext = ensureContext();
  const destination = output();
  if (!audioContext || !destination || volume <= 0) return;
  const filter = audioContext.createBiquadFilter();
  const gain = audioContext.createGain();
  const frequencies = [root, root * 1.2599, root * 1.4983];
  const oscillators = frequencies.flatMap((frequency) => [-7, 7].map((detune) => {
    const oscillator = audioContext.createOscillator();
    oscillator.type = "sawtooth";
    oscillator.frequency.value = frequency;
    oscillator.detune.value = detune;
    oscillator.connect(filter);
    return oscillator;
  }));
  filter.type = "lowpass";
  filter.frequency.setValueAtTime(1800, start);
  filter.frequency.exponentialRampToValueAtTime(4800, start + 0.18);
  filter.frequency.exponentialRampToValueAtTime(1400, start + duration);
  filter.Q.value = 0.8;
  envelope(gain.gain, start, 0.075, start + duration, 0.025);
  filter.connect(gain).connect(destination);
  oscillators.forEach((oscillator) => {
    oscillator.start(start);
    oscillator.stop(start + duration + 0.03);
  });
  createVoice(oscillators, [filter, gain]);
}

export async function unlock(): Promise<void> {
  try {
    const audioContext = ensureContext();
    if (!audioContext) return;
    if (audioContext.state === "suspended") await audioContext.resume();
    await decodeAudioFiles(audioContext);
  } catch { /* Audio is an enhancement and must never block a spin. */ }
}

export function setVolume(value: number): void {
  volume = clamp(Number.isFinite(value) ? value : 0, 0, 1);
  void preloadAudioFiles();
  if (!masterGain || !context || context.state === "closed") return;
  const now = context.currentTime;
  masterGain.gain.cancelScheduledValues(now);
  if (volume === 0) masterGain.gain.setValueAtTime(0, now);
  else masterGain.gain.setTargetAtTime(volume * 0.48, now, 0.015);
}

function startSynthSpin(turbo: boolean): void {
  const audioContext = ensureContext();
  const destination = output();
  if (!audioContext || !destination || volume <= 0) return;
  const now = audioContext.currentTime;
  const noise = audioContext.createBufferSource();
  const ratchet = audioContext.createBufferSource();
  const filter = audioContext.createBiquadFilter();
  const ratchetFilter = audioContext.createBiquadFilter();
  const ratchetGain = audioContext.createGain();
  const groupGain = audioContext.createGain();
  const frequencyLfo = audioContext.createOscillator();
  const frequencyDepth = audioContext.createGain();
  const gainLfo = audioContext.createOscillator();
  const gainDepth = audioContext.createGain();

  noise.buffer = makeNoiseBuffer(audioContext, 1);
  noise.loop = true;
  ratchet.buffer = makeRatchetBuffer(audioContext, turbo ? 25 : 18);
  ratchet.loop = true;
  filter.type = "bandpass";
  filter.frequency.value = turbo ? 1120 : 940;
  filter.Q.value = 1.25;
  ratchetFilter.type = "bandpass";
  ratchetFilter.frequency.value = 1450;
  ratchetFilter.Q.value = 0.75;
  ratchetGain.gain.value = turbo ? 0.023 : 0.028;
  groupGain.gain.setValueAtTime(0.0001, now);
  groupGain.gain.exponentialRampToValueAtTime(turbo ? 0.075 : 0.09, now + 0.06);

  frequencyLfo.frequency.value = turbo ? 0.82 : 0.55;
  frequencyDepth.gain.value = turbo ? 260 : 320;
  frequencyLfo.connect(frequencyDepth).connect(filter.frequency);
  gainLfo.frequency.value = turbo ? 1.7 : 1.15;
  gainDepth.gain.value = 0.012;
  gainLfo.connect(gainDepth).connect(groupGain.gain);
  noise.connect(filter).connect(groupGain);
  ratchet.connect(ratchetFilter).connect(ratchetGain).connect(groupGain);
  groupGain.connect(destination);

  const sources: AudioScheduledSourceNode[] = [noise, ratchet, frequencyLfo, gainLfo];
  sources.forEach((source) => source.start(now));
  const voice = createVoice(sources, [filter, ratchetFilter, ratchetGain, groupGain, frequencyDepth, gainDepth]) as FadingVoice;
  voice.gain = groupGain;
  spinVoice = voice;
}

export function startSpin(turbo: boolean): void {
  stopSpin();
  stopWinSounds();
  void unlock();
  const voice = playBuffer("spin", SPIN_GAIN, { fadeIn: 0.04, loop: true, playbackRate: turbo ? 1.25 : 1 });
  if (voice) spinVoice = voice;
  else startSynthSpin(turbo);
}

export function stopSpin(): void {
  const voice = spinVoice;
  spinVoice = null;
  if (!voice || !context || context.state === "closed") return;
  const now = context.currentTime;
  const end = now + 0.12;
  voice.gain.gain.cancelScheduledValues(now);
  voice.gain.gain.setValueAtTime(Math.max(0.0001, voice.gain.gain.value), now);
  voice.gain.gain.exponentialRampToValueAtTime(0.0001, end);
  stopSources(voice, end + 0.01);
}

function synthReelStop(reelIndex: ReelIndex): void {
  const audioContext = ensureContext();
  const destination = output();
  if (!audioContext || !destination || volume <= 0) return;
  const now = audioContext.currentTime;
  const ratio = 2 ** ((clamp(reelIndex, 0, 4) * 3) / 12);
  const oscillator = audioContext.createOscillator();
  const bodyGain = audioContext.createGain();
  oscillator.type = reelIndex % 2 === 0 ? "triangle" : "sine";
  oscillator.frequency.setValueAtTime(140 * ratio, now);
  oscillator.frequency.exponentialRampToValueAtTime(70 * ratio, now + 0.09);
  envelope(bodyGain.gain, now, 0.17, now + 0.1, 0.004);
  oscillator.connect(bodyGain).connect(destination);

  const click = audioContext.createBufferSource();
  const clickFilter = audioContext.createBiquadFilter();
  const clickGain = audioContext.createGain();
  click.buffer = makeNoiseBuffer(audioContext, 0.03);
  clickFilter.type = "highpass";
  clickFilter.frequency.value = 1700 + reelIndex * 180;
  envelope(clickGain.gain, now, 0.065, now + 0.027, 0.001);
  click.connect(clickFilter).connect(clickGain).connect(destination);
  oscillator.start(now);
  click.start(now);
  oscillator.stop(now + 0.12);
  click.stop(now + 0.035);
  createVoice([oscillator, click], [bodyGain, clickFilter, clickGain]);
}

export function reelStop(reelIndex: ReelIndex): void {
  const index = clamp(reelIndex, 0, 4) as ReelIndex;
  const voice = playBuffer("stop", STOP_GAIN * REEL_STOP_LEVELS[index], { playbackRate: REEL_STOP_RATES[index] });
  if (!voice) synthReelStop(index);
}

function synthWin(tier: SlotsWinTier, delay = 0): void {
  const audioContext = ensureContext();
  if (!audioContext || !output() || volume <= 0) return;
  const now = audioContext.currentTime + 0.015 + delay;
  const notes = tier === "small"
    ? [659.25, 830.61, 987.77, 1318.51]
    : [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98];
  notes.forEach((frequency, index) => bellNote(frequency, now + index * (tier === "small" ? 0.085 : 0.105), tier === "small" ? 0.24 : 0.34, tier === "small" ? 0.07 : 0.06));
  if (tier === "big") coinShower(now + 0.24, 0.8, 10);
  if (tier === "mega" || tier === "epic") {
    const showerDuration = tier === "mega" ? 1.5 : 2.5;
    risingSweep(now, tier === "mega" ? 0.62 : 0.82);
    fanfare(now + (tier === "mega" ? 0.42 : 0.58), tier === "mega" ? 1.15 : 1.7, tier === "mega" ? 392 : 440);
    coinShower(now + 0.34, showerDuration, tier === "mega" ? 18 : 30);
  }
}

export function win(tier: SlotsWinTier): void {
  stopWinSounds();
  const key: SoundKey = tier === "small" ? "winSmall" : tier === "big" ? "winBig" : "winMega";
  const level = tier === "small" ? WIN_SMALL_GAIN : tier === "big" ? WIN_BIG_GAIN : WIN_MEGA_GAIN * (tier === "epic" ? 1.1 : 1);
  if (!playBuffer(key, Math.min(0.99, level), { winVoice: true })) {
    collectingWinVoices = [];
    synthWin(tier);
    winVoices.push(...collectingWinVoices);
    collectingWinVoices = null;
  }
  if (tier !== "epic") return;
  if (!playBuffer("winBig", WIN_BIG_GAIN * 0.72, { delay: 0.3, winVoice: true })) {
    collectingWinVoices = [];
    synthWin("big", 0.3);
    winVoices.push(...collectingWinVoices);
    collectingWinVoices = null;
  }
}

function synthScatterOrWild(): void {
  const audioContext = ensureContext();
  const destination = output();
  if (!audioContext || !destination || volume <= 0) return;
  const now = audioContext.currentTime;
  const noise = audioContext.createBufferSource();
  const filter = audioContext.createBiquadFilter();
  const gain = audioContext.createGain();
  noise.buffer = makeNoiseBuffer(audioContext, 0.72);
  filter.type = "bandpass";
  filter.frequency.setValueAtTime(420, now);
  filter.frequency.exponentialRampToValueAtTime(3400, now + 0.64);
  filter.Q.value = 2.2;
  envelope(gain.gain, now, 0.055, now + 0.7, 0.08);
  noise.connect(filter).connect(gain).connect(destination);
  noise.start(now);
  noise.stop(now + 0.73);
  createVoice([noise], [filter, gain]);
  bellNote(1396.91, now + 0.38, 0.58, 0.075);
  bellNote(2093, now + 0.5, 0.46, 0.045);
}

export function scatterOrWild(): void {
  if (playBuffer("scatter", SCATTER_GAIN, { winVoice: true })) return;
  collectingWinVoices = [];
  synthScatterOrWild();
  winVoices.push(...collectingWinVoices);
  collectingWinVoices = null;
}

export function countUp(durationMs: number): void {
  stopCountUp();
  const audioContext = ensureContext();
  const destination = output();
  if (!audioContext || !destination || volume <= 0) return;
  const duration = clamp(durationMs / 1000, 0.08, 3);
  const source = audioContext.createBufferSource();
  const filter = audioContext.createBiquadFilter();
  const gain = audioContext.createGain();
  source.buffer = makeRatchetBuffer(audioContext, 24, duration);
  filter.type = "highpass";
  filter.frequency.value = 2300;
  gain.gain.value = 0.018;
  source.connect(filter).connect(gain).connect(destination);
  const now = audioContext.currentTime;
  source.start(now);
  source.stop(now + duration + 0.01);
  const voice = createVoice([source], [filter, gain]) as FadingVoice;
  voice.gain = gain;
  countVoice = voice;
}

export function stopCountUp(): void {
  const voice = countVoice;
  countVoice = null;
  if (!voice || !context || context.state === "closed") return;
  const now = context.currentTime;
  voice.gain.gain.cancelScheduledValues(now);
  voice.gain.gain.setValueAtTime(Math.max(0.0001, voice.gain.gain.value), now);
  voice.gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.02);
  stopSources(voice, now + 0.025);
}

export function dispose(): void {
  spinVoice = null;
  countVoice = null;
  winVoices = [];
  collectingWinVoices = null;
  const audioContext = context;
  activeVoices.forEach((voice) => {
    stopSources(voice, audioContext?.currentTime ?? 0);
    voice.cleanup();
  });
  activeVoices.clear();
  try { compressor?.disconnect(); } catch { /* Already disconnected. */ }
  try { masterGain?.disconnect(); } catch { /* Already disconnected. */ }
  compressor = null;
  masterGain = null;
  context = null;
  if (audioContext && audioContext.state !== "closed") void audioContext.close().catch(() => undefined);
}
