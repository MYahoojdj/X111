# Nex11 Tower Crash asset pack — version 2

This is an asset handoff, not an implemented wagering game. It contains original artwork, 17 synthesized WAV files, reusable Three.js/Canvas/UI source, exact prompts, exports, and verification/rebuild tools.

## What was repaired

- Runtime images retain their complete public paths. Portrait loading art and the 3:1 promotion banner are separate files.
- All image inputs, including the original earth/steel sources and build metadata, are included.
- Blocks have solid bevelled bodies, mapped metal/gold materials, lifting eyes, and shared resources with explicit cleanup.
- The crane opens its visible hook rather than making it disappear; cloud atlas elements keep their aspect ratios; hidden drop clocks freeze correctly.
- Procedural previews are real renders of these source modules. There is no baked-in preview heading, test label, or imitation interface. The SVG is an embedded PNG wrapper for viewer compatibility, not a separate vector rendering claim.
- Per-file SHA-256 inventory and ZIP round-trip validation detect missing, overwritten, stale, or corrupted delivery files.

## Folder map

- masters/: lossless masters, original texture inputs, and build metadata.
- runtime/images/: complete public image paths, including brand/loading and brand/promotions/games.
- runtime/audio/: 17 deterministic mono PCM WAV files.
- source/procedural/ and source/ui/: reusable asset source, not completed gameplay.
- scripts/: export, synthesis, real-render preview, restore, package and verification tools.
- manifests/: image/audio/prompt/QA manifests, renderer evidence, and pack-files.json with every restore destination and checksum.
- previews/: contact sheet and actual desktop/mobile renderer outputs.
- docs/: production brief and the honest completion checklist.

## Restore into Nex11

Unzip the pack, enter its tower-crash-asset-pack folder, and run:

~~~powershell
node scripts/restore-tower-crash-pack.mjs --target "D:/path/to/nex11"
~~~

Restore verifies every input before writing. Identical files are safe; differing existing files cause a conflict before any writes. Review differences before explicitly using --overwrite. The script does not install packages, alter balances, run migrations, change availability, or deploy.

The destination Nex11 project needs its declared dependencies installed, including sharp, three, react, TypeScript and their types. The ZIP does not contain node_modules or secrets.

## Rebuild and verify from the restored repository root

~~~powershell
node scripts/build-tower-crash-assets.mjs
node scripts/generate-tower-crash-audio.mjs
node scripts/preview-tower-crash-assets.mjs
~~~

Open the printed local URL and click Save rendered preview after it reports Ready. Repeat at /?width=390&height=844 for the mobile view. Captures include source hashes and runtime assertions; after a model/renderer/effect or preview-script change, capture both views again. The images themselves have no baked diagnostic text. Camera, background layout and effect timing are asset demonstration settings, not final gameplay.

Then run:

~~~powershell
node scripts/finalize-tower-crash-pack.mjs
node scripts/verify-tower-crash-assets.mjs --pack
~~~

Finalization validates assets first, refreshes the organized folder, removes only stale generated files inside that named pack folder, writes the ZIP and verifies its decompressed bytes. The final ZIP checksum is in artifacts/tower-crash-package-qa.json. The tools also accept --root <directory> for isolated restore/rebuild verification.

Preview PNG/SVG files and contact sheets are review artifacts; exclude them from gameplay preloads.

Audio objective checks cover format, duration, peaks, DC and loop boundaries. Speaker/headphone listening and the final in-game mix remain human/implementation QA; they have not been falsely marked complete. Real gameplay, wallet/database integration, touch/keyboard orchestration, device performance and deployment remain in the separate build plan.
