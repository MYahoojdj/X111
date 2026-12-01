import * as THREE from "three";

export type EffectQuality = "low" | "high";
type Particle = { sprite: THREE.Sprite; velocity: THREE.Vector3; age: number; life: number; spin: number };

function dustTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const context = canvas.getContext("2d")!;
  const gradient = context.createRadialGradient(32, 32, 2, 32, 32, 31);
  gradient.addColorStop(0, "rgba(255,244,207,.82)");
  gradient.addColorStop(0.42, "rgba(226,184,81,.42)");
  gradient.addColorStop(1, "rgba(201,139,49,0)");
  context.fillStyle = gradient; context.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(canvas);
}

export class TowerEffectPool {
  readonly root = new THREE.Group();
  private readonly texture = dustTexture();
  private readonly particles: Particle[] = [];
  private readonly ringMaterial = new THREE.MeshBasicMaterial({ color: 0xffd348, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  private readonly ring = new THREE.Mesh(new THREE.RingGeometry(0.34, 0.37, 48), this.ringMaterial);
  private ringAge = 10;
  private readonly glintGeometry: THREE.ShapeGeometry;
  private readonly glints: THREE.Mesh<THREE.ShapeGeometry, THREE.MeshBasicMaterial>[] = [];

  constructor(maxParticles = 60) {
    this.root.name = "tower-effects";
    const material = new THREE.SpriteMaterial({ map: this.texture, transparent: true, depthWrite: false });
    for (let i = 0; i < maxParticles; i++) {
      const sprite = new THREE.Sprite(material.clone()); sprite.visible = false; this.root.add(sprite);
      this.particles.push({ sprite, velocity: new THREE.Vector3(), age: 0, life: 0, spin: 0 });
    }
    material.dispose();
    const star = new THREE.Shape();
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, r = i % 2 ? .025 : .09; if (i === 0) star.moveTo(Math.cos(a) * r, Math.sin(a) * r); else star.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
    star.closePath(); this.glintGeometry = new THREE.ShapeGeometry(star);
    for (let i = 0; i < 6; i++) { const glint = new THREE.Mesh(this.glintGeometry, new THREE.MeshBasicMaterial({ color: 0xffed91, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); glint.visible = false; this.glints.push(glint); this.root.add(glint); }
    this.ring.visible = false; this.root.add(this.ring);
  }

  burstDust(origin: THREE.Vector3, collapse = false, quality: EffectQuality = "high", reducedMotion = false) {
    const count = reducedMotion ? 6 : collapse ? (quality === "high" ? 60 : 30) : (quality === "high" ? 24 : 12);
    let emitted = 0;
    for (const particle of this.particles) {
      if (emitted >= count) break;
      const side = emitted % 2 ? 1 : -1;
      particle.sprite.visible = true; particle.sprite.position.copy(origin);
      particle.sprite.material.opacity = 1;
      particle.sprite.scale.setScalar(0.12 + (emitted % 5) * 0.025);
      particle.velocity.set(side * (0.55 + (emitted % 7) * 0.08), 0.18 + (emitted % 4) * 0.09, ((emitted * 13) % 7 - 3) * 0.035);
      particle.age = 0; particle.life = collapse ? 0.85 : 0.48; particle.spin = side * 1.8;
      emitted++;
    }
  }

  impact(origin: THREE.Vector3, reducedMotion = false) {
    this.ring.position.copy(origin); this.ring.position.z += 0.42; this.ring.scale.setScalar(0.5);
    this.ring.visible = true; this.ringAge = reducedMotion ? 0.18 : 0;
    this.glints.forEach((glint, i) => { glint.visible = !reducedMotion; glint.position.copy(origin).add(new THREE.Vector3(Math.cos(i * Math.PI / 3) * .55, Math.sin(i * Math.PI / 3) * .3, .44)); glint.material.opacity = .9; glint.scale.setScalar(1); });
  }

  update(deltaSeconds: number) {
    for (const particle of this.particles) {
      if (!particle.sprite.visible) continue;
      particle.age += deltaSeconds;
      if (particle.age >= particle.life) { particle.sprite.visible = false; continue; }
      particle.velocity.y -= 0.65 * deltaSeconds;
      particle.sprite.position.addScaledVector(particle.velocity, deltaSeconds);
      particle.sprite.material.rotation += particle.spin * deltaSeconds;
      const t = particle.age / particle.life;
      particle.sprite.scale.multiplyScalar(1 + deltaSeconds * 1.6);
      particle.sprite.material.opacity = Math.max(0, 1 - t * t);
    }
    if (this.ring.visible) {
      this.ringAge += deltaSeconds;
      const t = this.ringAge / 0.35;
      this.ring.scale.setScalar(0.5 + t * 1.8);
      this.ringMaterial.opacity = Math.max(0, (1 - t) * 0.72);
      if (t >= 1) this.ring.visible = false;
      this.glints.forEach((glint) => { glint.visible = t < 1; glint.material.opacity = Math.max(0, 1 - t); glint.rotation.z += deltaSeconds * 2; glint.scale.setScalar(Math.max(.05, 1 - t * .7)); });
    }
  }

  dispose() {
    this.particles.forEach(({ sprite }) => (sprite.material as THREE.SpriteMaterial).dispose());
    this.texture.dispose(); this.ring.geometry.dispose(); this.ringMaterial.dispose();
    this.glints.forEach((glint) => glint.material.dispose()); this.glintGeometry.dispose(); this.root.clear();
  }
}

export type CollapseItem = { object: THREE.Object3D; velocity: THREE.Vector3; angular: THREE.Vector3; delay: number; bounces: number };
export function updateCollapse(items: CollapseItem[], elapsed: number, delta: number, reducedMotion = false) {
  for (const item of items) {
    if (reducedMotion) { item.object.visible = elapsed < 0.16; continue; }
    if (elapsed < item.delay) continue;
    item.velocity.y -= 5.6 * delta;
    item.object.position.addScaledVector(item.velocity, delta);
    item.object.rotation.x += item.angular.x * delta;
    item.object.rotation.z += item.angular.z * delta;
    if (item.object.position.y < 0 && item.bounces > 0) {
      item.object.position.y = 0; item.velocity.y = Math.abs(item.velocity.y) * 0.28; item.bounces--;
    }
  }
}

export function createCollectCoin() {
  const material = new THREE.MeshStandardMaterial({ color: 0xffd348, metalness: 0.78, roughness: 0.28 });
  const coin = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.035, 20), material);
  coin.rotation.x = Math.PI / 2; coin.userData.disposableMaterial = true; return coin;
}
