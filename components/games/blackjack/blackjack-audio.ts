type Sound = "chip" | "deal" | "card" | "stand" | "win" | "loss" | "push";

const chords = [
  [50, 57, 60, 64],
  [45, 55, 60, 64],
  [46, 57, 62, 65],
  [45, 55, 61, 64],
];
const beat = 60 / 92;
const midi = (note: number) => 440 * 2 ** ((note - 69) / 12);

export async function startBlackjackAudio() {
  const Audio = window.AudioContext ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Audio) throw new Error("Audio is unavailable in this browser.");

  const context = new Audio();
  const output = context.createGain();
  output.gain.value = 0.46;
  output.connect(context.destination);

  function note(pitch: number, at: number, length: number, volume: number, type: OscillatorType = "sine", attack = 0.012) {
    const oscillator = context.createOscillator();
    const envelope = context.createGain();
    oscillator.type = type;
    oscillator.frequency.value = midi(pitch);
    envelope.gain.setValueAtTime(0.0001, at);
    envelope.gain.exponentialRampToValueAtTime(volume, at + attack);
    envelope.gain.exponentialRampToValueAtTime(0.0001, at + length);
    oscillator.connect(envelope).connect(output);
    oscillator.start(at);
    oscillator.stop(at + length + 0.02);
  }

  const paper = context.createBuffer(1, Math.ceil(context.sampleRate * 0.12), context.sampleRate);
  const samples = paper.getChannelData(0);
  for (let i = 0; i < samples.length; i += 1) samples[i] = (Math.random() * 2 - 1) * (1 - i / samples.length) ** 2;

  function card(at: number) {
    const source = context.createBufferSource();
    const filter = context.createBiquadFilter();
    const level = context.createGain();
    source.buffer = paper;
    filter.type = "bandpass";
    filter.frequency.value = 2200;
    level.gain.value = 0.26;
    source.connect(filter).connect(level).connect(output);
    source.start(at);
    note(47, at + 0.045, 0.09, 0.055, "triangle");
  }

  let chordIndex = 0;
  let nextBar = 0;
  function scheduleMusic() {
    if (context.state !== "running" || document.hidden) return;
    const now = context.currentTime;
    if (nextBar < now) nextBar = now + 0.06;
    if (nextBar > now + 0.35) return;
    const [bass, ...keys] = chords[chordIndex];
    note(bass - 12, nextBar, beat * 1.7, 0.085, "sine", 0.045);
    note(bass - 5, nextBar + beat * 2.5, beat * 1.15, 0.045, "sine", 0.035);
    keys.forEach((pitch, index) => note(pitch, nextBar + beat * 0.5 + index * 0.022, beat * 3.2, 0.038, "triangle", 0.08));
    note(keys[2] + 12, nextBar + beat * 2.75, beat * 1.05, 0.022, "sine", 0.035);
    chordIndex = (chordIndex + 1) % chords.length;
    nextBar += beat * 4;
  }

  try {
    await context.resume();
  } catch (error) {
    void context.close().catch(() => {});
    throw error;
  }
  scheduleMusic();
  const timer = window.setInterval(scheduleMusic, 160);
  function visibility() {
    if (document.hidden) void context.suspend().catch(() => {});
    else void context.resume().catch(() => {});
  }
  document.addEventListener("visibilitychange", visibility);

  return {
    play(sound: Sound) {
      if (context.state !== "running" || document.hidden) return;
      const now = context.currentTime + 0.012;
      switch (sound) {
        case "chip":
          note(86, now, 0.105, 0.12, "triangle");
          note(93, now + 0.032, 0.085, 0.068, "sine");
          break;
        case "deal":
          for (let index = 0; index < 4; index += 1) card(now + index * 0.09);
          break;
        case "card":
          card(now);
          break;
        case "stand":
          note(44, now, 0.17, 0.11, "triangle");
          break;
        case "win":
          [69, 73, 76, 81].forEach((pitch, index) => note(pitch, now + 0.19 + index * 0.095, 0.36, 0.13, "triangle"));
          break;
        case "loss":
          note(57, now + 0.15, 0.22, 0.12, "sine");
          note(50, now + 0.25, 0.32, 0.1, "triangle");
          break;
        case "push":
          note(69, now + 0.19, 0.19, 0.11, "sine");
          note(74, now + 0.26, 0.24, 0.09, "sine");
      }
    },
    dispose() {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", visibility);
      if (context.state !== "closed") void context.close().catch(() => {});
    },
  };
}
