# Tower Crash asset pack — completion checklist

Generated 29 October 2026 from `tower-crash-assets-and-prompts.md`; repaired and reverified as pack version 2.

## Raster artwork

- [x] F00 style frame generated first, reviewed, and reused as the visual reference.
- [x] BG01–BG04 delivered at exact runtime dimensions with genuine alpha.
- [x] TX01–TX03 delivered; earth and steel masters are mechanically mirrored for exact edge tiling.
- [x] MK01–MK04 delivered at exact cover, loading, promotion, and icon dimensions.
- [x] No baked interface text, logos, currency, people, or watermarks found in visual review.
- [x] Contact sheet inspected. The earlier illustrative SVG was replaced by actual desktop/mobile renders of the exported Three.js source, without a baked-in preview heading.

## Reusable source assets

- [x] G01–G06 procedural sky/parallax, blocks, crane, foundation, props, and Canvas fallback source delivered.
- [x] U01–U03 reusable accessible controls, HUD, result/reconnect, and first-use UI source delivered.
- [x] FX01–FX05 pooled dust, ring/glints, deterministic drop clock, collapse/debris, and collect coin source delivered.
- [x] IC01 matched SVG icon component delivered.
- [x] Solid bevelled blocks close the inset gaps and use the delivered metal/gold textures.
- [x] Visible articulated hook release, correctly cropped cloud atlas, shared model cleanup and paused drop-clock corrections delivered.
- [x] Project TypeScript compilation and targeted lint pass after the repair; the two previously reported unrelated TypeScript errors were corrected with minimal changes.

## Audio

- [x] All 17 deterministic 44.1 kHz, 16-bit mono WAV files rendered.
- [x] Exact durations checked against the manifest.
- [x] Peak ceiling checked; loudest file is -1.72 dBFS.
- [x] DC offset checked.
- [x] Crane, ambience, and music loop seams checked; maximum boundary jump and slope delta are each 0.000031.
- [x] Weighted land + debris + music + crane + ambience overlap checked below clipping; exact measurements are in the QA manifest.
- [ ] Human listening audition on speakers/headphones was not available in this environment; objective waveform, peak, DC, duration, and seam checks were completed instead.
- [ ] Physical phone-speaker audition was not available in this environment.

## Packaging

- [x] High-quality masters and optimized runtime assets organized separately, with complete public paths retained.
- [x] Generation/export scripts and exact prompt map included.
- [x] Machine-readable asset, audio, and QA manifests included.
- [x] Version 2 ZIP rebuilt and verified after repairs, including decompressed byte/checksum comparisons.
- [x] Loading image and promotion banner retain distinct ZIP entries and correct dimensions.
- [x] Original earth/steel inputs, metadata, checksum inventory and conflict-safe restore tool included.
- [x] Clean-room ZIP extraction, restore and image/audio rebuild completed without ignored workspace inputs: 11 runtime images and all 17 WAV files reproduce byte-for-byte.
- [x] Verifier checks actual source exports and compilation, solid model geometry, visible hook release, pause/resume regressions and desktop/mobile source-hashed render evidence.
- [x] Preview SVG wraps the actual PNG and contains no baked diagnostic text.
- [x] No gameplay, wallet, database, or deployment work performed.
