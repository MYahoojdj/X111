// Imperative canvas engine for the Lucky Wheel.
//
// ONE long-lived instance owns a continuous state machine:
//
//   idle  --start()-->  anticipation  --(resolve() + min time + cruise)-->
//   decel  -->  settled  --start()-->  anticipation ...
//
// The wheel angle is a single unbounded number that only ever increases, so it
// can never "unwind". The decel segment is planned from the CURRENT angular
// velocity (see planDecel), so there is no velocity jump when the server answer
// arrives. Props changing in React never rebuild this object.

import { WHEEL_LAYOUT, WHEEL_SLOTS, wheelSlotColor, type WheelColor } from "../../lib/games/lucky-wheel";
import {
  SLOT_ANGLE,
  TAU,
  crossingIndex,
  easeOutCubic,
  mod,
  planDecel,
  smoothstep,
} from "./wheel-math";
import { SLOT_PALETTE } from "./wheel-theme";

export type WheelPhase = "idle" | "anticipation" | "decel" | "settled";

export interface EngineEvents {
  onTick: (speed: number) => void;
  onSettled: (id: number) => void;
  onPhase: (phase: WheelPhase, slot: number | null) => void;
}

// Radii in units of the wheel radius (size / 2).
const R_BEZEL = 0.985;
const R_BEZEL_IN = 0.855;
const R_LED = 0.92;
const R_WEDGE_OUT = 0.775;
const R_WEDGE_IN = 0.3;
const R_NUM = 0.64;
const R_BALL_TRACK = 0.815;
const R_BALL_SLOT = 0.7;
const R_PEG = 0.787;
const LED_COUNT = 40;

const IDLE_OMEGA = 0.22;
const SPEEDS = {
  normal: { cruise: 18, minAnticipation: 1.1, turnsMin: 3, turnsSpan: 2 },
  quick: { cruise: 28, minAnticipation: 0.3, turnsMin: 1.5, turnsSpan: 1 },
} as const;

interface Pending {
  slot: number;
  id: number;
  offset: number;
  turns: number;
}

interface Layers {
  base: HTMLCanvasElement;
  disc: HTMLCanvasElement;
}

function makeCanvas(px: number): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = px;
  c.height = px;
  return c;
}

function circle(ctx: CanvasRenderingContext2D, r: number) {
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, TAU);
}

/** Slot i spans these canvas angles (0 rad = 3 o'clock, clockwise). */
function wedgePath(ctx: CanvasRenderingContext2D, i: number, rIn: number, rOut: number, pad = 0) {
  const a0 = i * SLOT_ANGLE - SLOT_ANGLE / 2 - Math.PI / 2 + pad;
  const a1 = i * SLOT_ANGLE + SLOT_ANGLE / 2 - Math.PI / 2 - pad;
  ctx.beginPath();
  ctx.arc(0, 0, rOut, a0, a1);
  ctx.arc(0, 0, rIn, a1, a0, true);
  ctx.closePath();
}

/** Static outer frame: shadow, bezel, LED recess, ball groove. Origin = centre. */
function drawBase(ctx: CanvasRenderingContext2D, u: number) {
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.6)";
  ctx.shadowBlur = u * 0.1;
  ctx.shadowOffsetY = u * 0.035;
  circle(ctx, R_BEZEL * u);
  ctx.fillStyle = "#0b0d15";
  ctx.fill();
  ctx.restore();

  const g = ctx.createLinearGradient(-u, -u, u, u);
  g.addColorStop(0, "#565d80");
  g.addColorStop(0.45, "#1a1d2c");
  g.addColorStop(1, "#343a5c");
  circle(ctx, R_BEZEL * u);
  ctx.fillStyle = g;
  ctx.fill();

  circle(ctx, R_BEZEL * u - 1);
  ctx.strokeStyle = "rgba(255,255,255,0.2)";
  ctx.lineWidth = 1;
  ctx.stroke();

  // LED recess
  circle(ctx, R_LED * u);
  ctx.strokeStyle = "rgba(0,0,0,0.6)";
  ctx.lineWidth = u * 0.07;
  ctx.stroke();

  // inner bezel lip
  circle(ctx, R_BEZEL_IN * u);
  ctx.fillStyle = "#07080e";
  ctx.fill();
  circle(ctx, R_BEZEL_IN * u);
  ctx.strokeStyle = "rgba(255,255,255,0.14)";
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // ball groove
  const gg = ctx.createRadialGradient(0, 0, R_WEDGE_OUT * u, 0, 0, R_BEZEL_IN * u);
  gg.addColorStop(0, "#161926");
  gg.addColorStop(0.5, "#05060a");
  gg.addColorStop(1, "#10121c");
  circle(ctx, (R_BEZEL_IN - 0.004) * u);
  ctx.fillStyle = gg;
  ctx.fill();
}

/** The rotating disc: wedges, numbers, pegs, hub plate. Origin = centre. */
function drawDisc(ctx: CanvasRenderingContext2D, u: number) {
  const grads: Record<WheelColor, CanvasGradient> = {
    red: ctx.createRadialGradient(0, 0, R_WEDGE_IN * u, 0, 0, R_WEDGE_OUT * u),
    black: ctx.createRadialGradient(0, 0, R_WEDGE_IN * u, 0, 0, R_WEDGE_OUT * u),
    green: ctx.createRadialGradient(0, 0, R_WEDGE_IN * u, 0, 0, R_WEDGE_OUT * u),
  };
  (Object.keys(grads) as WheelColor[]).forEach((c) => {
    const p = SLOT_PALETTE[c];
    grads[c].addColorStop(0, p.lo);
    grads[c].addColorStop(0.45, p.base);
    grads[c].addColorStop(1, p.hi);
  });

  for (let i = 0; i < WHEEL_SLOTS; i++) {
    wedgePath(ctx, i, R_WEDGE_IN * u, R_WEDGE_OUT * u);
    ctx.fillStyle = grads[WHEEL_LAYOUT[i]];
    ctx.fill();
  }

  // bevelled separators (dark groove + light edge)
  for (let i = 0; i < WHEEL_SLOTS; i++) {
    const a = i * SLOT_ANGLE + SLOT_ANGLE / 2 - Math.PI / 2;
    const cos = Math.cos(a);
    const sin = Math.sin(a);
    ctx.beginPath();
    ctx.moveTo(cos * R_WEDGE_IN * u, sin * R_WEDGE_IN * u);
    ctx.lineTo(cos * R_WEDGE_OUT * u, sin * R_WEDGE_OUT * u);
    ctx.strokeStyle = "rgba(0,0,0,0.7)";
    ctx.lineWidth = Math.max(2, u * 0.012);
    ctx.stroke();
    const ox = -sin * 1.2;
    const oy = cos * 1.2;
    ctx.beginPath();
    ctx.moveTo(cos * R_WEDGE_IN * u + ox, sin * R_WEDGE_IN * u + oy);
    ctx.lineTo(cos * R_WEDGE_OUT * u + ox, sin * R_WEDGE_OUT * u + oy);
    ctx.strokeStyle = "rgba(255,255,255,0.2)";
    ctx.lineWidth = 0.9;
    ctx.stroke();
  }

  // inset highlight arcs
  for (let i = 0; i < WHEEL_SLOTS; i++) {
    const a0 = i * SLOT_ANGLE - SLOT_ANGLE / 2 - Math.PI / 2 + 0.03;
    const a1 = i * SLOT_ANGLE + SLOT_ANGLE / 2 - Math.PI / 2 - 0.03;
    ctx.beginPath();
    ctx.arc(0, 0, (R_WEDGE_OUT - 0.022) * u, a0, a1);
    ctx.strokeStyle = "rgba(255,255,255,0.22)";
    ctx.lineWidth = Math.max(1, u * 0.008);
    ctx.stroke();
  }

  // numbers
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `700 ${Math.round(u * 0.135)}px "JetBrains Mono", ui-monospace, monospace`;
  for (let i = 0; i < WHEEL_SLOTS; i++) {
    ctx.save();
    ctx.rotate(i * SLOT_ANGLE);
    ctx.translate(0, -R_NUM * u);
    ctx.shadowColor = "rgba(0,0,0,0.6)";
    ctx.shadowBlur = 3;
    ctx.fillStyle = "rgba(255,255,255,0.94)";
    ctx.fillText(String(i), 0, 0);
    ctx.restore();
  }

  // pegs
  for (let i = 0; i < WHEEL_SLOTS; i++) {
    const a = i * SLOT_ANGLE + SLOT_ANGLE / 2 - Math.PI / 2;
    const x = Math.cos(a) * R_PEG * u;
    const y = Math.sin(a) * R_PEG * u;
    const pg = ctx.createRadialGradient(x - 1, y - 1, 0, x, y, u * 0.018);
    pg.addColorStop(0, "#ffffff");
    pg.addColorStop(1, "#8c93ad");
    ctx.beginPath();
    ctx.arc(x, y, u * 0.016, 0, TAU);
    ctx.fillStyle = pg;
    ctx.fill();
  }

  // rim lines
  circle(ctx, R_WEDGE_OUT * u);
  ctx.strokeStyle = "rgba(255,255,255,0.25)";
  ctx.lineWidth = 1.2;
  ctx.stroke();
  circle(ctx, R_WEDGE_IN * u);
  ctx.strokeStyle = "rgba(0,0,0,0.6)";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // hub plate
  const hg = ctx.createRadialGradient(-u * 0.05, -u * 0.07, 0, 0, 0, R_WEDGE_IN * u);
  hg.addColorStop(0, "#3a3f5c");
  hg.addColorStop(1, "#0f111c");
  circle(ctx, (R_WEDGE_IN - 0.006) * u);
  ctx.fillStyle = hg;
  ctx.fill();
  circle(ctx, 0.255 * u);
  ctx.strokeStyle = "rgba(255,255,255,0.12)";
  ctx.lineWidth = 1.2;
  ctx.stroke();
  for (let k = 0; k < 8; k++) {
    ctx.save();
    ctx.rotate((k * TAU) / 8);
    ctx.beginPath();
    ctx.moveTo(0, -0.13 * u);
    ctx.lineTo(0, -0.245 * u);
    ctx.strokeStyle = "rgba(255,255,255,0.16)";
    ctx.lineWidth = Math.max(2, u * 0.016);
    ctx.lineCap = "round";
    ctx.stroke();
    ctx.restore();
  }
}

export class WheelEngine {
  private canvas: HTMLCanvasElement;
  private events: EngineEvents;
  private ctx: CanvasRenderingContext2D;
  private size = 0;
  private dpr = 1;
  private layers: Layers | null = null;

  private phase: WheelPhase = "idle";
  private theta = 0;
  private omega = IDLE_OMEGA;
  private phaseT = 0;
  private speedMode: "normal" | "quick" = "normal";
  private pending: Pending | null = null;
  private lastSlot: number | null = null;

  private decel: { theta0: number; distance: number; duration: number; t: number; ballE: number } | null = null;

  private ball = { slot: 0, a: 0, r: R_BALL_SLOT, launchT: 0 };
  private flapper = { a: 0, v: 0 };
  private crossIdx = 0;
  private ledPhase = 0;
  private clock = 0;
  private glowT = 0;
  private glowColor: WheelColor | null = null;

  private accent = "#2b8cff";
  private reduced = false;
  private raf = 0;
  private last = 0;
  private timers: ReturnType<typeof setTimeout>[] = [];
  private destroyed = false;

  constructor(canvas: HTMLCanvasElement, events: EngineEvents, reduced: boolean) {
    this.canvas = canvas;
    this.events = events;
    const c = canvas.getContext("2d");
    if (!c) throw new Error("2D canvas unavailable");
    this.ctx = c;
    this.reduced = reduced;
    this.crossIdx = crossingIndex(this.theta);
    this.ball.a = this.slotWorld(this.ball.slot);
    document.addEventListener("visibilitychange", this.onVisibility);
  }

  // ── public API ───────────────────────────────────────────────────────────

  setAccent(color: string) {
    if (color) this.accent = color;
    this.kick();
  }

  setReducedMotion(v: boolean) {
    this.reduced = v;
    this.kick();
  }

  setSize(cssSize: number, dpr: number) {
    const s = Math.max(0, Math.floor(cssSize));
    const d = Math.min(3, Math.max(1, dpr));
    if (s === this.size && d === this.dpr && this.layers) return;
    this.size = s;
    this.dpr = d;
    this.canvas.width = Math.round(s * d);
    this.canvas.height = Math.round(s * d);
    this.canvas.style.width = `${s}px`;
    this.canvas.style.height = `${s}px`;
    this.layers = null;
    if (s > 0) this.buildLayers();
    this.kick();
  }

  getPhase(): WheelPhase {
    return this.phase;
  }

  /** Begin spinning (anticipation). Safe to call from idle or settled. */
  start(quick: boolean) {
    if (this.phase === "anticipation" || this.phase === "decel") return;
    this.speedMode = quick ? "quick" : "normal";
    this.pending = null;
    this.decel = null;
    this.glowColor = null;
    this.glowT = 0;
    this.phaseT = 0;
    this.ball.a = this.slotWorld(this.ball.slot);
    this.ball.launchT = 0;
    this.setPhase("anticipation");
    if (this.reduced) {
      this.omega = 0;
      this.draw();
      return;
    }
    if (this.omega < IDLE_OMEGA) this.omega = IDLE_OMEGA;
    this.kick();
  }

  /** The server decided: land on `slot`. `id` is echoed to onSettled. */
  resolve(slot: number, id: number) {
    if (this.phase !== "anticipation" || this.pending || this.destroyed) return;
    const cfg = SPEEDS[this.speedMode];
    this.pending = {
      slot: ((slot % WHEEL_SLOTS) + WHEEL_SLOTS) % WHEEL_SLOTS,
      id,
      offset: (Math.random() - 0.5) * 0.56,
      turns: cfg.turnsMin + Math.random() * cfg.turnsSpan,
    };
    if (this.reduced) this.resolveReduced(this.pending);
    else this.kick();
  }

  /** Request failed: wind down to a random slot, report a negative id. */
  cancel() {
    if (this.phase !== "anticipation" || this.pending) return;
    this.resolve(Math.floor(Math.random() * WHEEL_SLOTS), -1);
  }

  destroy() {
    this.destroyed = true;
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.timers.forEach(clearTimeout);
    this.timers = [];
    document.removeEventListener("visibilitychange", this.onVisibility);
    this.canvas.style.transition = "";
    this.canvas.style.opacity = "";
    this.layers = null;
  }

  // ── internals ────────────────────────────────────────────────────────────

  private onVisibility = () => {
    this.last = 0;
    if (!document.hidden) this.kick();
  };

  private setPhase(p: WheelPhase) {
    this.phase = p;
    this.events.onPhase(p, this.lastSlot);
  }

  private slotWorld(slot: number): number {
    return slot * SLOT_ANGLE + this.theta;
  }

  private needsFrame(): boolean {
    if (this.destroyed || this.size === 0) return false;
    if (this.reduced) return this.phase === "settled" && this.glowT < 1;
    if (this.phase === "settled") return this.glowT < 2.8;
    return true;
  }

  private kick() {
    if (this.destroyed || this.size === 0) return;
    if (this.needsFrame()) {
      if (!this.raf) this.raf = requestAnimationFrame(this.frame);
    } else {
      this.draw();
    }
  }

  private frame = (now: number) => {
    this.raf = 0;
    if (this.destroyed) return;
    const dt = this.last ? Math.min(0.05, Math.max(0, (now - this.last) / 1000)) : 1 / 60;
    this.last = now;
    this.update(dt);
    this.draw();
    if (this.needsFrame()) this.raf = requestAnimationFrame(this.frame);
    else this.last = 0;
  };

  private update(dt: number) {
    this.clock += dt;
    const prevTheta = this.theta;

    switch (this.phase) {
      case "idle": {
        this.omega = this.reduced ? 0 : IDLE_OMEGA;
        this.theta += this.omega * dt;
        this.ball.a = this.slotWorld(this.ball.slot);
        this.ball.r = R_BALL_SLOT;
        break;
      }
      case "anticipation": {
        const cfg = SPEEDS[this.speedMode];
        this.phaseT += dt;
        // Exponential approach: smooth acceleration, never overshoots cruise.
        this.omega += (cfg.cruise - this.omega) * (1 - Math.exp(-dt * 3));
        this.theta += this.omega * dt;
        // Ball leaves its pocket, climbs to the track and orbits against the wheel.
        this.ball.launchT += dt;
        this.ball.r += (R_BALL_TRACK - this.ball.r) * (1 - Math.exp(-dt * 7));
        const launch = smoothstep(0, 0.5, this.ball.launchT);
        this.ball.a -= this.omega * (0.4 + 1.1 * launch) * dt;
        if (
          this.pending &&
          this.phaseT >= cfg.minAnticipation &&
          this.omega >= cfg.cruise * 0.92
        ) {
          this.beginDecel(this.pending);
        }
        break;
      }
      case "decel": {
        const d = this.decel;
        if (!d || !this.pending) break;
        d.t += dt;
        const q = Math.min(1, d.t / d.duration);
        const e = easeOutCubic(q);
        this.theta = d.theta0 + d.distance * e;
        this.omega = (3 * d.distance) / d.duration * Math.pow(1 - q, 2);
        const c = this.slotWorld(this.pending.slot);
        this.ball.a = c + d.ballE * (1 - e);
        const drop = smoothstep(0.55, 0.97, q);
        const bob = Math.sin(q * 46) * 0.014 * smoothstep(0.55, 0.8, q) * (1 - q);
        this.ball.r = R_BALL_TRACK + (R_BALL_SLOT - R_BALL_TRACK) * drop + bob;
        if (q >= 1) this.finishDecel();
        break;
      }
      case "settled": {
        this.glowT += dt;
        this.omega = 0;
        this.ball.a = this.slotWorld(this.ball.slot);
        this.ball.r = R_BALL_SLOT;
        break;
      }
    }

    // LED chase advances with wheel speed.
    this.ledPhase += (Math.abs(this.omega) / SLOT_ANGLE) * dt * 0.7 + dt * 0.8;

    // Pointer flapper: kicked by each slot boundary, spring-damped.
    const idx = crossingIndex(this.theta);
    if (idx !== this.crossIdx) {
      const n = Math.min(3, Math.abs(idx - this.crossIdx));
      this.crossIdx = idx;
      if (this.phase !== "idle" && this.theta > prevTheta) {
        const w = Math.abs(this.omega);
        this.flapper.v += Math.min(14, 5 + w * 0.5) * (n > 1 ? 1.3 : 1);
        this.events.onTick(w);
      }
    }
    const sub = 4;
    const h = dt / sub;
    const f = this.flapper;
    for (let i = 0; i < sub; i++) {
      f.v += (-520 * f.a - 22 * f.v) * h;
      f.a += f.v * h;
      if (f.a < 0) {
        f.a = 0;
        if (f.v < 0) f.v = 0;
      }
      if (f.a > 0.7) {
        f.a = 0.7;
        if (f.v > 0) f.v = -f.v * 0.3;
      }
    }
  }

  private beginDecel(p: Pending) {
    const plan = planDecel(this.theta, this.omega, p.slot, p.offset, p.turns);
    const c0 = this.slotWorld(p.slot);
    // Ball travels backwards relative to the wheel; choose a whole-turn count
    // so its start speed roughly matches the orbit it was already on.
    const rel = mod(this.ball.a - c0, TAU);
    const ideal = ((this.omega - -this.omega * 1.5) * plan.duration) / 3;
    const E = rel + TAU * Math.max(1, Math.round((ideal - rel) / TAU));
    this.decel = {
      theta0: this.theta,
      distance: plan.distance,
      duration: plan.duration,
      t: 0,
      ballE: E,
    };
    this.setPhase("decel");
  }

  private finishDecel() {
    const d = this.decel;
    const p = this.pending;
    if (!d || !p) return;
    this.theta = d.theta0 + d.distance;
    this.omega = 0;
    this.finalise(p);
  }

  private finalise(p: Pending) {
    this.ball.slot = p.slot;
    this.ball.a = this.slotWorld(p.slot);
    this.ball.r = R_BALL_SLOT;
    this.lastSlot = p.slot;
    this.glowColor = wheelSlotColor(p.slot);
    this.glowT = 0;
    this.decel = null;
    this.pending = null;
    this.crossIdx = crossingIndex(this.theta);
    this.setPhase("settled");
    this.events.onSettled(p.id);
  }

  /** Reduced motion: no spin; cross-fade to the result. */
  private resolveReduced(p: Pending) {
    const plan = planDecel(this.theta, 1, p.slot, p.offset, 0);
    this.canvas.style.transition = "none";
    this.canvas.style.opacity = "0.15";
    this.theta = plan.theta1;
    this.omega = 0;
    this.ball.slot = p.slot;
    this.draw();
    requestAnimationFrame(() => {
      if (this.destroyed) return;
      this.canvas.style.transition = "opacity 380ms ease";
      this.canvas.style.opacity = "1";
    });
    this.timers.push(
      setTimeout(() => {
        if (this.destroyed) return;
        this.finalise(p);
        this.draw();
        this.kick();
      }, 420),
    );
  }

  // ── rendering ────────────────────────────────────────────────────────────

  private buildLayers() {
    const px = Math.round(this.size * this.dpr);
    const u = this.size / 2;
    const base = makeCanvas(px);
    const bctx = base.getContext("2d");
    const disc = makeCanvas(px);
    const dctx = disc.getContext("2d");
    if (!bctx || !dctx) return;
    bctx.setTransform(this.dpr, 0, 0, this.dpr, u * this.dpr, u * this.dpr);
    drawBase(bctx, u);
    dctx.setTransform(this.dpr, 0, 0, this.dpr, u * this.dpr, u * this.dpr);
    drawDisc(dctx, u);
    this.layers = { base, disc };
  }

  private draw() {
    if (this.destroyed || this.size === 0) return;
    if (!this.layers) this.buildLayers();
    const L = this.layers;
    if (!L) return;
    const ctx = this.ctx;
    const s = this.size;
    const u = s / 2;
    const dpr = this.dpr;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";

    ctx.drawImage(L.base, 0, 0, s, s);

    // result halo around the bezel
    const winColor = this.phase === "settled" && this.glowColor ? SLOT_PALETTE[this.glowColor].glow : null;
    if (winColor) {
      const a = Math.min(1, this.glowT * 3) * (0.55 + 0.25 * Math.sin(this.clock * 4));
      ctx.save();
      ctx.translate(u, u);
      circle(ctx, R_BEZEL * u);
      ctx.globalAlpha = a;
      ctx.strokeStyle = winColor;
      ctx.lineWidth = u * 0.03;
      ctx.shadowColor = winColor;
      ctx.shadowBlur = u * 0.12;
      ctx.stroke();
      ctx.restore();
    }

    // rotating disc (cached bitmap while fast, crisp vector when slow/still)
    ctx.save();
    ctx.translate(u, u);
    ctx.rotate(this.theta);
    if (Math.abs(this.omega) > 1.5) {
      ctx.drawImage(L.disc, -u, -u, s, s);
    } else {
      drawDisc(ctx, u);
    }
    if (winColor && this.lastSlot !== null) {
      const pulse = 0.28 + 0.22 * Math.sin(this.clock * 5);
      const fade = Math.min(1, this.glowT * 4);
      ctx.globalCompositeOperation = "lighter";
      wedgePath(ctx, this.lastSlot, R_WEDGE_IN * u, R_WEDGE_OUT * u, 0.012);
      ctx.globalAlpha = fade * pulse;
      ctx.fillStyle = winColor;
      ctx.fill();
      ctx.globalAlpha = fade * 0.9;
      ctx.strokeStyle = winColor;
      ctx.lineWidth = Math.max(2, u * 0.014);
      ctx.stroke();
    }
    ctx.restore();

    // glossy sheen
    ctx.save();
    ctx.translate(u, u);
    const sheen = ctx.createRadialGradient(-u * 0.35, -u * 0.45, 0, -u * 0.2, -u * 0.25, u * 0.95);
    sheen.addColorStop(0, "rgba(255,255,255,0.13)");
    sheen.addColorStop(0.5, "rgba(255,255,255,0.02)");
    sheen.addColorStop(1, "rgba(255,255,255,0)");
    circle(ctx, R_WEDGE_OUT * u);
    ctx.fillStyle = sheen;
    ctx.fill();
    ctx.restore();

    this.drawBall(ctx, u);
    this.drawCap(ctx, u);
    this.drawLeds(ctx, u);
    this.drawPointer(ctx, u);
  }

  private drawBall(ctx: CanvasRenderingContext2D, u: number) {
    const r = this.ball.r * u;
    const x = u + Math.sin(this.ball.a) * r;
    const y = u - Math.cos(this.ball.a) * r;
    const br = u * 0.036;
    ctx.save();
    ctx.beginPath();
    ctx.arc(x + br * 0.3, y + br * 0.45, br, 0, TAU);
    ctx.fillStyle = "rgba(0,0,0,0.45)";
    ctx.fill();
    const g = ctx.createRadialGradient(x - br * 0.35, y - br * 0.4, br * 0.1, x, y, br);
    g.addColorStop(0, "#ffffff");
    g.addColorStop(0.6, "#d7dcec");
    g.addColorStop(1, "#7a829c");
    ctx.beginPath();
    ctx.arc(x, y, br, 0, TAU);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.restore();
  }

  private drawCap(ctx: CanvasRenderingContext2D, u: number) {
    ctx.save();
    ctx.translate(u, u);
    const g = ctx.createRadialGradient(-u * 0.03, -u * 0.04, 0, 0, 0, u * 0.12);
    g.addColorStop(0, "#f3f5ff");
    g.addColorStop(0.5, "#8d94b0");
    g.addColorStop(1, "#2a2e44");
    circle(ctx, u * 0.115);
    ctx.fillStyle = g;
    ctx.fill();
    circle(ctx, u * 0.115);
    ctx.strokeStyle = this.accent;
    ctx.globalAlpha = 0.85;
    ctx.lineWidth = Math.max(1.5, u * 0.012);
    ctx.stroke();
    ctx.restore();
  }

  private drawLeds(ctx: CanvasRenderingContext2D, u: number) {
    const settled = this.phase === "settled" && this.glowColor;
    const spinning = this.phase === "anticipation" || this.phase === "decel";
    const winCol = settled && this.glowColor ? SLOT_PALETTE[this.glowColor].glow : null;
    const dotR = u * 0.019;
    const reduced = this.reduced;
    ctx.save();
    ctx.translate(u, u);
    for (let i = 0; i < LED_COUNT; i++) {
      const a = (i / LED_COUNT) * TAU;
      const x = Math.sin(a) * R_LED * u;
      const y = -Math.cos(a) * R_LED * u;
      let b: number;
      let color = this.accent;
      if (winCol) {
        color = winCol;
        if (reduced) b = 0.9;
        else if (this.glowT < 1.2) b = Math.floor(this.glowT * 8) % 2 === 0 ? 1 : 0.18;
        else b = 0.55 + 0.45 * Math.sin(this.clock * 4 + (i % 2) * Math.PI);
      } else if (spinning && !reduced) {
        const period = LED_COUNT / 4;
        const d = mod(this.ledPhase - i, period);
        b = 0.14 + 0.86 * Math.exp(-d * 0.55);
      } else if (spinning) {
        b = 0.8;
      } else {
        b = reduced ? 0.3 : 0.22 + 0.14 * Math.sin(this.clock * 1.4 + i * 0.5);
      }
      ctx.globalAlpha = Math.max(0, Math.min(1, b)) * 0.3;
      ctx.beginPath();
      ctx.arc(x, y, dotR * 2.3, 0, TAU);
      ctx.fillStyle = color;
      ctx.fill();
      ctx.globalAlpha = 0.25 + 0.75 * Math.max(0, Math.min(1, b));
      ctx.beginPath();
      ctx.arc(x, y, dotR, 0, TAU);
      ctx.fillStyle = color;
      ctx.fill();
      ctx.globalAlpha = Math.max(0, Math.min(1, b)) * 0.8;
      ctx.beginPath();
      ctx.arc(x - dotR * 0.25, y - dotR * 0.3, dotR * 0.4, 0, TAU);
      ctx.fillStyle = "#ffffff";
      ctx.fill();
    }
    ctx.restore();
  }

  private drawPointer(ctx: CanvasRenderingContext2D, u: number) {
    ctx.save();
    ctx.translate(u, u - R_BEZEL * u + u * 0.02);
    // The wheel moves clockwise, pushing the tip to the right (anticlockwise rotate).
    ctx.rotate(-this.flapper.a);
    const w = u * 0.07;
    const len = u * 0.2;
    ctx.shadowColor = "rgba(0,0,0,0.55)";
    ctx.shadowBlur = u * 0.03;
    ctx.shadowOffsetY = u * 0.015;
    ctx.beginPath();
    ctx.moveTo(-w, 0);
    ctx.quadraticCurveTo(-w * 1.05, len * 0.55, 0, len);
    ctx.quadraticCurveTo(w * 1.05, len * 0.55, w, 0);
    ctx.closePath();
    const g = ctx.createLinearGradient(-w, 0, w, 0);
    g.addColorStop(0, this.accent);
    g.addColorStop(0.5, "#ffffff");
    g.addColorStop(1, this.accent);
    ctx.fillStyle = this.accent;
    ctx.fill();
    ctx.shadowColor = "transparent";
    ctx.globalAlpha = 0.5;
    ctx.fillStyle = g;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = "rgba(0,0,0,0.45)";
    ctx.lineWidth = 1.2;
    ctx.stroke();
    // pivot
    ctx.beginPath();
    ctx.arc(0, u * 0.005, u * 0.035, 0, TAU);
    const pg = ctx.createRadialGradient(-u * 0.01, -u * 0.01, 0, 0, 0, u * 0.04);
    pg.addColorStop(0, "#ffffff");
    pg.addColorStop(1, "#555c78");
    ctx.fillStyle = pg;
    ctx.fill();
    ctx.restore();
  }
}
