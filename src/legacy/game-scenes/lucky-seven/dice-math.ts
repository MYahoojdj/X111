// Pure orientation / bounce maths for the Lucky Seven dice. No scene state in
// here so it can be unit-checked in isolation.
import * as THREE from "three";

/** Local-space outward normal of the face that carries each pip value. */
export const FACE_NORMALS: Record<number, readonly [number, number, number]> = {
  1: [0, 1, 0],
  6: [0, -1, 0],
  3: [1, 0, 0],
  4: [-1, 0, 0],
  2: [0, 0, 1],
  5: [0, 0, -1],
};

/** BoxGeometry material-group order is +x, -x, +y, -y, +z, -z. Opposites sum to 7. */
export const MATERIAL_FACE_ORDER = [3, 4, 1, 6, 2, 5] as const;

const UP = new THREE.Vector3(0, 1, 0);
const AXIS_Y = new THREE.Vector3(0, 1, 0);
const _n = new THREE.Vector3();
const _m4 = new THREE.Matrix4();
const _qa = new THREE.Quaternion();
const _qb = new THREE.Quaternion();

/** Orientation that leaves `value` facing straight up, spun `yaw` radians about world Y. */
export function faceUpQuaternion(
  value: number,
  yaw = 0,
  out: THREE.Quaternion = new THREE.Quaternion()
): THREE.Quaternion {
  const n = FACE_NORMALS[value] ?? FACE_NORMALS[1];
  _n.set(n[0], n[1], n[2]);
  out.setFromUnitVectors(_n, UP);
  _qa.setFromAxisAngle(AXIS_Y, yaw);
  return out.premultiply(_qa);
}

/** Which pip value currently faces up for orientation q. */
export function topFace(q: THREE.Quaternion): number {
  let best = 1;
  let bestY = -2;
  for (const key of Object.keys(FACE_NORMALS)) {
    const v = Number(key);
    const n = FACE_NORMALS[v];
    _n.set(n[0], n[1], n[2]).applyQuaternion(q);
    if (_n.y > bestY) {
      bestY = _n.y;
      best = v;
    }
  }
  return best;
}

/** Height of the die centre above the floor when resting on its lowest corner/edge/face. */
export function supportHeight(q: THREE.Quaternion, half: number, radius: number): number {
  const e = _m4.makeRotationFromQuaternion(q).elements;
  const s = Math.abs(e[1]) + Math.abs(e[5]) + Math.abs(e[9]);
  return (half - radius) * s + radius;
}

export interface BounceSegment {
  t0: number;
  t1: number;
  y0: number;
  v0: number;
}

export interface BounceSchedule {
  segments: BounceSegment[];
  total: number;
  rebounds: number;
  g: number;
}

/**
 * Ballistic throw from `h0` above the floor with upward speed `v0`, then
 * rebounds with restitution `e` until the rebound speed drops below `minV`.
 */
export function buildBounceSchedule(
  h0: number,
  v0: number,
  g: number,
  e: number,
  minV: number
): BounceSchedule {
  const segments: BounceSegment[] = [];
  let t = 0;
  let y = Math.max(0, h0);
  let v = v0;
  let rebounds = 0;
  for (let i = 0; i < 10; i++) {
    const vi = Math.sqrt(v * v + 2 * g * y);
    const tf = (v + vi) / g;
    segments.push({ t0: t, t1: t + tf, y0: y, v0: v });
    t += tf;
    y = 0;
    v = vi * e;
    if (v < minV) break;
    rebounds++;
  }
  return { segments, total: t, rebounds, g };
}

/** Height above resting support at time t. */
export function bounceHeightAt(s: BounceSchedule, t: number): number {
  if (t <= 0) return s.segments[0].y0;
  if (t >= s.total) return 0;
  for (const seg of s.segments) {
    if (t < seg.t1) {
      const tau = t - seg.t0;
      return Math.max(0, seg.y0 + seg.v0 * tau - 0.5 * s.g * tau * tau);
    }
  }
  return 0;
}

export interface SpinPlan {
  axis: THREE.Vector3;
  total: number;
}

/**
 * Plan a spin about a fixed (local) axis that starts at q0 and ends exactly on
 * `qEnd`. The angle is the shortest relative rotation plus whole extra turns
 * (never negative), so the motion only ever winds forward and decelerates.
 */
export function planSpin(
  q0: THREE.Quaternion,
  qEnd: THREE.Quaternion,
  desiredAngle: number,
  fallbackAxis: THREE.Vector3
): SpinPlan {
  const rel = _qb.copy(q0).invert().multiply(qEnd);
  if (rel.w < 0) rel.set(-rel.x, -rel.y, -rel.z, -rel.w);
  const w = Math.min(1, rel.w);
  const alpha = 2 * Math.acos(w);
  const s = Math.sqrt(Math.max(0, 1 - w * w));
  const axis = new THREE.Vector3();
  if (s < 1e-4) axis.copy(fallbackAxis).normalize();
  else axis.set(rel.x / s, rel.y / s, rel.z / s);
  const turns = Math.max(0, Math.round((desiredAngle - alpha) / (Math.PI * 2)));
  let total = alpha + turns * Math.PI * 2;
  if (total < 1.5) total += Math.PI * 2;
  return { axis, total };
}

/** q0 * R(axis, total * p) * R(wobbleAxis, wobble * sin(pi p)); p in [0,1]. Ends exactly on the planned target. */
export function spinQuaternion(
  q0: THREE.Quaternion,
  plan: SpinPlan,
  wobbleAxis: THREE.Vector3,
  wobble: number,
  p: number,
  out: THREE.Quaternion
): THREE.Quaternion {
  out.copy(q0);
  _qa.setFromAxisAngle(plan.axis, plan.total * p);
  out.multiply(_qa);
  if (wobble !== 0 && p > 0 && p < 1) {
    _qa.setFromAxisAngle(wobbleAxis, wobble * Math.sin(Math.PI * p));
    out.multiply(_qa);
  }
  return out;
}
