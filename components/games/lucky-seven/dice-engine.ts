// Imperative three.js engine for the Lucky Seven dice pair. ONE scene is built
// per mount; React only talks to it through roll() / reveal() / cancel().
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import {
  MATERIAL_FACE_ORDER,
  buildBounceSchedule,
  bounceHeightAt,
  faceUpQuaternion,
  planSpin,
  spinQuaternion,
  supportHeight,
  type BounceSchedule,
  type SpinPlan,
} from "./dice-math";

// ─── Look (edit here when the theme changes) ──────────────────────────────────
const BODY_LIGHT = "#d11c40";
const BODY_DARK = "#8a0c26";
const PIP_COLOR = "#fff7f0";
const RIM_LIGHT_COLOR = 0xff5a7a;
const FLOOR_GLOW_RGB = "43, 140, 255"; // matches the bp-accent theme colour

// ─── Geometry / timing ────────────────────────────────────────────────────────
const SIZE = 1;
const HALF = SIZE / 2;
const RADIUS = 0.12;
const REST_X: readonly [number, number] = [-0.95, 0.95];
const HOVER_X: readonly [number, number] = [-0.6, 0.6];
const HOVER_Z = 0.15;
const HOVER_LIFT = 1.15;
const GRAVITY = 14;
/** Minimum time the dice tumble before the result is allowed to land. */
export const MIN_ANTICIPATION_MS = 1100;
const REDUCED_MIN_MS = 350;
const LIFT_SECONDS = 0.35;

export type DiceValues = [number, number];

export interface DiceEngineOptions {
  initial: DiceValues;
  onSettled: () => void;
  onContextLost: () => void;
}

export interface DiceEngine {
  /** Begin the anticipation tumble. */
  roll(): void;
  /** Supply the server's faces; the throw starts once the minimum duration has elapsed. */
  reveal(dice: DiceValues): void;
  /** Abort a pending roll (request failed): dice ease back down to their last faces. */
  cancel(): void;
  dispose(): void;
}

type Phase = "idle" | "anticipate" | "reveal" | "return" | "pop";

interface Reveal {
  x0: number;
  z0: number;
  xf: number;
  zf: number;
  q0: THREE.Quaternion;
  tilted: THREE.Quaternion;
  target: THREE.Quaternion;
  plan: SpinPlan;
  wobbleAxis: THREE.Vector3;
  wobble: number;
  sched: BounceSchedule;
  tb: number;
  tLand: number;
  tEnd: number;
}

interface Die {
  mesh: THREE.Mesh;
  mirror: THREE.Mesh;
  restX: number;
  restZ: number;
  x: number;
  z: number;
  off: number;
  q: THREE.Quaternion;
  omega: THREE.Vector3;
  rv: Reveal | null;
  ret: { x0: number; z0: number; off0: number; q0: THREE.Quaternion; target: THREE.Quaternion } | null;
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const smooth = (v: number) => {
  const c = clamp01(v);
  return c * c * (3 - 2 * c);
};
const easeInOutSine = (v: number) => -(Math.cos(Math.PI * clamp01(v)) - 1) / 2;
const easeOutBack = (v: number) => {
  const c = clamp01(v) - 1;
  return 1 + 2.2 * c * c * c + 1.2 * c * c;
};
const rand = (a: number, b: number) => a + Math.random() * (b - a);

function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function drawFaceTexture(value: number, size: number): HTMLCanvasElement {
  const cv = document.createElement("canvas");
  cv.width = size;
  cv.height = size;
  const ctx = cv.getContext("2d");
  if (!ctx) return cv;

  const bg = ctx.createLinearGradient(0, 0, size, size);
  bg.addColorStop(0, BODY_LIGHT);
  bg.addColorStop(1, BODY_DARK);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);

  const sheen = ctx.createRadialGradient(size * 0.3, size * 0.25, 4, size * 0.4, size * 0.4, size * 0.8);
  sheen.addColorStop(0, "rgba(255,255,255,0.18)");
  sheen.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, size, size);

  const lo = 0.27;
  const mid = 0.5;
  const hi = 0.73;
  const layouts: Record<number, [number, number][]> = {
    1: [[mid, mid]],
    2: [[lo, lo], [hi, hi]],
    3: [[lo, lo], [mid, mid], [hi, hi]],
    4: [[lo, lo], [hi, lo], [lo, hi], [hi, hi]],
    5: [[lo, lo], [hi, lo], [mid, mid], [lo, hi], [hi, hi]],
    6: [[lo, lo], [hi, lo], [lo, mid], [hi, mid], [lo, hi], [hi, hi]],
  };
  const r = (value === 1 ? 0.14 : 0.092) * size;
  for (const [px, py] of layouts[value] ?? []) {
    const x = px * size;
    const y = py * size;
    // engraved socket
    ctx.fillStyle = "rgba(0,0,0,0.38)";
    ctx.beginPath();
    ctx.arc(x, y + r * 0.08, r * 1.1, 0, Math.PI * 2);
    ctx.fill();
    const g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r);
    g.addColorStop(0, "#ffffff");
    g.addColorStop(1, PIP_COLOR);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  return cv;
}

function drawFloorTexture(): HTMLCanvasElement {
  const s = 256;
  const cv = document.createElement("canvas");
  cv.width = s;
  cv.height = s;
  const ctx = cv.getContext("2d");
  if (ctx) {
    const g = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    g.addColorStop(0, "rgba(20,6,12,0.62)");
    g.addColorStop(0.55, `rgba(${FLOOR_GLOW_RGB}, 0.07)`);
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
  }
  return cv;
}

export function createDiceEngine(mount: HTMLElement, opts: DiceEngineOptions): DiceEngine {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const canvasEl = renderer.domElement;
  canvasEl.style.display = "block";
  canvasEl.style.width = "100%";
  canvasEl.style.height = "100%";
  mount.appendChild(canvasEl);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 60);
  const camDir = new THREE.Vector3(0, 0.5, 1).normalize();
  const camTarget = new THREE.Vector3(0, 0.55, 0);

  // Environment for glossy reflections on the clearcoat
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const envRT = pmrem.fromScene(room, 0.04);
  scene.environment = envRT.texture;
  scene.environmentIntensity = 0.5;
  room.dispose();
  pmrem.dispose();

  // Lights: key (shadow caster), cool fill, rose rim
  scene.add(new THREE.HemisphereLight(0xffffff, 0x2a0a14, 0.55));
  const key = new THREE.DirectionalLight(0xffffff, 2.3);
  key.position.set(3, 7, 4);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.camera.near = 1;
  key.shadow.camera.far = 20;
  key.shadow.camera.left = -4;
  key.shadow.camera.right = 4;
  key.shadow.camera.top = 4;
  key.shadow.camera.bottom = -4;
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.02;
  scene.add(key);
  const fill = new THREE.DirectionalLight(0x9db4ff, 0.7);
  fill.position.set(-5, 3, 2);
  scene.add(fill);
  const rim = new THREE.DirectionalLight(RIM_LIGHT_COLOR, 1.6);
  rim.position.set(0, 4, -6);
  scene.add(rim);

  // Floor: soft contact shadow + faint dark glow disc; reflections sit below it
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 14),
    new THREE.ShadowMaterial({ opacity: 0.5 })
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.receiveShadow = true;
  shadowPlane.renderOrder = 3;
  scene.add(shadowPlane);

  const floorTex = new THREE.CanvasTexture(drawFloorTexture());
  floorTex.colorSpace = THREE.SRGBColorSpace;
  const floorDisc = new THREE.Mesh(
    new THREE.CircleGeometry(3.4, 64),
    new THREE.MeshBasicMaterial({ map: floorTex, transparent: true, depthWrite: false })
  );
  floorDisc.rotation.x = -Math.PI / 2;
  floorDisc.position.y = 0.001;
  floorDisc.renderOrder = 2;
  scene.add(floorDisc);

  // Dice assets
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const textures = MATERIAL_FACE_ORDER.map((v) => {
    const t = new THREE.CanvasTexture(drawFaceTexture(v, 256));
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = maxAniso;
    return t;
  });
  const materials = textures.map(
    (map) =>
      new THREE.MeshPhysicalMaterial({
        map,
        roughness: 0.35,
        metalness: 0.05,
        clearcoat: 1,
        clearcoatRoughness: 0.12,
      })
  );
  const mirrorMaterials = textures.map(
    (map) =>
      new THREE.MeshStandardMaterial({
        map,
        roughness: 0.4,
        transparent: true,
        opacity: 0.2,
        depthWrite: false,
      })
  );
  const geometry = new RoundedBoxGeometry(SIZE, SIZE, SIZE, 5, RADIUS);

  const mirrorGroup = new THREE.Group();
  mirrorGroup.scale.y = -1;
  scene.add(mirrorGroup);

  const dice: Die[] = [0, 1].map((i) => {
    const mesh = new THREE.Mesh(geometry, materials);
    mesh.castShadow = true;
    const mirror = new THREE.Mesh(geometry, mirrorMaterials);
    mirror.renderOrder = 1;
    scene.add(mesh);
    mirrorGroup.add(mirror);
    const q = faceUpQuaternion(opts.initial[i], i === 0 ? 0.35 : -0.3);
    return {
      mesh,
      mirror,
      restX: REST_X[i],
      restZ: i === 0 ? -0.1 : 0.12,
      x: REST_X[i],
      z: i === 0 ? -0.1 : 0.12,
      off: 0,
      q,
      omega: new THREE.Vector3(),
      rv: null,
      ret: null,
    };
  });

  // ─── State ────────────────────────────────────────────────────────────────
  let phase: Phase = "idle";
  let phaseStart = 0;
  let pending: DiceValues | null = null;
  let shown: DiceValues = [...opts.initial] as DiceValues;
  let reducedRun = false;
  let dirty = true;
  let raf = 0;
  let last = performance.now();
  let disposed = false;
  let rollClock = 0;
  let revealClock = 0;
  let wantSettledFire = false;

  const tmpQ = new THREE.Quaternion();
  const tmpAxis = new THREE.Vector3();

  function layout() {
    const w = mount.clientWidth;
    const h = mount.clientHeight;
    if (w < 2 || h < 2) return;
    renderer.setSize(w, h, false);
    const aspect = w / h;
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    const dist = Math.max(6.6, 6.7 / aspect);
    camera.position.copy(camTarget).addScaledVector(camDir, dist);
    camera.lookAt(camTarget);
    dirty = true;
  }

  function apply() {
    for (const d of dice) {
      const y = supportHeight(d.q, HALF, RADIUS) + d.off;
      d.mesh.position.set(d.x, y, d.z);
      d.mesh.quaternion.copy(d.q);
      d.mirror.position.copy(d.mesh.position);
      d.mirror.quaternion.copy(d.q);
    }
  }

  function snapToRest(values: DiceValues) {
    dice.forEach((d, i) => {
      d.x = d.restX;
      d.z = d.restZ;
      d.off = 0;
      d.q.copy(faceUpQuaternion(values[i], i === 0 ? 0.35 : -0.3));
      d.mesh.scale.setScalar(1);
      d.mirror.scale.setScalar(1);
    });
  }

  function beginReveal(now: number, values: DiceValues) {
    phase = "reveal";
    phaseStart = now;
    revealClock = now;
    dice.forEach((d, i) => {
      const target = faceUpQuaternion(values[i], rand(0, Math.PI * 2));
      tmpAxis.set(rand(-1, 1), 0, rand(-1, 1)).normalize();
      const tilted = new THREE.Quaternion()
        .setFromAxisAngle(tmpAxis, rand(0.3, 0.55))
        .multiply(target);
      const q0 = d.q.clone();
      const sched = buildBounceSchedule(d.off, rand(1.7, 2.6), GRAVITY, rand(0.44, 0.54), 0.55);
      const tLand = sched.total;
      const tb = tLand * 0.6;
      const omegaMag = Math.max(d.omega.length(), 8);
      const plan = planSpin(q0, tilted, (omegaMag * tb) / 3, new THREE.Vector3(1, 0.3, 0.2));
      d.rv = {
        x0: d.x,
        z0: d.z,
        xf: d.restX + rand(-0.1, 0.1),
        zf: (i === 0 ? -0.2 : 0.2) + rand(-0.12, 0.12),
        q0,
        tilted,
        target,
        plan,
        wobbleAxis: new THREE.Vector3(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize(),
        wobble: rand(0.5, 0.9),
        sched,
        tb,
        tLand,
        tEnd: tLand + 0.2,
      };
    });
  }

  function finish() {
    phase = "idle";
    dice.forEach((d) => {
      d.rv = null;
      d.ret = null;
      d.off = 0;
    });
    dirty = true;
    if (wantSettledFire) {
      wantSettledFire = false;
      opts.onSettled();
    }
  }

  function step(now: number) {
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;

    if (phase === "anticipate") {
      const a = (now - phaseStart) / 1000;
      if (reducedRun) {
        if (pending && now - rollClock >= REDUCED_MIN_MS) {
          const values = pending;
          pending = null;
          shown = values;
          snapToRest(values);
          phase = "pop";
          phaseStart = now;
          if (typeof canvasEl.animate === "function") {
            canvasEl.animate([{ opacity: 0.3 }, { opacity: 1 }], { duration: 260, easing: "ease-out" });
          }
        }
      } else {
        const L = smooth(a / LIFT_SECONDS);
        dice.forEach((d, i) => {
          d.x = d.restX + (HOVER_X[i] - d.restX) * L + Math.sin(a * 23 + i * 2.1) * 0.035 * L;
          d.z = d.restZ + (HOVER_Z - d.restZ) * L + Math.cos(a * 19 + i * 1.3) * 0.035 * L;
          d.off = L * HOVER_LIFT + L * 0.12 * Math.sin(a * 9 + i * 1.7);
          // ω ramps in with the lift; axis wanders slowly so the tumble is not a plain spin
          const speed = 11 + 3 * Math.sin(a * 2.3 + i);
          d.omega.set(
            Math.sin(a * 1.7 + i * 2.2),
            0.8 + 0.3 * Math.cos(a * 1.3 + i),
            Math.cos(a * 2.1 + i * 1.1)
          ).normalize().multiplyScalar(speed * L);
          if (d.omega.lengthSq() > 1e-8) {
            tmpAxis.copy(d.omega).normalize();
            tmpQ.setFromAxisAngle(tmpAxis, d.omega.length() * dt);
            d.q.premultiply(tmpQ);
          }
        });
        if (pending && now - rollClock >= MIN_ANTICIPATION_MS) {
          const values = pending;
          pending = null;
          shown = values;
          beginReveal(now, values);
        }
      }
    } else if (phase === "reveal") {
      const t = (now - revealClock) / 1000;
      let allDone = true;
      for (const d of dice) {
        const rv = d.rv;
        if (!rv) continue;
        const sx = clamp01(t / rv.tLand);
        const ease = 1 - (1 - sx) * (1 - sx);
        d.x = rv.x0 + (rv.xf - rv.x0) * ease;
        d.z = rv.z0 + (rv.zf - rv.z0) * ease;
        d.off = bounceHeightAt(rv.sched, t);
        if (t < rv.tb) {
          const p = clamp01(t / rv.tb);
          const pe = 1 - (1 - p) * (1 - p) * (1 - p);
          spinQuaternion(rv.q0, rv.plan, rv.wobbleAxis, rv.wobble, pe, d.q);
        } else {
          const s = clamp01((t - rv.tb) / (rv.tEnd - rv.tb));
          d.q.slerpQuaternions(rv.tilted, rv.target, easeInOutSine(s));
        }
        if (t < rv.tEnd + 0.1) allDone = false;
        else {
          d.q.copy(rv.target);
          d.x = rv.xf;
          d.z = rv.zf;
          d.off = 0;
        }
      }
      if (allDone) finish();
    } else if (phase === "return") {
      const s = clamp01((now - phaseStart) / 450);
      const e = easeInOutSine(s);
      for (const d of dice) {
        const r = d.ret;
        if (!r) continue;
        d.x = r.x0 + (d.restX - r.x0) * e;
        d.z = r.z0 + (d.restZ - r.z0) * e;
        d.off = r.off0 * (1 - e);
        d.q.slerpQuaternions(r.q0, r.target, e);
      }
      if (s >= 1) finish();
    } else if (phase === "pop") {
      const s = clamp01((now - phaseStart) / 260);
      const sc = 0.88 + 0.12 * easeOutBack(s);
      for (const d of dice) {
        d.mesh.scale.setScalar(sc);
        d.mirror.scale.setScalar(sc);
      }
      if (s >= 1) {
        for (const d of dice) {
          d.mesh.scale.setScalar(1);
          d.mirror.scale.setScalar(1);
        }
        finish();
      }
    }
  }

  function loop(now: number) {
    if (disposed) return;
    raf = requestAnimationFrame(loop);
    step(now);
    if (phase !== "idle" || dirty) {
      apply();
      renderer.render(scene, camera);
      dirty = false;
    }
  }

  const ro = new ResizeObserver(layout);
  ro.observe(mount);
  layout();
  apply();

  const onLost = (e: Event) => {
    e.preventDefault();
    opts.onContextLost();
  };
  canvasEl.addEventListener("webglcontextlost", onLost);

  last = performance.now();
  raf = requestAnimationFrame(loop);

  return {
    roll() {
      if (disposed) return;
      const now = performance.now();
      reducedRun = prefersReducedMotion();
      pending = null;
      rollClock = now;
      phaseStart = now;
      wantSettledFire = true;
      if (phase === "pop") dice.forEach((d) => { d.mesh.scale.setScalar(1); d.mirror.scale.setScalar(1); });
      phase = "anticipate";
    },
    reveal(values) {
      if (disposed) return;
      if (phase === "idle") {
        // reveal without a preceding roll(): treat the minimum as already served
        const now = performance.now();
        reducedRun = prefersReducedMotion();
        rollClock = now - MIN_ANTICIPATION_MS;
        phaseStart = now - LIFT_SECONDS * 1000;
        wantSettledFire = true;
        phase = "anticipate";
      }
      pending = [values[0], values[1]];
    },
    cancel() {
      if (disposed || phase !== "anticipate") return;
      pending = null;
      wantSettledFire = false;
      phase = "return";
      phaseStart = performance.now();
      dice.forEach((d, i) => {
        d.ret = {
          x0: d.x,
          z0: d.z,
          off0: d.off,
          q0: d.q.clone(),
          target: faceUpQuaternion(shown[i], i === 0 ? 0.35 : -0.3),
        };
      });
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      cancelAnimationFrame(raf);
      ro.disconnect();
      canvasEl.removeEventListener("webglcontextlost", onLost);
      geometry.dispose();
      materials.forEach((m) => m.dispose());
      mirrorMaterials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
      floorTex.dispose();
      floorDisc.geometry.dispose();
      (floorDisc.material as THREE.Material).dispose();
      shadowPlane.geometry.dispose();
      (shadowPlane.material as THREE.Material).dispose();
      envRT.dispose();
      key.shadow.map?.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      if (canvasEl.parentElement === mount) mount.removeChild(canvasEl);
    },
  };
}
