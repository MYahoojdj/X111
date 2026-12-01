import fs from "node:fs/promises";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { workspaceRoot, inside, filesUnder, sha256, writeZip, readZip } from "./tower-crash-pack-utils.mjs";
const root = workspaceRoot();
const build = JSON.parse(await fs.readFile(inside(root, "art-src/tower-crash/build-metadata.json"), "utf8"));
const audio = JSON.parse(await fs.readFile(inside(root, "lib/games/tower-crash-audio.json"), "utf8"));
const prompts = JSON.parse(await fs.readFile(inside(root, "lib/games/tower-crash-prompts.json"), "utf8"));
const spec = (id, kind, module, exports) => ({ id, kind, module, exports });
const model = "lib/games/tower-crash/tower-models.ts", renderer = "lib/games/tower-crash/tower-renderer.ts", effects = "lib/games/tower-crash/tower-effects.ts";
const code = [
  spec("G01", "procedural", renderer, ["createSkyMaterial", "TowerParallax", "fitOrthographicCamera"]),
  spec("G02", "procedural", model, ["createTowerBlock", "BLOCK_METRICS", "loadTowerModelTextures", "disposeTowerObject", "disposeTowerModelAssets"]),
  spec("G03", "procedural", model, ["createCraneAssembly"]), spec("G04", "procedural", model, ["createFoundation"]), spec("G05", "procedural", model, ["createForegroundProps"]),
  spec("G06", "procedural", "lib/games/tower-crash/tower-fallback.ts", ["drawFallbackTower", "drawFallbackBlock"]),
  spec("U01", "ui", "components/games/tower-crash/tower-controls.tsx", ["TowerControls"]), spec("U02", "ui", "components/games/tower-crash/tower-hud.tsx", ["TowerHud"]),
  spec("U03", "ui", "components/games/tower-crash/tower-panels.tsx", ["TowerResultPanel", "TowerReconnectPanel", "TowerFirstUseHint"]),
  spec("FX01", "effect", effects, ["TowerEffectPool.burstDust"]), spec("FX02", "effect", effects, ["TowerEffectPool.impact"]), spec("FX03", "effect", renderer, ["DeterministicDropClock"]),
  spec("FX04", "effect", effects, ["updateCollapse"]), spec("FX05", "effect", effects, ["createCollectCoin"]), spec("IC01", "icons", "components/games/tower-crash/tower-icons.tsx", ["TowerIcon"]),
];
const f00 = "art-src/tower-crash/style-frame-1080x1920.png", f00Bytes = await fs.readFile(inside(root, f00)), f00Meta = await sharp(f00Bytes).metadata();
const raster = [{ id: "F00", kind: "style-frame", master: f00, width: f00Meta.width, height: f00Meta.height, alpha: false, bytes: f00Bytes.length, sha256: sha256(f00Bytes), prompt: "F00" }];
for (const asset of build.assets) {
  const bytes = await fs.readFile(inside(root, asset.out));
  raster.push({ id: asset.id, kind: asset.id.startsWith("BG") ? "background-layer" : asset.id.startsWith("TX") ? "texture" : "marketing", master: `art-src/tower-crash/${asset.master}`, path: asset.path, width: asset.width, height: asset.height, alpha: asset.alpha, bytes: bytes.length, sha256: sha256(bytes), uvs: asset.uvs ?? null, prompt: asset.id });
}
const manifest = { version: 2, generatedAt: new Date().toISOString(), artDirection: "lib/docs/new-games/tower-crash-assets-and-prompts.md", prompts: "lib/games/tower-crash-prompts.json", previews: ["/games/tower-crash/contact-sheet.webp", "/games/tower-crash/procedural-preview.png", "/games/tower-crash/procedural-preview.svg", "/games/tower-crash/procedural-preview-mobile.png"], renderEvidence: "lib/games/tower-crash-render-qa.json", raster, procedural: code, audio: audio.files, totals: { rasterFiles: raster.length, proceduralAssets: code.length, audioFiles: audio.files.length, runtimeBytes: raster.filter((a) => a.path).reduce((sum, a) => sum + a.bytes, 0) + audio.files.reduce((sum, a) => sum + a.bytes, 0) }, promptVersion: prompts.version };
await fs.writeFile(inside(root, "lib/games/tower-crash-assets.json"), JSON.stringify(manifest, null, 2) + "\n");
const verifier = fileURLToPath(new URL("./verify-tower-crash-assets.mjs", import.meta.url));
const checked = spawnSync(process.execPath, [verifier, "--root", root], { stdio: "inherit" });
if (checked.status !== 0) throw new Error("Asset verification failed; package not rebuilt");

const pack = inside(root, "artifacts/tower-crash-asset-pack");
await fs.mkdir(pack, { recursive: true });
const copies = [];
const add = (repoPath, packPath) => copies.push({ repoPath, packPath });
for (const file of ["style-frame.png", "style-frame-1080x1920.png", "clouds.png", "city.png", "hills.png", "yard.png", "earth.png", "earth-generated-source.png", "brushed-metal.png", "brushed-metal-generated-source.png", "gold-panel.png", "cover.png", "loading.png", "promo.png", "icon.png", "build-metadata.json"]) add(`art-src/tower-crash/${file}`, `masters/${file}`);
// Preserve complete public paths: loading and promotion art can safely share a basename.
for (const asset of raster.filter((a) => a.path)) add(`public${asset.path}`, `runtime/images${asset.path}`);
for (const asset of audio.files) add(`public${asset.file}`, `runtime/audio/${path.basename(asset.file)}`);
for (const file of ["tower-models.ts", "tower-renderer.ts", "tower-effects.ts", "tower-fallback.ts"]) add(`lib/games/tower-crash/${file}`, `source/procedural/${file}`);
for (const file of ["tower-controls.tsx", "tower-hud.tsx", "tower-panels.tsx", "tower-icons.tsx"]) add(`components/games/tower-crash/${file}`, `source/ui/${file}`);
for (const file of ["build-tower-crash-assets.mjs", "generate-tower-crash-audio.mjs", "verify-tower-crash-assets.mjs", "finalize-tower-crash-pack.mjs", "restore-tower-crash-pack.mjs", "preview-tower-crash-assets.mjs", "tower-crash-pack-utils.mjs"]) add(`scripts/${file}`, `scripts/${file}`);
for (const file of ["tower-crash-assets.json", "tower-crash-audio.json", "tower-crash-prompts.json", "tower-crash-qa.json", "tower-crash-render-qa.json"]) add(`lib/games/${file}`, `manifests/${file}`);
add("artifacts/tower-crash-rebuild-qa.json", "manifests/tower-crash-rebuild-qa.json");
add("art-src/tower-crash/previews/contact-sheet.png", "previews/contact-sheet.png");
for (const file of ["procedural-preview.png", "procedural-preview-mobile.png"]) add(`public/games/tower-crash/${file}`, `previews/${file}`);
add("public/games/tower-crash/procedural-preview.svg", "previews/procedural-preview.svg");
add("public/games/tower-crash/contact-sheet.webp", "previews/contact-sheet.webp");
add("lib/docs/new-games/tower-crash-assets-and-prompts.md", "docs/tower-crash-assets-and-prompts.md");
add("lib/docs/new-games/tower-crash-completion-checklist.md", "docs/completion-checklist.md");
add("lib/docs/new-games/tower-crash-pack-readme.md", "README.md");
const seen = new Set();
for (const entry of copies) {
  if (seen.has(entry.packPath.toLowerCase())) throw new Error(`Colliding package path: ${entry.packPath}`);
  seen.add(entry.packPath.toLowerCase());
  const bytes = await fs.readFile(inside(root, entry.repoPath)), destination = inside(pack, entry.packPath);
  await fs.mkdir(path.dirname(destination), { recursive: true }); await fs.writeFile(destination, bytes);
  entry.sha256 = sha256(bytes); entry.bytes = bytes.length;
}
const inventory = { version: 2, entries: copies };
await fs.mkdir(inside(pack, "manifests"), { recursive: true });
await fs.writeFile(inside(pack, "manifests/pack-files.json"), JSON.stringify(inventory, null, 2) + "\n");
const allowed = new Set([...copies.map((entry) => entry.packPath), "manifests/pack-files.json"]);
// Only delete stale generated files inside the verified named pack directory; never touch the workspace root.
for (const stale of await filesUnder(pack)) if (!allowed.has(stale)) await fs.unlink(inside(pack, stale));
const zipPath = inside(root, "artifacts/tower-crash-asset-pack.zip");
await writeZip(pack, zipPath);
const zipped = await readZip(zipPath);
for (const relative of allowed) {
  const bytes = await fs.readFile(inside(pack, relative)), archived = zipped.get(`tower-crash-asset-pack/${relative}`);
  if (!archived || sha256(bytes) !== sha256(archived)) throw new Error(`ZIP round-trip mismatch: ${relative}`);
}
if (zipped.size !== allowed.size) throw new Error("ZIP contains unexpected files");
const zipBytes = await fs.readFile(zipPath);
await fs.writeFile(inside(root, "artifacts/tower-crash-package-qa.json"), JSON.stringify({ passed: true, version: 2, checkedAt: new Date().toISOString(), files: zipped.size, bytes: zipBytes.length, sha256: sha256(zipBytes), distinctLoadingAndPromotionPaths: true, originalRebuildInputsIncluded: true }, null, 2) + "\n");
console.log(`Pack and ZIP verified: ${zipped.size} files; SHA-256 ${sha256(zipBytes)}`);
