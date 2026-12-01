// Synthesised wheel tick sounds (Web Audio, no assets).
import { getSoundSettings } from "@/lib/sound-settings";

type AudioCtor = typeof AudioContext;

export class TickSynth {
  private ctx: AudioContext | null = null;
  private lastAt = 0;

  /** Call from a user gesture (spin click) so the context may start. */
  unlock(): void {
    if (typeof window === "undefined") return;
    try {
      if (!this.ctx) {
        const Ctor: AudioCtor | undefined =
          window.AudioContext ??
          (window as unknown as { webkitAudioContext?: AudioCtor }).webkitAudioContext;
        if (!Ctor) return;
        this.ctx = new Ctor();
      }
      if (this.ctx.state === "suspended") void this.ctx.resume();
    } catch {
      this.ctx = null;
    }
  }

  /** One mechanical click. `speed` is wheel speed in rad/s. */
  tick(speed: number): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== "running") return;
    const vol = getSoundSettings().sfx;
    if (vol <= 0.001) return;
    const now = ctx.currentTime;
    // Rate-limit so very fast spins stay a buzz instead of a click storm.
    if (now - this.lastAt < 0.026) return;
    this.lastAt = now;

    const s = Math.min(1, Math.max(0, speed / 20));
    const freq = 1500 + s * 1300;
    const peak = vol * (0.16 + 0.3 * (1 - s * 0.6));

    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.45, now + 0.03);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), now + 0.002);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.035);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.045);
      osc.onended = () => {
        osc.disconnect();
        gain.disconnect();
      };
    } catch {
      /* audio is best-effort */
    }
  }

  close(): void {
    const ctx = this.ctx;
    this.ctx = null;
    if (ctx && ctx.state !== "closed") void ctx.close().catch(() => undefined);
  }
}
