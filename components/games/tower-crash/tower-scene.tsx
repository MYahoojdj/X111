"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { createTowerBlock, createCraneAssembly, createFoundation, createForegroundProps, loadTowerModelTextures, disposeTowerObject, disposeTowerModelAssets, type BlockPalette } from "@/lib/games/tower-crash/tower-models";
import { TowerParallax, DeterministicDropClock, fitOrthographicCamera, DROP_CONTACT } from "@/lib/games/tower-crash/tower-renderer";
import { TowerEffectPool, updateCollapse, createCollectCoin, type CollapseItem } from "@/lib/games/tower-crash/tower-effects";
import { drawFallbackBlock } from "@/lib/games/tower-crash/tower-fallback";

export type ScenePlacement = { floor: number; x: number; palette: BlockPalette; perfect?: boolean };
export type SceneAction = { id: string; kind: "drop" | "collect"; floor: number; x: number; palette: BlockPalette; safe: boolean; perfect?: boolean };
// freeSway: the trolley is parked, so the load sways on its own (money play). In practice the
// trolley itself swings (hangingX), so the hook stays under it and only the crate rocks.
// hookEmpty: the round is over; the crane hoists away an empty hook instead of offering a crate.
type Props = { placements: ScenePlacement[]; hangingX: number; nextPalette?: BlockPalette; action: SceneAction | null; paused: boolean; crashed: boolean; resetKey: number;
  freeSway?: boolean; hookEmpty?: boolean;
  reducedMotion: boolean; quality: "high" | "low"; onDrop?: () => void; onReady: () => void;
  onContact: (action: SceneAction) => void; onComplete: (id: string) => void };
const centreY = (floor: number) => .23 + .39 + (floor - 1) * .78;
// HANG must leave a visible drop: the crate hangs HANG - .78 (one crate) above the stack top.
const HANG = 1.65, CRANE_ABOVE_BLOCK = 1.08;
// The cable runs to a trolley far above the view: the hook sways as a long pendulum (mostly
// sideways, barely tilting) and the crate rocks on the hook about its lifting point.
// World height from just under the foundation to the top of the crane over floor 1, plus margin.
const FIRST_FLOOR_SPAN = 4.35;
const CABLE = 7,ATTACH = { x: .10, y: -.61 }, ATTACH_TO_CENTRE = .47, EMPTY_HOIST = 3;
const rotate = (x: number, y: number, angle: number) => ({ x: x * Math.cos(angle) - y * Math.sin(angle), y: x * Math.sin(angle) + y * Math.cos(angle) });
const smooth = (t: number) => t * t * (3 - 2 * t);
const PALETTES: BlockPalette[] = ["green", "yellow", "red", "charcoal", "blue"];

export function TowerCrashScene(props: Props) {
  const host = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), fallback = useRef<HTMLCanvasElement>(null);
  const state = useRef(props); state.current = props;
  const [engine, setEngine] = useState<"loading" | "webgl" | "canvas">("loading");
  useEffect(() => {
    const target = host.current, element = canvas.current;
    if (!target || !element) return;
    let renderer: THREE.WebGLRenderer | null = null, ownedRenderer: THREE.WebGLRenderer | null = null, stopped = false, frame = 0, last = performance.now(), elapsed = 0;
    let signature = "", reset = -1, lastAction = "", action: SceneAction | null = null, actionElapsed = 0, contact = false, committed = false;
    // rigY is the hanging crate's eased height: after a landing the crane hoists the next crate
    // up one floor (with a damped swing) instead of snapping to the new floor.
    let rigY = Number.NaN, swingKick = 0, swingTime = 0, release = { x: 0, rotation: 0 }, cameraCentre = Number.NaN, width = 1, height = 1, worldHeight = 5.8, insetTop = 0, insetBottom = 0, clockPaused = false, collapsed = false;
    let background: TowerParallax | null = null, pool: TowerEffectPool | null = null;
    let ground: THREE.Mesh | null = null, groundTexture: THREE.Texture | null = null;
    const scene = new THREE.Scene(), camera = new THREE.OrthographicCamera();
    const blockRoot = new THREE.Group(), blocks: THREE.Group[] = [], extras: THREE.Object3D[] = [], coins: THREE.Mesh[] = [];
    let hanging: THREE.Group | null = null, crane: THREE.Group | null = null, hangingPalette: BlockPalette | null = null;
    let collapse: CollapseItem[] = [];
    const clock = new DeterministicDropClock();
    const clearBlocks = () => { blocks.splice(0).forEach(disposeTowerObject); blockRoot.clear(); };
    const clearCoins = () => { coins.splice(0).forEach((coin) => { coin.geometry.dispose(); (coin.material as THREE.Material).dispose(); coin.removeFromParent(); }); };
    const clearHanging = () => { if (hanging) disposeTowerObject(hanging); hanging = null; hangingPalette = null; };
    const changeHanging = (palette: BlockPalette) => {
      if (hanging && palette === hangingPalette) return;
      clearHanging(); hanging = createTowerBlock(palette, props.quality); hanging.userData.setSuspended(true); scene.add(hanging); hangingPalette = palette;
      const shadow = hanging.getObjectByName("contact-shadow"); if (shadow) shadow.visible = false;
    };
    // HUD overlays (badges above, action dock below) publish their footprint as CSS variables.
    const readInsets = () => { const style = getComputedStyle(target); insetTop = parseFloat(style.getPropertyValue("--tc-inset-top")) || 0; insetBottom = parseFloat(style.getPropertyValue("--tc-inset-bottom")) || 0; };
    const resize = () => {
      const bounds = target.getBoundingClientRect(); width = Math.max(1, bounds.width); height = Math.max(1, bounds.height); readInsets();
      // Zoom out when the HUD leaves little free height (landscape phones, short windows) so the
      // foundation and the first hanging crate both fit between the badges and the action dock.
      worldHeight = Math.min(9, Math.max(width < 500 ? 6.1 : 5.8, FIRST_FLOOR_SPAN * height / Math.max(1, height - insetTop - insetBottom)));
      renderer?.setSize(width, height, false); fitOrthographicCamera(camera, width, height, worldHeight);
      background?.setViewport(worldHeight * width / height, worldHeight);
      const fb = fallback.current; if (fb) { const ratio = Math.min(1.5, devicePixelRatio || 1); fb.width = Math.round(width * ratio); fb.height = Math.round(height * ratio); }
    };
    const drawFallback = () => {
      const fb = fallback.current, context = fb?.getContext("2d"); if (!fb || !context) return;
      const s = state.current, ratio = fb.width / width, scale = Math.min(width / 4.4, height / 6);
      context.setTransform(ratio, 0, 0, ratio, 0, 0); context.clearRect(0, 0, width, height);
      const sky = context.createLinearGradient(0, 0, 0, height); sky.addColorStop(0, "#4b92df"); sky.addColorStop(1, "#dbf1f1"); context.fillStyle = sky; context.fillRect(0, 0, width, height);
      context.save(); context.translate(width / 2, height * .86 + Math.max(0, s.placements.length - 3) * scale * .78);
      context.fillStyle = "#9aa6a8"; context.fillRect(-scale * .9, 0, scale * 1.8, scale * .18); context.fillStyle = "#ffd348"; context.fillRect(-scale * .86, -scale * .05, scale * 1.72, scale * .05);
      s.placements.forEach((p) => drawFallbackBlock(context, { x: p.x, y: p.floor - 1, palette: p.palette }, scale));
      const floor = s.placements.length + 1, sample = action ? clock.sample(performance.now(), s.reducedMotion) : null;
      const y = sample ? (sample.y - .62) / .78 : floor - 1 + 1.8;
      if (!s.crashed && (action || !s.hookEmpty)) drawFallbackBlock(context, { x: action?.x ?? s.hangingX, y, palette: action?.palette ?? s.nextPalette ?? PALETTES[(floor - 1) % 5] }, scale);
      context.restore();
    };
    const startAction = (next: SceneAction, now: number) => {
      action = next; actionElapsed = 0; contact = false; committed = false; collapsed = false; collapse = []; clearCoins();
      changeHanging(next.palette); if (hanging) { hanging.visible = next.kind === "drop"; hanging.userData.setSuspended(false); }
      const duration = state.current.reducedMotion ? 180 : next.kind === "collect" ? 850 : 760;
      clock.start({ startedAt: now, duration, fromY: centreY(next.floor) + HANG, toY: centreY(next.floor), safe: next.safe }); clockPaused = false;
      // Shedding the load sets the empty hook swinging; it damps out while the next crate is hoisted.
      if (next.kind === "drop") { swingKick = .05; swingTime = 0; }
      if (crane) crane.visible = true;
      crane?.userData.setRelease(next.kind === "drop");
      if (next.kind === "collect" && !state.current.reducedMotion) for (let i = 0; i < 7; i++) {
        const coin = createCollectCoin(); scene.add(coin); coins.push(coin);
      }
    };
    const tick = (now: number) => {
      if (stopped) return;
      const s = state.current, delta = Math.min(.04, Math.max(0, (now - last) / 1000)); last = now;
      const paused = s.paused || document.hidden;
      if (!paused) elapsed += delta;
      const key = s.placements.map((p) => `${p.floor}:${p.x}:${p.palette}`).join("|");
      if (reset !== s.resetKey || signature !== key) {
        if (reset !== s.resetKey) { resize(); rigY = Number.NaN; swingKick = 0; }
        clearBlocks(); signature = key; reset = s.resetKey;
        s.placements.forEach((p) => {
          const block = createTowerBlock(p.palette, props.quality); block.position.set(p.x, centreY(p.floor), 0);
          // The contact shadow is wider than a crate, so between stacked crates it shows as a dark seam.
          const shadow = block.getObjectByName("contact-shadow"); if (shadow && p.floor > 1) shadow.visible = false;
          blockRoot.add(block); blocks.push(block);
        });
        if (!s.action) { action = null; committed = false; collapsed = false; collapse = []; clearCoins(); }
      }
      if (s.action && s.action.id !== lastAction) { lastAction = s.action.id; startAction(s.action, now); }
      if (!s.action && !action && !s.crashed) committed = false;
      if (action && !paused) actionElapsed += delta;
      if (action && clockPaused !== paused) { clock.setHidden(paused, now); clockPaused = paused; }
      // Rest the foundation just above the action dock; follow upward only once the
      // crane hook would otherwise slide under the top badges.
      const unit = height / worldHeight;
      const groundCentre = worldHeight / 2 - insetBottom / unit - .35;
      const hookTop = centreY(s.placements.length + 1) + HANG + CRANE_ABOVE_BLOCK + .37;
      const desiredCentre = s.crashed ? groundCentre : Math.max(groundCentre, hookTop + insetTop / unit - worldHeight / 2);
      cameraCentre = Number.isNaN(cameraCentre) ? desiredCentre : cameraCentre + (desiredCentre - cameraCentre) * (s.reducedMotion ? 1 : 1 - Math.exp(-delta * 4.5));
      camera.position.set(.8, cameraCentre + 1.6, 12); camera.lookAt(0, cameraCentre, 0);
      background?.update(elapsed, Math.max(0, cameraCentre - groundCentre));
      // Pendulum pose shared by the idle rig and the crane after release.
      if (!paused) swingTime += delta;
      const motion = s.reducedMotion ? 0 : 1, kick = Math.exp(-swingTime * 1.3) * swingKick;
      const sway = motion * (s.freeSway ? Math.sin(elapsed * 2.8) * .12 + Math.sin(swingTime * 2.6) * kick : Math.sin(swingTime * 2.6) * kick * .4);
      const theta = Math.asin(sway / CABLE);
      const placeCrane = (x: number, y: number) => {
        if (!crane) return { x: x + ATTACH.x, y: y + ATTACH.y };
        crane.position.set(x - ATTACH.x + sway, y + CABLE * (1 - Math.cos(theta)), 0); crane.rotation.set(0, 0, theta);
        const hook = rotate(ATTACH.x, ATTACH.y, theta); return { x: crane.position.x + hook.x, y: crane.position.y + hook.y };
      };
      if (!action) {
        const floor = s.placements.length + 1; changeHanging(s.nextPalette ?? PALETTES[(floor - 1) % 5]);
        const rigTarget = centreY(floor) + HANG + (s.hookEmpty ? EMPTY_HOIST : 0);
        if (Number.isNaN(rigY) || s.reducedMotion || rigY > rigTarget) rigY = rigTarget;
        else if (rigY < rigTarget) { rigY = Math.min(rigTarget, rigY + Math.max(.002, (rigTarget - rigY) * (1 - Math.exp(-delta * 7)))); }
        // The crate lags the trolley's swing (practice) and idles with a slow, small rock on the hook.
        const rock = motion * (Math.sin(elapsed * 3.1 + .6) * .012 + s.hangingX * .04 + Math.sin(swingTime * 4.2) * kick * .5);
        const hook = placeCrane(s.hangingX, rigY + CRANE_ABOVE_BLOCK), centre = rotate(0, -ATTACH_TO_CENTRE, theta + rock);
        release = { x: hook.x + centre.x, rotation: theta + rock };
        if (hanging) { hanging.visible = !s.crashed && !committed && !s.hookEmpty; hanging.position.set(release.x, hook.y + centre.y, 0); hanging.rotation.set(0, 0, release.rotation); hanging.scale.set(1, 1, 1); hanging.userData.setSuspended(true); }
        if (crane) { crane.visible = !s.crashed; crane.userData.setRelease(!!s.hookEmpty); }
      } else {
        const sample = clock.sample(now, s.reducedMotion)!;
        // Released crates keep their sway: drift from the release point onto the landing spot
        // and straighten out by contact, then settle (squash) on the stack.
        const travel = smooth(Math.min(1, sample.progress / DROP_CONTACT));
        if (hanging && !collapsed) { hanging.position.set(release.x + (action.x - release.x) * travel, sample.y, 0); hanging.rotation.set(0, 0, release.rotation * (1 - travel)); hanging.scale.y = sample.scaleY; }
        rigY = centreY(action.floor) + HANG;
        // Shedding the load sets the empty hook swinging; it damps out while the next crate is hoisted.
        placeCrane(s.hangingX, rigY + CRANE_ABOVE_BLOCK);
        if (sample.progress >= (action.kind === "collect" ? 0 : DROP_CONTACT) && !contact) {
          contact = true; s.onContact(action);
          if (action.kind === "drop") { const point = new THREE.Vector3(action.x, centreY(action.floor) - .35, .1); pool?.burstDust(point, !action.safe, props.quality, s.reducedMotion); if (action.safe) pool?.impact(point, s.reducedMotion); }
          if (!action.safe) {
            collapsed = true;
            const falling = [...blocks, ...(hanging ? [hanging] : [])];
            collapse = falling.reverse().map((object, i) => ({ object, velocity: new THREE.Vector3((i % 2 ? -1 : 1) * (.6 + i * .12), .35, .05), angular: new THREE.Vector3(.12, 0, (i % 2 ? -1 : 1) * 1.7), delay: i * .055, bounces: 1 }));
          }
        }
        if (action.kind === "collect") coins.forEach((coin, i) => { const angle = i * Math.PI * 2 / 7, t = sample.progress; coin.position.set(Math.cos(angle) * t * 1.7, centreY(Math.max(1, s.placements.length)) + Math.sin(t * Math.PI) * 1.1 - t * .5, .7); coin.rotation.y = t * 8 + i; coin.scale.setScalar(Math.max(.01, 1 - t)); });
        if (collapsed && !paused) updateCollapse(collapse, Math.max(0, actionElapsed - .55), delta, s.reducedMotion);
        const complete = sample.complete && (action.safe || s.reducedMotion || actionElapsed > 1.65);
        if (complete && !committed) { committed = true; const id = action.id; action = null; clearCoins(); if (hanging) hanging.visible = false; s.onComplete(id); }
      }
      if (!paused) pool?.update(delta);
      if (renderer) renderer.render(scene, camera); else drawFallback();
      if (!document.hidden) frame = requestAnimationFrame(tick);
    };
    const onVisibility = () => {
      const now = performance.now();
      if (!document.hidden) {
        last = now;
        if (action) { const paused = state.current.paused; clock.setHidden(paused, now); clockPaused = paused; }
        cancelAnimationFrame(frame); frame = requestAnimationFrame(tick);
      } else if (action) { clock.setHidden(true, now); clockPaused = true; }
    };
    const contextLost = (event: Event) => { event.preventDefault(); renderer = null; setEngine("canvas"); state.current.onReady(); };
    const observer = new ResizeObserver(resize); observer.observe(target);
    document.addEventListener("visibilitychange", onVisibility); element.addEventListener("webglcontextlost", contextLost);
    void (async () => {
      try {
        renderer = new THREE.WebGLRenderer({ canvas: element, antialias: props.quality === "high", alpha: false });
        ownedRenderer = renderer;
        renderer.setPixelRatio(props.quality === "high" ? Math.min(1.5, devicePixelRatio || 1) : 1);
        renderer.shadowMap.enabled = props.quality === "high"; renderer.shadowMap.type = THREE.PCFShadowMap;
        renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.25;
        scene.add(new THREE.HemisphereLight(0xffffff, 0x8e743e, 1.8));
        const sun = new THREE.DirectionalLight(0xfff0cc, 3.5); sun.position.set(-3, 8, 6); sun.castShadow = props.quality === "high"; sun.shadow.mapSize.set(1024,1024); scene.add(sun);
        const fill = new THREE.DirectionalLight(0xe3f5ff,.8); fill.position.set(4,3,5); scene.add(fill);
        background = new TowerParallax(); scene.add(background.root); pool = new TowerEffectPool(props.quality === "high" ? 60 : 24); scene.add(pool.root);
        const foundation = createFoundation(), propsGroup = createForegroundProps(props.quality); extras.push(foundation, propsGroup); scene.add(foundation, propsGroup, blockRoot);
        crane = createCraneAssembly(); scene.add(crane); extras.push(crane);
        // The modelled cable is short; continue it past the top edge so the hook never hangs from mid-air.
        const cable = crane.children.find((child): child is THREE.Mesh => child instanceof THREE.Mesh && child.geometry instanceof THREE.CylinderGeometry);
        if (cable) { const extension = new THREE.Mesh(new THREE.CylinderGeometry(.018, .018, 14, 8), cable.material); extension.position.set(cable.position.x, cable.position.y + 7, cable.position.z); crane.add(extension); }
        const loader = new THREE.TextureLoader(); groundTexture = await loader.loadAsync("/games/tower-crash/earth.webp");
        if (stopped) { groundTexture.dispose(); return; }
        groundTexture.colorSpace = THREE.SRGBColorSpace; groundTexture.wrapS = groundTexture.wrapT = THREE.RepeatWrapping; groundTexture.repeat.set(10,11.3);
        // The tilted camera projects far ground upward; stop the plane just behind the yard
        // backdrop (z=-5) so it never shows through the hills/city as a sand band above them. It runs
        // well past the camera so zoomed-out (short) views still see sand along the bottom edge.
        ground = new THREE.Mesh(new THREE.PlaneGeometry(40,45.2),new THREE.MeshStandardMaterial({ map: groundTexture, roughness: 1 })); ground.rotation.x = -Math.PI/2; ground.position.set(0, -.13, 17.4); ground.receiveShadow = true; scene.add(ground);
        await Promise.all([background.ready, loadTowerModelTextures()]);
        if (stopped) return; resize(); setEngine("webgl"); state.current.onReady();
      } catch { if (!stopped) { renderer?.dispose(); renderer = null; setEngine("canvas"); resize(); state.current.onReady(); } }
      if (!stopped) frame = requestAnimationFrame(tick);
    })();
    return () => {
      stopped = true; cancelAnimationFrame(frame); observer.disconnect(); document.removeEventListener("visibilitychange", onVisibility); element.removeEventListener("webglcontextlost", contextLost);
      clearBlocks(); clearHanging(); clearCoins(); extras.forEach(disposeTowerObject); pool?.dispose(); background?.dispose();
      ground?.geometry.dispose(); (ground?.material as THREE.Material | undefined)?.dispose(); groundTexture?.dispose(); ownedRenderer?.dispose(); disposeTowerModelAssets();
    };
  }, [props.quality]);
  return <div ref={host} className="tc-world" data-renderer={engine} role="application" aria-label="Tower construction playfield" tabIndex={0} onClick={() => { host.current?.focus({ preventScroll: true }); props.onDrop?.(); }}>
    <canvas ref={canvas} aria-hidden="true" className={engine === "canvas" ? "tc-hidden" : ""}/>
    <canvas ref={fallback} aria-hidden="true" className={engine === "canvas" ? "" : "tc-hidden"}/>
    {engine === "loading" && <div className="tc-scene-loading" role="status">Preparing the construction site…</div>}
  </div>;
}
