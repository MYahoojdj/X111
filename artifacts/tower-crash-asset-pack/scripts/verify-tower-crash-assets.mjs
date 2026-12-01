import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import assert from "node:assert/strict";
import sharp from "sharp";
import ts from "typescript";
import { workspaceRoot, inside, filesUnder, sha256, readZip } from "./tower-crash-pack-utils.mjs";
const root = workspaceRoot(), toolRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const manifest = JSON.parse(await fs.readFile(inside(root, "lib/games/tower-crash-assets.json"), "utf8"));

if (process.argv.includes("--pack")) {
  const folder = inside(root, "artifacts/tower-crash-asset-pack");
  const inventory = JSON.parse(await fs.readFile(inside(folder, "manifests/pack-files.json"), "utf8"));
  const zip = await readZip(inside(root, "artifacts/tower-crash-asset-pack.zip"));
  const paths = new Set(), repoPaths = new Set();
  for (const entry of inventory.entries) {
    assert(!paths.has(entry.packPath.toLowerCase()), `Colliding package path ${entry.packPath}`); paths.add(entry.packPath.toLowerCase()); repoPaths.add(entry.repoPath);
    const bytes = await fs.readFile(inside(folder, entry.packPath)), archived = zip.get(`tower-crash-asset-pack/${entry.packPath}`);
    assert.equal(sha256(bytes), entry.sha256, `Pack mismatch: ${entry.packPath}`);
    assert(archived, `ZIP missing: ${entry.packPath}`); assert.equal(sha256(archived), entry.sha256, `ZIP mismatch: ${entry.packPath}`);
    assert.equal(sha256(await fs.readFile(inside(root, entry.repoPath))), entry.sha256, `Package is stale: ${entry.repoPath}`);
  }
  for (const required of ["art-src/tower-crash/earth-generated-source.png", "art-src/tower-crash/brushed-metal-generated-source.png", "art-src/tower-crash/build-metadata.json", "scripts/restore-tower-crash-pack.mjs"]) assert(repoPaths.has(required), `Rebuild input missing: ${required}`);
  const loading = inventory.entries.find((e) => e.repoPath === "public/brand/loading/tower-crash.webp"), promo = inventory.entries.find((e) => e.repoPath === "public/brand/promotions/games/tower-crash.webp");
  assert(loading && promo && loading.packPath !== promo.packPath, "Loading/promotion collision");
  for (const [entry, width, height] of [[loading,1080,1920],[promo,1200,400]]) { const meta = await sharp(zip.get(`tower-crash-asset-pack/${entry.packPath}`)).metadata(); assert.equal(meta.width,width); assert.equal(meta.height,height); }
  const expected = new Set([...inventory.entries.map((e) => e.packPath), "manifests/pack-files.json"]);
  assert.deepEqual(new Set(await filesUnder(folder)), expected, "Unexpected/missing pack files");
  assert.equal(zip.size, expected.size, "Unexpected ZIP entries");
  console.log(`Pack/ZIP round-trip passed: ${zip.size} files, distinct portrait loading/promotion images, full rebuild inputs, source hashes current.`);
} else {
  const errors = [], warnings = [], results = { images: [], audio: [], code: [], mixedImpactPeak: 0 };
  const check = async (name, fn) => { try { await fn(); } catch (error) { errors.push(`${name}: ${error.message}`); } };
  assert.equal(manifest.raster.length, 12, "Expected all 12 raster IDs"); assert.equal(manifest.procedural.length, 15, "Expected all 15 code assets"); assert.equal(manifest.audio.length, 17, "Expected 17 WAV variants");
  const expectedDimensions = { F00:[1080,1920],BG01:[1024,512],BG02:[2048,768],BG03:[2048,768],BG04:[2048,640],TX01:[1024,1024],TX02:[512,512],TX03:[512,512],MK01:[900,1600],MK02:[1080,1920],MK03:[1200,400],MK04:[512,512] };
  for (const asset of manifest.raster) await check(asset.id, async () => {
    const file = inside(root, asset.path ? `public${asset.path}` : asset.master), bytes = await fs.readFile(file), meta = await sharp(bytes).metadata();
    assert.deepEqual([meta.width,meta.height],expectedDimensions[asset.id]); assert.equal(bytes.length,asset.bytes);
    if (asset.sha256) assert.equal(sha256(bytes),asset.sha256,"Manifest hash mismatch");
    if (asset.alpha) { assert(meta.hasAlpha,"Missing alpha"); const alpha=(await sharp(bytes).ensureAlpha().stats()).channels[3]; assert(alpha.min===0 && alpha.max>=200,"Missing genuine transparent/opaque pixels"); }
    if (asset.id === "BG01") { assert.equal(asset.uvs.length,3); for (const uv of asset.uvs) assert(uv.x>=0 && uv.y>=0 && uv.x+uv.width<=1 && uv.y+uv.height<=1); }
    results.images.push({id:asset.id,width:meta.width,height:meta.height,alpha:meta.hasAlpha,bytes:bytes.length});
  });
  if (!process.argv.includes("--media-only")) {
    const options = { target:ts.ScriptTarget.ES2017, module:ts.ModuleKind.ESNext, moduleResolution:ts.ModuleResolutionKind.Bundler, jsx:ts.JsxEmit.ReactJSX, strict:true, esModuleInterop:true, skipLibCheck:true, noEmit:true };
    const program = ts.createProgram([...new Set(manifest.procedural.map((a) => inside(root,a.module)))],options), checker=program.getTypeChecker();
    const diagnostics=ts.getPreEmitDiagnostics(program); if(diagnostics.length) errors.push(ts.formatDiagnosticsWithColorAndContext(diagnostics,{getCurrentDirectory:()=>root,getCanonicalFileName:f=>f,getNewLine:()=>"\n"}));
    for (const asset of manifest.procedural) await check(asset.id, async () => {
      const source=program.getSourceFile(inside(root,asset.module)), symbol=source && checker.getSymbolAtLocation(source); assert(symbol,"Module cannot be inspected");
      const exports=checker.getExportsOfModule(symbol);
      for(const named of asset.exports){const [name,member]=named.split("."), exported=exports.find((s)=>s.name===name);assert(exported,`Missing export ${named}`);if(member)assert(checker.getPropertyOfType(checker.getDeclaredTypeOfSymbol(exported),member),`Missing member ${named}`);}
      results.code.push({id:asset.id,module:asset.module,exports:asset.exports,exportsVerified:true});
    });
    await check("Model and clock regression tests",async()=>{
      const load=async(relative)=>{const text=await fs.readFile(inside(root,relative),"utf8");let js=ts.transpileModule(text,{compilerOptions:{target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.ES2020}}).outputText;js=js.replace(/from "(three(?:\/[^"]+)?)"/g,(_,name)=>`from "${pathToFileURL(inside(toolRoot, name==='three'?'node_modules/three/build/three.module.js':`node_modules/${name}`)).href}"`);return import(`data:text/javascript;base64,${Buffer.from(js).toString('base64')}`);};
      const models=await load("lib/games/tower-crash/tower-models.ts"),render=await load("lib/games/tower-crash/tower-renderer.ts");
      const three=await import(pathToFileURL(inside(toolRoot,"node_modules/three/build/three.module.js")).href);
      const block=models.createTowerBlock("green");block.updateMatrixWorld(true);assert(block.getObjectByName("solid-bevelled-body"));
      const ray=new three.Raycaster(new three.Vector3(0,.30,2),new three.Vector3(0,0,-1));assert(ray.intersectObject(block,true).length>0,"Inset gap remains see-through");
      const crane=models.createCraneAssembly();crane.userData.setRelease(true);assert(crane.userData.hookPivot.visible,"Release must not hide the hook");
      const clock=new render.DeterministicDropClock();clock.start({startedAt:0,duration:1000,fromY:3,toY:0,safe:true});clock.setHidden(true,0);assert.equal(clock.sample(700).progress,0);clock.setHidden(false,800);assert.equal(clock.sample(900).progress,.1);
      clock.setHidden(true,900);clock.setHidden(true,1000);assert.equal(clock.sample(1400).progress,.1);clock.setHidden(false,1500);assert.equal(clock.sample(1600).progress,.2);
      clock.start({startedAt:0,duration:1000,fromY:3,toY:0,safe:true});assert.equal(clock.sample(1000).y,0);assert.equal(clock.sample(1000).scaleY,1);assert.equal(clock.sample(850,true).cameraShake,0);assert.throws(()=>clock.start({duration:0}));
      models.disposeTowerObject(block);models.disposeTowerObject(crane);models.disposeTowerModelAssets();results.runtimeRegressions={solidBody:true,visibleReleasedHook:true,pauseAtZero:true,repeatedHide:true,terminalLanding:true,reducedMotion:true};
    });
  }
  function readWav(bytes){
    assert.equal(bytes.toString("ascii",0,4),"RIFF");assert.equal(bytes.toString("ascii",8,12),"WAVE");let fmt,data;
    for(let p=12;p+8<=bytes.length;){const id=bytes.toString("ascii",p,p+4),size=bytes.readUInt32LE(p+4);assert(p+8+size<=bytes.length,"Truncated chunk");if(id==='fmt ')fmt=bytes.subarray(p+8,p+8+size);if(id==='data')data=bytes.subarray(p+8,p+8+size);p+=8+size+(size%2);}
    assert(fmt&&data);assert.equal(fmt.readUInt16LE(0),1);assert.equal(fmt.readUInt16LE(2),1);assert.equal(fmt.readUInt32LE(4),44100);assert.equal(fmt.readUInt16LE(14),16);assert.equal(data.length%2,0);
    const samples=Array.from({length:data.length/2},(_,i)=>data.readInt16LE(i*2)/32768);let peak=0,sum=0;for(const v of samples){peak=Math.max(peak,Math.abs(v));sum+=v;}return {samples,peak,dc:sum/samples.length,duration:samples.length/44100};
  }
  const peaks={};
  for(const asset of manifest.audio) await check(asset.file,async()=>{
    const wav=readWav(await fs.readFile(inside(root,`public${asset.file}`)));assert(Math.abs(wav.duration-asset.duration)<=1/44100);assert(wav.peak<=.8913,"Clipping/headroom failure");assert(Math.abs(wav.dc)<.002,"Excess DC offset");
    let seam=null;if(asset.loop){const a=wav.samples;seam={jump:Math.abs(a.at(-1)-a[0]),slopeDelta:Math.abs((a.at(-1)-a.at(-2))-(a[1]-a[0]))};assert(seam.jump<.01&&seam.slopeDelta<.01,"Loop seam discontinuity");}
    peaks[asset.file]=wav.peak;results.audio.push({id:asset.id,file:asset.file,duration:wav.duration,peak:wav.peak,peakDbfs:20*Math.log10(wav.peak),dc:wav.dc,seam});
  });
  const peak=(name)=>peaks[`/sounds/tower-crash/${name}.wav`]||0;
  results.mixedImpactPeak=Math.max(peak('land-1'),peak('land-2'),peak('land-3'))*.65+Math.max(peak('debris-1'),peak('debris-2'))*.18+peak('music')*.12+peak('crane-loop')*.1+peak('ambience')*.07;
  if(results.mixedImpactPeak>=1)errors.push("Weighted impact/ambience mix clips");
  await check("Actual render evidence",async()=>{
    const evidence=JSON.parse(await fs.readFile(inside(root,"lib/games/tower-crash-render-qa.json"),"utf8"));
    for(const [file,hash] of Object.entries(evidence.sources))assert.equal(sha256(await fs.readFile(inside(root,file))),hash,`Preview stale after source change: ${file}`);
    for(const mode of ['desktop','mobile']){const capture=evidence.captures[mode];assert(capture,`Missing ${mode} capture`);const bytes=await fs.readFile(inside(root,`public${capture.file}`)),meta=await sharp(bytes).metadata();assert.equal(sha256(bytes),capture.sha256);assert.deepEqual([meta.width,meta.height],[capture.width,capture.height]);assert(capture.modelsTextured&&capture.hiddenClockFrozen&&capture.cloudLayers===3&&capture.errors.length===0);}
    const svg=await fs.readFile(inside(root,'public/games/tower-crash/procedural-preview.svg'),'utf8');
    assert(!/<text\b/i.test(svg),'Preview SVG must not bake in a diagnostic heading');
    const embedded=svg.match(/href="data:image\/png;base64,([^"]+)"/);assert(embedded,'SVG must wrap the actual rendered PNG');
    assert.equal(sha256(Buffer.from(embedded[1],'base64')),evidence.captures.desktop.sha256,'SVG/PNG previews differ');
    results.realRenderer=evidence;
  });
  const report={verifiedAt:new Date().toISOString(),passed:errors.length===0,errors,warnings,results};
  if(!process.argv.includes('--no-write')){const dest=inside(root,"lib/games/tower-crash-qa.json"),old=await fs.readFile(dest,'utf8').then(JSON.parse).catch(()=>null);if(!old||JSON.stringify({...old,verifiedAt:null})!==JSON.stringify({...report,verifiedAt:null}))await fs.writeFile(dest,JSON.stringify(report,null,2)+'\n');}
  if(errors.length){console.error(errors.join('\n'));process.exitCode=1;}else console.log(process.argv.includes('--media-only') ? `Verified ${results.images.length} images, ${results.audio.length} WAVs and renderer evidence; source compilation/regression tests skipped (--media-only).` : `Verified ${results.images.length} images, ${results.audio.length} WAVs, ${results.code.length} exported code assets; real desktop/mobile renders and regression checks pass.`);
}
