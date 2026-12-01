import { getSoundSettings } from "@/lib/sound-settings";
import { unlockAudio } from "@/lib/audio-manager";

let context: AudioContext | null = null;

async function ctx() {
  await unlockAudio();
  context ??= new AudioContext();
  if (context.state === "suspended") await context.resume();
  return context;
}

function tone(audio: AudioContext, frequency: number, duration: number, gainValue: number, type: OscillatorType = "sine", delay = 0) {
  const at = audio.currentTime + delay;
  const oscillator = audio.createOscillator();
  const gain = audio.createGain();
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(frequency, at);
  gain.gain.setValueAtTime(Math.max(0.0001, gainValue), at);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + duration);
  oscillator.connect(gain);
  gain.connect(audio.destination);
  oscillator.start(at);
  oscillator.stop(at + duration + 0.02);
}

export async function dailySpinWhoosh() {
  if (getSoundSettings().sfx <= 0) return;
  const audio = await ctx();
  const now = audio.currentTime;
  const oscillator = audio.createOscillator();
  const gain = audio.createGain();
  oscillator.type = "sawtooth";
  oscillator.frequency.setValueAtTime(90, now);
  oscillator.frequency.exponentialRampToValueAtTime(620, now + 0.65);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(getSoundSettings().sfx * 0.06, now + 0.08);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.68);
  oscillator.connect(gain); gain.connect(audio.destination);
  oscillator.start(); oscillator.stop(now + 0.7);
}

export async function dailySpinTick(velocity: number) {
  const volume = getSoundSettings().sfx;
  if (volume <= 0 || !context) return;
  tone(context, 520 + Math.min(900, velocity * 22), 0.035, volume * 0.045, "square");
}

export async function dailySpinWin(jackpot: boolean) {
  if (getSoundSettings().sfx <= 0) return;
  const audio = await ctx();
  const notes = jackpot ? [523, 659, 784, 1047, 1319] : [523, 659, 784, 1047];
  notes.forEach((note, index) => tone(audio, note, jackpot ? 0.42 : 0.3, getSoundSettings().sfx * 0.11, index === notes.length - 1 ? "triangle" : "sine", index * 0.09));
}
