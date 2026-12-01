import * as THREE from "three";

export type BackgroundLayerName = "clouds" | "city" | "hills" | "yard";
const SPECS = {
  city: { path: "/games/tower-crash/city.webp", depth: -7, parallax: .045, bottom: .25, aspect: 2048 / 768 },
  hills: { path: "/games/tower-crash/hills.webp", depth: -6, parallax: .075, bottom: .08, aspect: 2048 / 768 },
  yard: { path: "/games/tower-crash/yard.webp", depth: -5, parallax: 0, bottom: -.14, aspect: 2048 / 640 },
};
const CLOUD_RECTS = [[25, 151, 447, 207], [492, 226, 328, 109], [850, 273, 149, 55]];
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
  private readonly textures: THREE.Texture[] = [];
  private width = 5;
  private height = 8;
  private disposed = false;
  constructor(loader = new THREE.TextureLoader()) {
    this.root.name = "tower-crash-parallax"; this.sky.position.z = -9; this.root.add(this.sky);
    this.ready = Promise.all([
      ...Object.entries(SPECS).map(async ([name, spec]) => {
        const texture = await loader.loadAsync(spec.path);
        if (this.disposed) { texture.dispose(); return; }
        texture.colorSpace = THREE.SRGBColorSpace; this.textures.push(texture);
        const plane = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, toneMapped: false }));
        plane.name = `parallax-${name}`; plane.position.z = spec.depth; this.layers.set(name as keyof typeof SPECS, plane); this.root.add(plane);
      }),
      loader.loadAsync("/games/tower-crash/clouds.webp").then((atlas) => {
        if (this.disposed) { atlas.dispose(); return; }
        atlas.colorSpace = THREE.SRGBColorSpace; this.textures.push(atlas);
        CLOUD_RECTS.forEach(([x, y, w, h], index) => {
          const texture = atlas.clone(); texture.repeat.set(w / 1024, h / 512); texture.offset.set(x / 1024, 1 - (y + h) / 512); texture.needsUpdate = true; this.textures.push(texture);
          const cloud = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, toneMapped: false }));
          cloud.name = `cloud-${index}`; cloud.userData.aspect = w / h; cloud.position.z = -8; this.clouds.push(cloud); this.root.add(cloud);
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
    for (const [name, layer] of this.layers) {
      const spec = SPECS[name], width = this.width * (name === "yard" ? 1.4 : 1.15), height = width / spec.aspect;
      layer.scale.set(width, height, 1); layer.position.x = -pointerX * spec.parallax;
      const bottom = spec.bottom + (name === "city" ? Math.max(0, this.width - 4.2) * .145 : 0);
      layer.position.y = bottom + height / 2 + cameraHeight * (name === "yard" ? 0 : 1 - spec.parallax);
    }
    this.clouds.forEach((cloud, i) => {
      const width = this.width * [.20, .15, .09][i]; cloud.scale.set(width, width / cloud.userData.aspect, 1);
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
export type DropDescriptor = Readonly<{ startedAt: number; duration: number; fromY: number; toY: number; safe: boolean }>;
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
    const fall = Math.min(1, t / .78) ** 2, contact = Math.max(0, (t - .78) / .22);
    const contactWave = t >= 1 ? 0 : Math.sin(contact * Math.PI);
    const rebound = this.descriptor.safe && !reducedMotion ? contactWave * .035 : 0;
    return { progress: t, y: THREE.MathUtils.lerp(this.descriptor.fromY, this.descriptor.toY, fall) + rebound,
      scaleY: this.descriptor.safe && !reducedMotion ? 1 - contactWave * .035 : 1,
      shadow: THREE.MathUtils.lerp(.25, 1, fall),
      cameraShake: this.descriptor.safe && !reducedMotion && t >= .78 ? Math.sin(contact * 24) * (1 - contact) * .018 : 0,
      complete: t >= 1 };
  }
}
export function fitOrthographicCamera(camera: THREE.OrthographicCamera, width: number, height: number, worldHeight = 8) {
  const aspect = Math.max(1, width) / Math.max(1, height);
  camera.left = -worldHeight * aspect / 2; camera.right = worldHeight * aspect / 2;
  camera.top = worldHeight / 2; camera.bottom = -worldHeight / 2; camera.updateProjectionMatrix();
}
