import http from "node:http";
import fs from "node:fs/promises";
import path from "node:path";
import { createRequire } from "node:module";
import { workspaceRoot, inside, sha256 } from "./tower-crash-pack-utils.mjs";
const root = workspaceRoot(), require = createRequire(path.join(root, "package.json")), ts = require("typescript");
const portArg = process.argv.indexOf("--port"), port = portArg >= 0 ? Number(process.argv[portArg + 1]) : 43119;
const origin = `http://127.0.0.1:${port}`;
const html = `<!doctype html><meta charset="utf-8"><title>Tower Crash real asset preview</title>
<style>body{margin:0;background:#101b2c;color:white;font:14px system-ui}header{padding:12px;display:flex;gap:18px;align-items:center}button{padding:10px;background:#ffd348;color:#21354c;border:0;border-radius:8px;cursor:pointer}canvas{display:block;max-width:100%;height:auto}pre{padding:12px;white-space:pre-wrap}</style>
<header><strong>Tower Crash — actual exported assets</strong><button id="save" disabled>Save rendered preview</button><span id="status">Loading models and textures…</span></header><canvas id="scene"></canvas><pre id="checks"></pre>
<script type="importmap">{"imports":{"three":"/deps/three.module.js","three/examples/jsm/":"/deps/addons/"}}</script>
<script type="module">
import * as THREE from 'three';
import {createTowerBlock,createCraneAssembly,createFoundation,createForegroundProps,loadTowerModelTextures,disposeTowerObject,disposeTowerModelAssets} from '/code/tower-models.js';
import {TowerParallax,fitOrthographicCamera,DeterministicDropClock} from '/code/tower-renderer.js';
import {TowerEffectPool} from '/code/tower-effects.js';
const errors=[];window.addEventListener('error',e=>errors.push(e.message));
const params=new URLSearchParams(location.search),width=Number(params.get('width')||1600),height=Number(params.get('height')||900),mobile=width<600;
const canvas=document.getElementById('scene'),renderer=new THREE.WebGLRenderer({canvas,antialias:true,preserveDrawingBuffer:true});
renderer.setSize(width,height,false);canvas.style.width=width+'px';renderer.setPixelRatio(1);renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.25;
const scene=new THREE.Scene();scene.background=new THREE.Color('#86caf1');scene.add(new THREE.HemisphereLight(0xffffff,0x8e743e,1.8));
const sun=new THREE.DirectionalLight(0xfff0cc,3.5);sun.position.set(-3,8,6);sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);sun.shadow.camera.left=-5;sun.shadow.camera.right=5;sun.shadow.camera.top=7;sun.shadow.camera.bottom=-3;scene.add(sun);
const fill=new THREE.DirectionalLight(0xe3f5ff,.8);fill.position.set(4,3,5);scene.add(fill);
const camera=new THREE.OrthographicCamera();fitOrthographicCamera(camera,width,height,mobile?8.0:7.2);camera.position.set(.8,3.15,12);camera.lookAt(0,2.6,0);
const background=new TowerParallax();background.setViewport((mobile?8.0:7.2)*width/height,mobile?8:7.2);scene.add(background.root);
await Promise.all([background.ready,loadTowerModelTextures()]);background.update(10,0);
const objects=[createFoundation(),createForegroundProps()];for(const object of objects)scene.add(object);
for(const [i,color] of ['green','charcoal','yellow','red'].entries()){const block=createTowerBlock(color);block.position.y=.23+.39+i*.78;scene.add(block);objects.push(block);}
const suspended=createTowerBlock('blue');suspended.userData.setSuspended(true);suspended.position.set(-.10,4.35,0);scene.add(suspended);objects.push(suspended);
const crane=createCraneAssembly();crane.position.set(-.20,5.43,0);scene.add(crane);objects.push(crane);
const groundTexture=await new THREE.TextureLoader().loadAsync('/games/tower-crash/earth.webp');groundTexture.colorSpace=THREE.SRGBColorSpace;groundTexture.wrapS=groundTexture.wrapT=THREE.RepeatWrapping;groundTexture.repeat.set(10,10);
const ground=new THREE.Mesh(new THREE.PlaneGeometry(40,40),new THREE.MeshStandardMaterial({map:groundTexture,roughness:1}));ground.rotation.x=-Math.PI/2;ground.position.y=-.13;ground.receiveShadow=true;scene.add(ground);
const effects=new TowerEffectPool();scene.add(effects.root);effects.burstDust(new THREE.Vector3(0,2.60,.15));effects.impact(new THREE.Vector3(0,2.60,.15));effects.update(.16);
for(let i=0;i<3;i++){renderer.render(scene,camera);await new Promise(requestAnimationFrame);}
const clock=new DeterministicDropClock();clock.start({startedAt:0,duration:1000,fromY:3,toY:0,safe:true});clock.setHidden(true,100);const p1=clock.sample(200).progress,p2=clock.sample(700).progress;clock.setHidden(false,900);const p3=clock.sample(1000).progress;
const stats={width,height,drawCalls:renderer.info.render.calls,geometries:renderer.info.memory.geometries,textures:renderer.info.memory.textures,modelsTextured:scene.getObjectByName('gold-inset-panel').material.map!==null,cloudLayers:background.root.children.filter(x=>x.name.startsWith('cloud-')).length,hiddenClockFrozen:p1===p2&&p1===.1&&p3===.2,errors};
if(!stats.hiddenClockFrozen||!stats.modelsTextured||stats.cloudLayers!==3)throw new Error('Runtime asset assertions failed');
document.getElementById('status').textContent='Ready — no preview label is baked into the image';document.getElementById('checks').textContent=JSON.stringify(stats,null,2);document.getElementById('save').disabled=false;
document.getElementById('save').onclick=async()=>{const response=await fetch('/capture',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({png:canvas.toDataURL('image/png'),stats})});const result=await response.json();document.getElementById('status').textContent=response.ok?'Saved actual render and source-hash evidence':result.error;};
window.addEventListener('pagehide',()=>{objects.forEach(disposeTowerObject);effects.dispose();background.dispose();ground.geometry.dispose();ground.material.dispose();groundTexture.dispose();disposeTowerModelAssets();renderer.dispose();},{once:true});
</script>`;
const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, origin);
    if (req.method === "POST" && url.pathname === "/capture") {
      if (req.headers.origin !== origin) { res.writeHead(403); res.end(); return; }
      const chunks = []; let size = 0;
      for await (const chunk of req) { size += chunk.length; if (size > 16 * 1024 * 1024) throw new Error("Preview exceeds limit"); chunks.push(chunk); }
      const { png, stats } = JSON.parse(Buffer.concat(chunks).toString("utf8"));
      if (!png.startsWith("data:image/png;base64,") || !stats.hiddenClockFrozen || stats.errors.length) throw new Error("Incomplete runtime preview");
      const bytes = Buffer.from(png.split(",")[1], "base64"), mobile = stats.width < 600;
      const name = mobile ? "procedural-preview-mobile.png" : "procedural-preview.png";
      await fs.mkdir(inside(root, "art-src/tower-crash/previews"), { recursive: true });
      await fs.writeFile(inside(root, `art-src/tower-crash/previews/${name}`), bytes);
      await fs.writeFile(inside(root, `public/games/tower-crash/${name}`), bytes);
      if (!mobile) {
        const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${stats.width}" height="${stats.height}" viewBox="0 0 ${stats.width} ${stats.height}"><title>Tower Crash actual runtime asset render</title><desc>PNG render of the exported Three.js scene, embedded for SVG viewer compatibility.</desc><image width="${stats.width}" height="${stats.height}" href="${png}"/></svg>`;
        await fs.writeFile(inside(root, "public/games/tower-crash/procedural-preview.svg"), svg);
      }
      const evidencePath = inside(root, "lib/games/tower-crash-render-qa.json");
      const evidence = await fs.readFile(evidencePath, "utf8").then(JSON.parse).catch(() => ({ version: 1, captures: {} }));
      const sourceFiles = ["lib/games/tower-crash/tower-models.ts", "lib/games/tower-crash/tower-renderer.ts", "lib/games/tower-crash/tower-effects.ts", "scripts/preview-tower-crash-assets.mjs"];
      evidence.sources = Object.fromEntries(await Promise.all(sourceFiles.map(async (file) => [file, sha256(await fs.readFile(inside(root, file)))])));
      evidence.captures[mobile ? "mobile" : "desktop"] = { ...stats, file: `/games/tower-crash/${name}`, sha256: sha256(bytes) };
      evidence.capturedAt = new Date().toISOString(); await fs.writeFile(evidencePath, JSON.stringify(evidence, null, 2) + "\n");
      res.setHeader("Content-Type", "application/json"); res.end(JSON.stringify({ saved: name })); return;
    }
    if (url.pathname === "/") { res.setHeader("Content-Type", "text/html"); res.end(html); return; }
    let file, type = "text/javascript";
    if (["/deps/three.module.js", "/deps/three.core.js"].includes(url.pathname)) file = inside(root, `node_modules/three/build/${path.basename(url.pathname)}`);
    else if (url.pathname === "/deps/addons/geometries/RoundedBoxGeometry.js") file = inside(root, "node_modules/three/examples/jsm/geometries/RoundedBoxGeometry.js");
    else if (/^\/code\/tower-(models|renderer|effects|fallback)\.js$/.test(url.pathname)) {
      const code = await fs.readFile(inside(root, `lib/games/tower-crash/${path.basename(url.pathname).replace(".js", ".ts")}`), "utf8");
      const result = ts.transpileModule(code, { compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.ES2020 } });
      res.setHeader("Content-Type", type); res.end(result.outputText.replace(/from "\.\/tower-models"/g, 'from "./tower-models.js"')); return;
    } else if (/^\/games\/tower-crash\/[a-z-]+\.webp$/.test(url.pathname)) { file = inside(root, `public${url.pathname}`); type = "image/webp"; }
    else { res.writeHead(404); res.end(); return; }
    res.setHeader("Content-Type", type); res.end(await fs.readFile(file));
  } catch (error) { res.writeHead(500, { "Content-Type": "application/json" }); res.end(JSON.stringify({ error: error.message })); }
});
server.listen(port, "127.0.0.1", () => console.log(`Tower Crash asset preview: ${origin}`));
