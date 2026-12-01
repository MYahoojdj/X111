import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { inside, sha256 } from "./tower-crash-pack-utils.mjs";
const index = process.argv.indexOf("--target");
if (index < 0 || !process.argv[index + 1]) throw new Error('Usage: node scripts/restore-tower-crash-pack.mjs --target "<Nex11 root>" [--overwrite]');
const target = path.resolve(process.argv[index + 1]);
const ownFolder = path.dirname(fileURLToPath(import.meta.url));
const pack = path.resolve(ownFolder, "..");
const manifest = JSON.parse(await fs.readFile(inside(pack, "manifests/pack-files.json"), "utf8"));
const overwrite = process.argv.includes("--overwrite");
const copies = [];
for (const entry of manifest.entries) {
  const bytes = await fs.readFile(inside(pack, entry.packPath));
  if (sha256(bytes) !== entry.sha256) throw new Error(`Pack checksum mismatch: ${entry.packPath}`);
  const destination = inside(target, entry.repoPath);
  const existing = await fs.readFile(destination).catch((error) => { if (error.code !== "ENOENT") throw error; return null; });
  if (existing && sha256(existing) !== entry.sha256 && !overwrite) throw new Error(`Existing file differs: ${entry.repoPath}. Review before using --overwrite.`);
  copies.push({ destination, bytes });
}
// Check the complete plan before writing, so a conflict cannot cause a partial restore.
for (const { destination, bytes } of copies) { await fs.mkdir(path.dirname(destination), { recursive: true }); await fs.writeFile(destination, bytes); }
console.log(`Restored ${copies.length} verified files into ${target}. No dependencies installed and no database actions performed.`);
