import {
  getSoundSettings,
  isSoundMuted,
  onSoundSettingsChange,
  setSoundMuted,
} from "./sound-settings";

type AudioState = { unlocked: boolean; muted: boolean };
type Listener = (state: AudioState) => void;
export type SynthCue = "select" | "scan" | "launch" | "charge" | "star" | "win" | "loss";

const effects = new Map<string, HTMLAudioElement>();
const listeners = new Set<Listener>();
let audioContext: AudioContext | null = null;
let background: HTMLAudioElement | null = null;
let backgroundUrl: string | null = null;
let backgroundVolumeScale = 1;
let initialized = false;
let unlocked = false;
let removeSettingsListener: (() => void) | null = null;

function state(): AudioState {
  return { unlocked, muted: isSoundMuted() };
}

function emit() {
  const next = state();
  for (const listener of listeners) listener(next);
}

function syncVolumes() {
  const settings = getSoundSettings();
  for (const effect of effects.values()) effect.volume = settings.sfx;
  if (background) background.volume = settings.bgMusic * backgroundVolumeScale;
  if (settings.bgMusic === 0) background?.pause();
  else if (unlocked && !document.hidden && background) void background.play().catch(() => {});
  emit();
}

export async function unlockAudio(): Promise<void> {
  if (typeof window === "undefined") return;
  try {
    audioContext ??= new AudioContext();
    if (audioContext.state === "suspended") await audioContext.resume();
    // A silent oscillator unlocks WebAudio on iOS without producing a click.
    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();
    gain.gain.value = 0;
    oscillator.connect(gain);
    gain.connect(audioContext.destination);
    oscillator.start();
    oscillator.stop(audioContext.currentTime + 0.01);
  } catch {
    // HTMLAudio may still be available even if AudioContext is unavailable.
  }
  unlocked = true;
  emit();
  syncVolumes();
}

export function initializeAudioManager(): () => void {
  if (typeof window === "undefined" || initialized) return () => {};
  initialized = true;

  const unlock = () => { void unlockAudio(); };
  const visibility = () => {
    if (!background) return;
    if (document.hidden) background.pause();
    else if (unlocked && getSoundSettings().bgMusic > 0) void background.play().catch(() => {});
  };

  window.addEventListener("pointerdown", unlock, { once: true, passive: true });
  window.addEventListener("keydown", unlock, { once: true });
  document.addEventListener("visibilitychange", visibility);
  removeSettingsListener = onSoundSettingsChange(syncVolumes);

  return () => {
    initialized = false;
    window.removeEventListener("pointerdown", unlock);
    window.removeEventListener("keydown", unlock);
    document.removeEventListener("visibilitychange", visibility);
    removeSettingsListener?.();
    removeSettingsListener = null;
  };
}

export function subscribeAudioState(listener: Listener): () => void {
  listeners.add(listener);
  listener(state());
  return () => listeners.delete(listener);
}

export function toggleMasterMute(): boolean {
  const muted = !isSoundMuted();
  setSoundMuted(muted);
  syncVolumes();
  return muted;
}

export async function playEffect(url: string, volumeScale = 1): Promise<void> {
  if (typeof window === "undefined") return;
  if (!unlocked) await unlockAudio();
  const settings = getSoundSettings();
  if (settings.sfx <= 0 || document.hidden) return;
  let audio = effects.get(url);
  if (!audio) {
    audio = new Audio(url);
    audio.preload = "auto";
    effects.set(url, audio);
  }
  audio.volume = Math.max(0, Math.min(1, settings.sfx * volumeScale));
  audio.currentTime = 0;
  await audio.play().catch(() => {});
}

/** Lightweight procedural effects for Nex11 games — no extra network request. */
export async function playSynthCue(cue: SynthCue, volumeScale = 1): Promise<void> {
  if (typeof window === "undefined" || document.hidden) return;
  if (!unlocked) await unlockAudio();
  const settings = getSoundSettings();
  if (!audioContext || settings.sfx <= 0) return;

  const now = audioContext.currentTime;
  const master = audioContext.createGain();
  master.gain.setValueAtTime(0.0001, now);
  master.gain.exponentialRampToValueAtTime(Math.max(0.0001, settings.sfx * 0.16 * volumeScale), now + 0.012);
  master.connect(audioContext.destination);

  const recipes: Record<SynthCue, Array<[number, number, OscillatorType, number]>> = {
    select: [[420, 620, "sine", 0.09]],
    scan: [[180, 880, "sawtooth", 0.34]],
    launch: [[90, 760, "sawtooth", 0.55], [180, 1160, "sine", 0.42]],
    charge: [[130, 540, "triangle", 0.48]],
    star: [[660, 990, "sine", 0.18], [990, 1320, "sine", 0.22]],
    win: [[523, 784, "sine", 0.18], [659, 988, "sine", 0.28], [784, 1318, "triangle", 0.38]],
    loss: [[240, 110, "sawtooth", 0.38]],
  };

  let end = now;
  recipes[cue].forEach(([from, to, type, duration], index) => {
    const start = now + index * 0.055;
    const oscillator = audioContext!.createOscillator();
    const gain = audioContext!.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(from, start);
    oscillator.frequency.exponentialRampToValueAtTime(Math.max(20, to), start + duration);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(0.7, start + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    oscillator.connect(gain);
    gain.connect(master);
    oscillator.start(start);
    oscillator.stop(start + duration + 0.02);
    end = Math.max(end, start + duration);
  });
  master.gain.exponentialRampToValueAtTime(0.0001, end + 0.04);
}

export function preloadAudio(urls: string[]) {
  if (typeof window === "undefined") return;
  for (const url of urls) {
    if (effects.has(url)) continue;
    const audio = new Audio(url);
    audio.preload = "auto";
    audio.load();
    effects.set(url, audio);
  }
}

export function startBackground(url: string, volumeScale = 1) {
  if (typeof window === "undefined") return;
  if (backgroundUrl !== url) {
    background?.pause();
    background = new Audio(url);
    background.loop = true;
    background.preload = "auto";
    backgroundUrl = url;
  }
  backgroundVolumeScale = volumeScale;
  syncVolumes();
}

export function stopBackground(expectedUrl?: string) {
  if (expectedUrl && backgroundUrl !== expectedUrl) return;
  background?.pause();
  if (background) background.currentTime = 0;
  background = null;
  backgroundUrl = null;
}

export function stopEffects(prefix: string) {
  for (const [url, effect] of effects) if (url.startsWith(prefix)) { effect.pause(); effect.currentTime = 0; }
}
