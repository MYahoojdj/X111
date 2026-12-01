import { copyFile, mkdir } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const [vaultSource, riftSource, starfallSource] = process.argv.slice(2);
if (!vaultSource || !riftSource || !starfallSource) {
  throw new Error("Usage: node scripts/build-nex11-assets.mjs <vault.png> <rift.png> <starfall.png>");
}

const root = process.cwd();
const gameDir = path.join(root, "public", "games", "nex11");
const loadingDir = path.join(root, "public", "brand", "loading");
const faviconDir = path.join(root, "public", "brand", "fav-icons");
await Promise.all([mkdir(gameDir, { recursive: true }), mkdir(loadingDir, { recursive: true })]);

const posters = [
  [vaultSource, "neon-vault"],
  [riftSource, "rift-runner"],
  [starfallSource, "starfall"],
];

for (const [source, name] of posters) {
  const pipeline = sharp(source).resize(900, 1600, { fit: "cover", position: "centre" });
  await pipeline.clone().webp({ quality: 84, effort: 5 }).toFile(path.join(gameDir, `${name}.webp`));
  await pipeline.clone().webp({ quality: 80, effort: 5 }).toFile(path.join(loadingDir, `${name}.webp`));
}

const icon = sharp(path.join(root, "public", "brand", "logo-icon.svg"));
await Promise.all([
  icon.clone().resize(16, 16).png().toFile(path.join(faviconDir, "favicon-16x16.png")),
  icon.clone().resize(32, 32).png().toFile(path.join(faviconDir, "favicon-32x32.png")),
  icon.clone().resize(180, 180).png().toFile(path.join(faviconDir, "apple-touch-icon.png")),
  icon.clone().resize(192, 192).png().toFile(path.join(faviconDir, "android-chrome-192x192.png")),
  icon.clone().resize(512, 512).png().toFile(path.join(faviconDir, "android-chrome-512x512.png")),
  icon.clone().resize(512, 512).png().toFile(path.join(root, "public", "brand", "logo-icon.png")),
]);

await sharp(path.join(root, "public", "brand", "logo.svg"))
  .resize(690, 193, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
  .png()
  .toFile(path.join(root, "public", "brand", "logo.png"));

await copyFile(
  path.join(root, "public", "brand", "x111", "social.png"),
  path.join(root, "public", "brand", "og-image.png"),
);

console.log("Built Nex11 brand and game assets.");
