import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

export type TowerQuality = "low" | "high";
export type BlockPalette = "green" | "red" | "yellow" | "blue" | "charcoal";
export const BLOCK_PALETTES: Record<BlockPalette, number> = {
  green: 0x40a95b, red: 0xdb4a37, yellow: 0xf0b824, blue: 0x3e92cb, charcoal: 0x394655,
};
export const BLOCK_METRICS = Object.freeze({
  width: 1, height: 0.78, depth: 0.7,
  footprint: { x: 1, z: 0.7 }, attachPoint: { x: 0, y: 0.47, z: 0 }, centreOfMass: { x: 0, y: 0, z: 0 },
});

type SharedAssets = {
  body: THREE.BufferGeometry; lowBody: THREE.BufferGeometry; rim: THREE.BufferGeometry;
  panel: THREE.BufferGeometry; bolt: THREE.BufferGeometry; eye: THREE.BufferGeometry;
  shadowGeometry: THREE.BufferGeometry; textures: THREE.Texture[];
  palettes: Record<BlockPalette, THREE.MeshStandardMaterial>;
  gold: THREE.MeshStandardMaterial; amber: THREE.MeshStandardMaterial; steel: THREE.MeshStandardMaterial;
  charcoal: THREE.MeshStandardMaterial; hazard: THREE.MeshStandardMaterial; concrete: THREE.MeshStandardMaterial;
  shadow: THREE.MeshBasicMaterial;
};
let shared: SharedAssets | null = null;
let textureLoad: Promise<void> | null = null;

function hazardTexture() {
  const data = new Uint8Array(64 * 64 * 4);
  for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
    const color = (x + y) % 32 < 16 ? [246, 197, 46] : [39, 52, 66];
    data.set([...color, 255], (y * 64 + x) * 4);
  }
  const texture = new THREE.DataTexture(data, 64, 64);
  texture.colorSpace = THREE.SRGBColorSpace; texture.needsUpdate = true;
  return texture;
}
function shadowTexture() {
  const data = new Uint8Array(32 * 32 * 4);
  for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) {
    const radius = Math.hypot((x - 15.5) / 16, (y - 15.5) / 16);
    data.set([55, 38, 19, Math.round(Math.max(0, 1 - radius) ** 1.7 * 95)], (y * 32 + x) * 4);
  }
  const texture = new THREE.DataTexture(data, 32, 32);
  texture.needsUpdate = true; return texture;
}
function getShared(): SharedAssets {
  if (shared) return shared;
  const material = (color: number, roughness = 0.5, metalness = 0.22) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
  const stripes = hazardTexture(), shadowMap = shadowTexture();
  shared = {
    body: new RoundedBoxGeometry(1, 0.78, 0.7, 3, 0.045),
    lowBody: new RoundedBoxGeometry(1, 0.78, 0.7, 1, 0.035),
    rim: new RoundedBoxGeometry(0.78, 0.58, 0.035, 2, 0.026),
    panel: new RoundedBoxGeometry(0.69, 0.49, 0.025, 2, 0.024),
    bolt: new THREE.CylinderGeometry(0.041, 0.045, 0.022, 12),
    eye: new THREE.TorusGeometry(0.054, 0.013, 6, 16),
    shadowGeometry: new THREE.PlaneGeometry(1.25, 0.94), textures: [stripes, shadowMap],
    palettes: Object.fromEntries(Object.entries(BLOCK_PALETTES).map(([name, color]) => [name, material(color)])) as Record<BlockPalette, THREE.MeshStandardMaterial>,
    gold: new THREE.MeshStandardMaterial({ color: 0xffe27a, roughness: 0.38, metalness: 0.24, emissive: 0xffbc26, emissiveIntensity: 0.12 }),
    amber: material(0xc1841e, 0.4, 0.3), steel: material(0xe3edf0, 0.28, 0.48),
    charcoal: material(0x344452), hazard: new THREE.MeshStandardMaterial({ map: stripes, roughness: 0.55, metalness: 0.12 }),
    concrete: material(0x9da9ad, 0.85, 0.02),
    shadow: new THREE.MeshBasicMaterial({ map: shadowMap, transparent: true, depthWrite: false, toneMapped: false }),
  };
  return shared;
}

/** Load once before showing the finished model. Reuses maps across every block. */
export function loadTowerModelTextures(loader = new THREE.TextureLoader(), base = "/games/tower-crash"): Promise<void> {
  if (textureLoad) return textureLoad;
  const owner = getShared();
  textureLoad = Promise.all([loader.loadAsync(`${base}/brushed-metal.webp`), loader.loadAsync(`${base}/gold-panel.webp`)]).then(([metal, gold]) => {
    if (shared !== owner) { metal.dispose(); gold.dispose(); return; }
    metal.colorSpace = gold.colorSpace = THREE.SRGBColorSpace;
    owner.textures.push(metal, gold);
    for (const frame of Object.values(owner.palettes)) { frame.map = metal; frame.needsUpdate = true; }
    owner.gold.map = gold; owner.gold.color.setHex(0xffffff); owner.gold.needsUpdate = true;
  }).catch((error: unknown) => { if (shared === owner) textureLoad = null; throw error; });
  return textureLoad;
}
function mesh(geometry: THREE.BufferGeometry, material: THREE.Material, position: [number, number, number]) {
  const value = new THREE.Mesh(geometry, material); value.position.set(...position);
  value.castShadow = true; value.receiveShadow = true; return value;
}
export function createTowerBlock(palette: BlockPalette, quality: TowerQuality = "high") {
  const s = getShared(), group = new THREE.Group(); group.name = `tower-block-${palette}`;
  const body = mesh(quality === "high" ? s.body : s.lowBody, s.palettes[palette], [0, 0, 0]);
  body.name = "solid-bevelled-body"; group.add(body);
  group.add(mesh(s.rim, s.amber, [0, 0, 0.352]));
  const panel = mesh(s.panel, s.gold, [0, 0, 0.376]); panel.name = "gold-inset-panel"; group.add(panel);
  if (quality === "high") {
    const bolts = new THREE.InstancedMesh(s.bolt, s.steel, 4), matrix = new THREE.Matrix4();
    bolts.name = "corner-bolts";
    const rotation = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0));
    [[-0.42, 0.31], [0.42, 0.31], [-0.42, -0.31], [0.42, -0.31]].forEach(([x, y], i) => {
      matrix.compose(new THREE.Vector3(x, y, 0.357), rotation, new THREE.Vector3(1, 1, 1)); bolts.setMatrixAt(i, matrix);
    });
    bolts.instanceMatrix.needsUpdate = true; bolts.castShadow = true; group.add(bolts);
  }
  const eye = mesh(s.eye, s.steel, [0, 0.42, 0]); eye.name = "lifting-eye"; eye.visible = false; group.add(eye);
  group.userData.setSuspended = (suspended: boolean) => { eye.visible = suspended; };
  const shadow = mesh(s.shadowGeometry, s.shadow, [0, -0.394, 0]);
  shadow.rotation.x = -Math.PI / 2; shadow.castShadow = false; shadow.name = "contact-shadow"; group.add(shadow);
  group.userData.metrics = BLOCK_METRICS; return group;
}
export function createCraneAssembly() {
  const s = getShared(), root = new THREE.Group(); root.name = "crane-assembly";
  root.add(mesh(new THREE.CylinderGeometry(0.018, 0.018, 1.3, 8), s.charcoal, [0, 0.95, 0]));
  const pulley = mesh(new RoundedBoxGeometry(0.44, 0.34, 0.28, 2, 0.04), s.hazard, [0, 0.12, 0]);
  pulley.name = "striped-pulley"; root.add(pulley);
  const hinge = mesh(new THREE.CylinderGeometry(0.079, 0.079, 0.32, 16), s.steel, [0, -0.09, 0]);
  hinge.rotation.x = Math.PI / 2; root.add(hinge);
  const hookPivot = new THREE.Group(); hookPivot.name = "hook-pivot"; hookPivot.position.y = -0.18;
  hookPivot.add(mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.2, 8), s.steel, [0, -0.1, 0]));
  const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, -0.18, 0), new THREE.Vector3(0, -0.37, 0), new THREE.Vector3(0.10, -0.43, 0), new THREE.Vector3(0.19, -0.32, 0)]);
  hookPivot.add(mesh(new THREE.TubeGeometry(curve, 24, 0.034, 8, false), s.steel, [0, 0, 0])); root.add(hookPivot);
  root.userData.hookPivot = hookPivot;
  root.userData.attachPoint = { x: 0.10, y: -0.61, z: 0 };
  root.userData.setRelease = (released: boolean | number) => {
    const t = typeof released === "boolean" ? Number(released) : THREE.MathUtils.clamp(released, 0, 1);
    hookPivot.rotation.z = t * 0.75; hookPivot.position.y = -0.18 + t * 0.12;
  };
  return root;
}
export function createFoundation() {
  const s = getShared(), group = new THREE.Group(); group.name = "tower-foundation";
  group.add(mesh(new RoundedBoxGeometry(1.8, 0.22, 1.22, 2, 0.04), s.concrete, [0, 0, 0]));
  group.add(mesh(new RoundedBoxGeometry(1.48, 0.08, 0.94, 2, 0.025), s.steel, [0, 0.15, 0]));
  for (const [x, y, z, w, d] of [[0, .2, .5, 1.68, .07], [0, .2, -.5, 1.68, .07], [-.8, .2, 0, .07, .95], [.8, .2, 0, .07, .95]]) {
    group.add(mesh(new RoundedBoxGeometry(w, .07, d, 1, .012), s.hazard, [x, y, z]));
  }
  return group;
}
export function createForegroundProps(quality: TowerQuality = "high") {
  const s = getShared(), root = new THREE.Group(); root.name = "yard-props";
  const orange = new THREE.MeshStandardMaterial({ color: 0xea6b2d, roughness: .65 });
  const white = new THREE.MeshStandardMaterial({ color: 0xf3f1df, roughness: .65 });
  const wood = new THREE.MeshStandardMaterial({ color: 0x9c672e, roughness: .85 });
  for (const x of [-1.45, 1.5]) {
    const cone = new THREE.Group();
    cone.add(mesh(new THREE.CylinderGeometry(.025, .14, .38, quality === "high" ? 16 : 8), orange, [0, .19, 0]));
    cone.add(mesh(new THREE.CylinderGeometry(.078, .103, .08, 12), white, [0, .2, 0]));
    cone.add(mesh(new RoundedBoxGeometry(.32, .04, .32, 1, .014), orange, [0, .02, 0]));
    cone.position.set(x, 0, .35); root.add(cone);
  }
  for (let i = 0; i < 3; i++) root.add(mesh(new THREE.BoxGeometry(.65, .07, .14), wood, [-1.45, .06 + i * .09, -.45]));
  root.add(mesh(new THREE.BoxGeometry(.9, .1, .08), s.hazard, [1.35, .48, -.45]));
  for (const x of [.98, 1.72]) root.add(mesh(new THREE.BoxGeometry(.07, .66, .07), s.charcoal, [x, .25, -.45]));
  return root;
}

/** Dispose each removed root, then dispose shared assets once all model roots are gone. */
export function disposeTowerObject(root: THREE.Object3D) {
  const s = shared;
  const protectedResources = new Set<unknown>();
  if (s) for (const value of Object.values(s)) {
    if (Array.isArray(value)) value.forEach((item) => protectedResources.add(item));
    else if (value instanceof THREE.Material || value instanceof THREE.BufferGeometry) protectedResources.add(value);
    else if (value && typeof value === "object") Object.values(value).forEach((item) => protectedResources.add(item));
  }
  const disposed = new Set<unknown>();
  root.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    const resources = [object.geometry, ...(Array.isArray(object.material) ? object.material : [object.material])];
    for (const resource of resources) if (!protectedResources.has(resource) && !disposed.has(resource)) { resource.dispose(); disposed.add(resource); }
  });
  root.removeFromParent();
}
export function disposeTowerModelAssets() {
  if (!shared) return;
  const values: unknown[] = [];
  for (const value of Object.values(shared)) {
    if (Array.isArray(value)) values.push(...value);
    else if (value instanceof THREE.Material || value instanceof THREE.BufferGeometry) values.push(value);
    else values.push(...Object.values(value));
  }
  for (const value of new Set(values)) (value as { dispose?: () => void }).dispose?.();
  shared = null; textureLoad = null;
}
