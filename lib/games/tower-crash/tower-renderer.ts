import * as THREE from "three";

export type BackgroundLayerName = "clouds" | "city" | "hills" | "yard";
const SPECS = {
  city: { path: "/games/tower-crash/city.webp", depth: -7, parallax: .045, bottom: .25, aspect: 2048 / 768 },
  hills: { path: "/games/tower-crash/hills.webp", depth: -6, parallax: .075, bottom: .08, aspect: 2048 / 768 },
  yard: { path: "/games/tower-crash/yard.webp", depth: -5, parallax: 0, bottom: -.14, aspect: 2048 / 640 },
};
// hills.webp (768px tall) is fully opaque from row 448 to ~680, then its treeline fades out by row 712.
// A skirt plane continues the hillside down behind the yard fence (the hills parallax up away from the
// yard as the camera climbs; at high floors it fills the lower screen). It is built only from the art's
// own bottom row of bush clumps (rows 628-676, fully opaque), tiled downward upright (never mirrored,
// which read as a lake reflection) like further rows of bushes: each tile is shifted sideways so the
// repetition doesn't line up, and cross-fades into the next through the real art rows just above the
// band. The texture is periodic and repeats vertically down the whole skirt, so every visible row is
// genuine foliage texture (no synthesized flat colour band). The skirt sits just IN FRONT of the hills
// starting at row 628, where its first tile is texel-for-texel the art underneath (invisible), so it
// also covers the art's own fading bottom edge (a pale ground strip) that otherwise showed as a seam.
const HILLS_SKIRT_AXIS = 676, SKIRT_BAND = 48, HILLS_SKIRT_TOP = (768 - HILLS_SKIRT_AXIS + SKIRT_BAND) / 768, HILLS_SKIRT_DEPTH = 8;
const SKIRT_TILES = 5, SKIRT_ROWS = SKIRT_BAND * SKIRT_TILES, SKIRT_FADE = 20, HILLS_MEADOW = [86, 121, 32] as const;
const SKIRT_SHIFTS = [0, .37, .71, .18, .55], SKIRT_MEADOW_COLS = [900, 1330] as const;
const smooth01 = (t: number) => { const v = Math.min(1, Math.max(0, t)); return v * v * (3 - 2 * v); };
function createHillsSkirtTexture(image: CanvasImageSource & { width: number; height: number }) {
  const scale = image.height / 768, n = image.width, band = Math.round(SKIRT_BAND * scale), H = band * SKIRT_TILES;
  const axis = Math.round(HILLS_SKIRT_AXIS * scale), fadeRows = Math.round(SKIRT_FADE * scale), rows = band + fadeRows;
  const source = document.createElement("canvas"); source.width = n; source.height = rows;
  const sctx = source.getContext("2d", { willReadFrequently: true });
  const canvas = document.createElement("canvas"); canvas.width = n; canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!sctx || !ctx) return null;
  sctx.drawImage(image, 0, axis - rows, n, rows, 0, 0, n, rows);
  const data = sctx.getImageData(0, 0, n, rows).data;
  // Tiles after the first skip the open meadow that reaches down between the trees mid-image (it
  // tiled into pale horizontal stripes): those columns are cut out, with a short cross-fade over the cut.
  const lo = Math.round(SKIRT_MEADOW_COLS[0] * n / 2048), gap = Math.round(SKIRT_MEADOW_COLS[1] * n / 2048) - lo, L = n - gap, W = Math.round(48 * n / 2048);
  const dense = new Uint8ClampedArray(L * rows * 4);
  for (let y = 0; y < rows; y++) for (let k = 0; k < L; k++) {
    const s = k < lo - W ? 0 : k >= lo ? 1 : smooth01((k - (lo - W)) / W), a = (y * n + k) * 4, b = (y * n + k + gap) * 4, o = (y * L + k) * 4;
    for (let c = 0; c < 3; c++) dense[o + c] = s === 0 ? data[a + c] : s === 1 ? data[b + c] : data[a + c] + (data[b + c] - data[a + c]) * s;
  }
  const pingPong = (u: number, len: number) => { const m = ((u % (2 * len)) + 2 * len) % (2 * len); return m < len ? m : 2 * len - 1 - m; };
  // Source row for local row v of a tile (v < 0 reaches the art rows just above the band). Tile 0 is the
  // art itself (it overlaps the art's rows 628-676 exactly); later tiles read the meadow-free strip.
  const rowOf = (v: number) => fadeRows + v;
  const srcOf = (t: number) => (t === 0 ? data : dense), strideOf = (t: number) => (t === 0 ? n : L);
  const cols = SKIRT_SHIFTS.map((shift, t) => Int32Array.from({ length: n }, (_, x) => (t === 0 ? x : pingPong(x + Math.round(shift * n), L))));
  const out = ctx.createImageData(n, H);
  for (let y = 0; y < H; y++) {
    const t = Math.floor(y / band), v = y - t * band, next = (t + 1) % SKIRT_TILES;
    const w = smooth01((v - (band - fadeRows)) / fadeRows), ra = rowOf(v) * strideOf(t), rb = rowOf(Math.max(-fadeRows, v - band)) * strideOf(next);
    const A = srcOf(t), B = srcOf(next), ca = cols[t], cb = cols[next];
    for (let x = 0; x < n; x++) {
      const a = (ra + ca[x]) * 4, b = (rb + cb[x]) * 4, o = (y * n + x) * 4;
      for (let c = 0; c < 3; c++) out.data[o + c] = Math.round(A[a + c] + (B[b + c] - A[a + c]) * w);
      out.data[o + 3] = 255;
    }
  }
  ctx.putImageData(out, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace; texture.wrapS = THREE.MirroredRepeatWrapping; texture.wrapT = THREE.RepeatWrapping;
  return texture;
}
/** Skirt plane whose foliage settles slightly darker over its first two world units (receding undergrowth). */
function createHillsSkirtGeometry() {
  const geometry = new THREE.PlaneGeometry(1, 1, 1, HILLS_SKIRT_DEPTH), position = geometry.getAttribute("position"), colors: number[] = [];
  for (let i = 0; i < position.count; i++) { const depth = (.5 - position.getY(i)) * HILLS_SKIRT_DEPTH, s = 1 - .16 * smooth01((depth - .3) / 2); colors.push(s, s, s); }
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  return geometry;
}
// yard.webp has transparent margins; its art spans columns 226-1821 of 2048.
const YARD_CROP = [226, 1821] as const;
// Art scales with the view width up to this world width (keeping it in proportion to the crates),
// then mirror-repeats sideways so wide/short viewports show more scenery instead of a zoomed-in crop.
const MAX_ART_BASIS = 7.6;
const CLOUD_RECTS =[[25, 151, 447, 207], [492, 226, 328, 109], [850, 273, 149, 55]];
/** Copies columns [left, right) of a loaded texture into a new texture so it can wrap without margins. */
function cropTexture(source: THREE.Texture, left: number, right: number) {
  const image = source.image as CanvasImageSource & { width: number; height: number };
  const canvas = document.createElement("canvas"), scale = image.width / 2048;
  canvas.width = Math.round((right - left) * scale); canvas.height = image.height;
  canvas.getContext("2d")?.drawImage(image, left * scale, 0, canvas.width, image.height, 0, 0, canvas.width, image.height);
  source.dispose();
  return new THREE.CanvasTexture(canvas);
}
export function createSkyMaterial() {
  return new THREE.ShaderMaterial({
    depthWrite: false,
    uniforms: { topColor: { value: new THREE.Color(0x4b92df) }, midColor: { value: new THREE.Color(0x86caf1) }, bottomColor: { value: new THREE.Color(0xdbf1f1) } },
    vertexShader: "varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
    fragmentShader: "varying vec2 vUv;uniform vec3 topColor;uniform vec3 midColor;uniform vec3 bottomColor;void main(){float y=clamp(vUv.y,0.,1.);vec3 c=y<.45?mix(bottomColor,midColor,smoothstep(0.,.45,y)):mix(midColor,topColor,smoothstep(.45,1.,y));gl_FragColor=vec4(c,1.);}",
  });
}
export class TowerParallax {
  readonly root = new THREE.Group();
  readonly ready: Promise<void>;
  private readonly sky = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), createSkyMaterial());
  private readonly layers = new Map<Exclude<BackgroundLayerName, "clouds">, THREE.Mesh>();
  private readonly clouds: THREE.Mesh[] = [];
  private hillsSkirt: THREE.Mesh | null = null;
  private readonly textures: THREE.Texture[] = [];
  private width = 5;
  private height = 8;
  private disposed = false;
  constructor(loader = new THREE.TextureLoader()) {
    this.root.name = "tower-crash-parallax"; this.sky.position.z = -9; this.root.add(this.sky);
    this.ready = Promise.all([
      ...Object.entries(SPECS).map(async ([name, spec]) => {
        const loaded = await loader.loadAsync(spec.path);
        if (this.disposed) { loaded.dispose(); return; }
        const texture: THREE.Texture = name === "yard" ? cropTexture(loaded, YARD_CROP[0], YARD_CROP[1]) : loaded;
        texture.colorSpace = THREE.SRGBColorSpace; texture.wrapS = THREE.MirroredRepeatWrapping; texture.needsUpdate = true; this.textures.push(texture);
        const plane = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, toneMapped: false }));
        // Back-to-front draw order for the far layers (city, hills, then the hills skirt in front of the
        // hills' faded bottom edge); the yard keeps the default so it still sorts over the skirt.
        plane.name = `parallax-${name}`; plane.position.z = spec.depth; plane.renderOrder = name === "city" ? -3 : name === "hills" ? -2 : 0; this.layers.set(name as keyof typeof SPECS, plane); this.root.add(plane);
        if (name === "hills") {
          // The hills art fades out ~10% above its bottom edge, leaving a sky-coloured seam behind the
          // yard fence that widens as the hills parallax upward. Extend it downward with its edge colour.
          const skirtMap = createHillsSkirtTexture(texture.image as CanvasImageSource & { width: number; height: number });
          if (skirtMap) this.textures.push(skirtMap);
          this.hillsSkirt = new THREE.Mesh(createHillsSkirtGeometry(), new THREE.MeshBasicMaterial({ map: skirtMap, color: skirtMap ? 0xffffff : `rgb(${HILLS_MEADOW.join(",")})`, vertexColors: true, transparent: true, depthWrite: false, toneMapped: false }));
          this.hillsSkirt.name = "parallax-hills-skirt"; this.hillsSkirt.position.z = spec.depth + .02; this.hillsSkirt.renderOrder = -1; this.root.add(this.hillsSkirt);
        }
      }),
      loader.loadAsync("/games/tower-crash/clouds.webp").then((atlas) => {
        if (this.disposed) { atlas.dispose(); return; }
        atlas.colorSpace = THREE.SRGBColorSpace; this.textures.push(atlas);
        CLOUD_RECTS.forEach(([x, y, w, h], index) => {
          const texture = atlas.clone(); texture.repeat.set(w / 1024, h / 512); texture.offset.set(x / 1024, 1 - (y + h) / 512); texture.needsUpdate = true; this.textures.push(texture);
          const cloud = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, toneMapped: false }));
          cloud.name = `cloud-${index}`; cloud.userData.aspect = w / h; cloud.position.z = -8; cloud.renderOrder = -4; this.clouds.push(cloud); this.root.add(cloud);
        });
      }),
    ]).then(() => { if (!this.disposed) this.update(0, 0); });
    this.update(0, 0);
  }
  setViewport(worldWidth: number, worldHeight: number) {
    this.width = Math.max(4.2, worldWidth); this.height = Math.max(6, worldHeight); this.update(0, 0);
  }
  /** cameraHeight is the upward follow offset from the initial ground-level camera. */
  update(elapsedSeconds: number, cameraHeight: number, pointerX = 0) {
    this.sky.scale.set(this.width * 3, this.height * 1.8, 1);
    this.sky.position.y = this.height * .43 + cameraHeight;
    const basis = Math.min(this.width, MAX_ART_BASIS);
    for (const [name, layer] of this.layers) {
      const spec = SPECS[name], factor = name === "yard" ? 1.4 : 1.15, width = basis * factor, height = width / spec.aspect;
      // The plane always spans the view; the texture repeats (mirrored) beyond the art's own width.
      const span = Math.max(width, this.width * 1.15), artWidth = name === "yard" ? width * (YARD_CROP[1] - YARD_CROP[0]) / 2048 : width;
      const map = (layer.material as THREE.MeshBasicMaterial).map;
      if (map) { map.repeat.x = span / artWidth; map.offset.x = .5 - map.repeat.x / 2; }
      layer.scale.set(span, height, 1); layer.position.x = -pointerX * spec.parallax;
      const bottom = spec.bottom + (name === "city" ? Math.max(0, basis - 4.2) * .145 : 0);
      layer.position.y = bottom + height / 2 + cameraHeight * (name === "yard" ? 0 : 1 - spec.parallax);
      if (name === "hills" && this.hillsSkirt) {
        const top = layer.position.y - height / 2 + height * HILLS_SKIRT_TOP;
        this.hillsSkirt.scale.set(span, HILLS_SKIRT_DEPTH, 1); this.hillsSkirt.position.set(layer.position.x, top - HILLS_SKIRT_DEPTH / 2, layer.position.z + .02);
        const skirtMap = (this.hillsSkirt.material as THREE.MeshBasicMaterial).map;
        // Same columns as the hills art; vertically the texture keeps the art's texel density and its
        // periodic foliage repeats down the whole skirt (top of the plane = texture row 0).
        if (skirtMap && map) {
          const cover = SKIRT_ROWS / 768 * height / HILLS_SKIRT_DEPTH;
          skirtMap.repeat.set(map.repeat.x, 1 / cover); skirtMap.offset.set(map.offset.x, 1 - 1 / cover);
        }
      }
    }
    this.clouds.forEach((cloud, i) => {
      const width = basis * [.20, .15, .09][i]; cloud.scale.set(width, width / cloud.userData.aspect, 1);
      cloud.position.x = Math.sin(elapsedSeconds * .015 + i * 2.2) * this.width * .36;
      cloud.position.y = this.height * [.64, .48, .81][i] + cameraHeight * .975;
    });
  }
  dispose() {
    this.disposed = true;
    this.root.traverse((object) => { if (object instanceof THREE.Mesh) { object.geometry.dispose(); (object.material as THREE.Material).dispose(); } });
    this.textures.forEach((texture) => texture.dispose()); this.root.clear();
  }
}
/** Fraction of a drop's duration spent falling; the remainder is the landing settle. */
export const DROP_CONTACT = .68;
export type DropDescriptor =Readonly<{ startedAt: number; duration: number; fromY: number; toY: number; safe: boolean }>;
/** Times are in milliseconds from the same monotonic clock (normally performance.now()). */
export class DeterministicDropClock {
  private descriptor: DropDescriptor | null = null;
  private hiddenAt: number | null = null;
  private hiddenOffset = 0;
  start(descriptor: DropDescriptor) {
    if (!Number.isFinite(descriptor.duration) || descriptor.duration <= 0) throw new Error("Drop duration must be positive");
    this.descriptor = descriptor; this.hiddenOffset = 0; this.hiddenAt = null;
  }
  setHidden(hidden: boolean, now: number) {
    if (hidden && this.hiddenAt === null) this.hiddenAt = now;
    else if (!hidden && this.hiddenAt !== null) { this.hiddenOffset += now - this.hiddenAt; this.hiddenAt = null; }
  }
  sample(now: number, reducedMotion = false) {
    if (!this.descriptor) return null;
    const effectiveNow = this.hiddenAt ?? now;
    const t = THREE.MathUtils.clamp((effectiveNow - this.descriptor.startedAt - this.hiddenOffset) / this.descriptor.duration, 0, 1);
    const fall = Math.min(1, t / DROP_CONTACT) ** 2, contact = Math.max(0, (t - DROP_CONTACT) / (1 - DROP_CONTACT));
    // Landing settle: a damped squash/stretch (1.5 cycles) that ends exactly at rest. The crate
    // compresses about its base so it never lifts off or sinks into the stack.
    const settle = t >= 1 || !this.descriptor.safe || reducedMotion ? 0 : Math.sin(contact * Math.PI * 3) * Math.exp(-contact * 3);
    const scaleY = 1 - settle * .07;
    return { progress: t, fall, contact, y: THREE.MathUtils.lerp(this.descriptor.fromY, this.descriptor.toY, fall) - (1 - scaleY) * .39,
      scaleY, settle,
      shadow: THREE.MathUtils.lerp(.25, 1, fall),
      cameraShake: this.descriptor.safe && !reducedMotion && t >= DROP_CONTACT ? Math.sin(contact * 24) * (1 - contact) * .018 : 0,
      complete: t >= 1 };
  }
}
export function fitOrthographicCamera(camera: THREE.OrthographicCamera, width: number, height: number, worldHeight = 8) {
  const aspect = Math.max(1, width) / Math.max(1, height);
  camera.left = -worldHeight * aspect / 2; camera.right = worldHeight * aspect / 2;
  // Orthographic: a negative near plane keeps the ground in front of the camera's z from clipping.
  camera.top = worldHeight / 2; camera.bottom = -worldHeight / 2; camera.near = -40; camera.far = 200; camera.updateProjectionMatrix();
}
