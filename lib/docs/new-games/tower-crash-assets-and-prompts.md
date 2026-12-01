# Tower Crash — complete asset manifest and generation prompts

Companion to [the build plan](./tower-crash-build-plan.md). Status: production instructions only; none of the assets below has been generated in this planning session.

The implementing ChatGPT session owns generation, optimisation, visual/audio review and wiring. The user supplies no assets and should not be asked to purchase, draw, record, crop, rig or source anything. Use the existing Nex11 brand files for the platform identity. All newly created Tower Crash imagery and audio must be original.

## A. Shared art direction

### Master prompt — prepend to every raster-art prompt

~~~text
Create original production artwork for Nex11 Tower Crash, a polished cheerful
construction stacking game. Premium mobile arcade illustration with softly
bevelled forms, clean bold silhouettes, rich painted detail and restrained
glossy highlights. Bright cornflower-blue sky, mint-to-olive rolling green hills,
distant cool blue city skyline, warm ochre construction ground, steel frames,
yellow safety equipment and inset golden illuminated block centres.

Lighting is warm daylight from upper left, with soft shadows falling lower right.
Camera is near front-on with only a little top surface and right surface visible;
avoid steep isometric angles. Maintain consistent proportions and line weight.
Subject must read clearly on a 360-pixel-wide portrait phone. Crisp edges,
playful substantial objects, believable construction materials, no visual noise
behind the centre playfield. Do not copy a competitor's distinctive artwork.

No lettering, numbers, logos, watermarks, screenshots, app chrome, currency,
embedded buttons, people, faces or photorealism. All labels are added in code.
Do not bake the tower, crane, foreground or interface into a background layer.
Transparent assets require genuine alpha, not a chequerboard painted background.
~~~

Use this palette as a common reference; keep object states legible beyond colour alone:

| Use | Palette |
|---|---|
| Sky | #4B92DF / #86CAF1 / #DBF1F1 |
| Hills | #9FCF4A / #6EA73A / #456C36 |
| Earth | #E6B851 / #C98B31 / #9B6528 |
| Gold centre | #FFF0A1 / #FFD348 / #D58A13 |
| Block frames | green #40A95B, red #DB4A37, yellow #F0B824, blue #3E92CB, charcoal #394655 |
| Steel | #E3EDF0 / #8B9AA7 / #3B4A5B |
| Controls | blue #148ECB, yellow #FFD23D, deep outlines #21354C |
| HUD | #10243E at sufficient opacity, white/near-white text |

In this pack, “approved style” means the implementing agent has checked it against the brief. It does not require stopping for user confirmation. Generate one style frame first, inspect it, then reuse it as the image reference when creating the remaining raster assets. Generate separate assets individually; a single image containing many unrelated assets is not the production atlas.

## B. Files, dimensions and generation strategy

Keep generated masters in art-src/tower-crash. That directory is currently ignored by Git. Keep reproducible prompts and manifests in tracked files, and export all required runtime assets to public/. Never reference ignored masters or temporary tool URLs at runtime.

The sizes below are final export sizes. Use an image tool's supported source dimensions, then resize/crop automatically. For true transparency or silhouette corrections, use the image tool's edit capability where available; inspect before and after. Do not ship haloed cutouts. Final landscape art can be assembled from larger generated masters when required. Keep the skyline and hills as alpha layers rather than flattening the whole scene.

### Raster manifest

| ID | Master / final output | Target export | Alpha | Prompt |
|---|---|---|---|---|
| F00 | art-src/tower-crash/style-frame.png; local reference only | 1080×1920 | No | B0 |
| BG01 | clouds.png → public/games/tower-crash/clouds.webp | 1024×512 | Yes | B1 |
| BG02 | city.png → public/games/tower-crash/city.webp | 2048×768 | Yes | B2 |
| BG03 | hills.png → public/games/tower-crash/hills.webp | 2048×768 | Yes | B3 |
| BG04 | yard.png → public/games/tower-crash/yard.webp | 2048×640 | Yes | B4 |
| TX01 | earth.png → public/games/tower-crash/earth.webp | 1024×1024 | No | B5 |
| TX02 | brushed-metal.png → public/games/tower-crash/brushed-metal.webp | 512×512 | No | B6 |
| TX03 | gold-panel.png → public/games/tower-crash/gold-panel.webp | 512×512 | No | B7 |
| MK01 | cover.png → public/games/tower-crash/cover.webp | 900×1600 | No | B8 |
| MK02 | loading.png → public/brand/loading/tower-crash.webp | 1080×1920 | No | B9 |
| MK03 | promo.png → public/brand/promotions/games/tower-crash.webp | 1200×400 | No | B10 |
| MK04 | icon.png → public/games/tower-crash/icon.webp | 512×512 | No | B11 |

Sky, 3D geometry, UI, particles and gameplay icons are authored by ChatGPT in code using the prompts in section D. They are production assets too; do not pretend each needs an image-generation request. Models must not depend on text-to-image producing rigged 3D files. Use material textures sparingly: the procedural forms, lighting and palette create most of the block identity.

### B0. Full style frame

~~~text
Produce a portrait 9:16 concept frame for the game world described in the master
prompt. At the bottom, a warm construction yard with a central reinforced
rectangular foundation and black/yellow safety edge. At both sides, sand mounds,
traffic cones, short fence, a red shipping container and a blue container.
Beyond the fence are rolling green hills and a hazy varied city silhouette.
Most of the frame is blue sky with a few small painted clouds. A short tower of
four chunky square steel modules rises from the foundation; their frames are
green, charcoal, yellow and red, with inset glowing gold centres and corner bolts.
A separate green module hangs from a striped yellow crane pulley and steel hook
near the top. Strong depth and coherent upper-left sunlight. Preserve empty space
at top for HUD and bottom for controls. No actual interface or writing.
~~~

### B1. Cloud elements

~~~text
Create three separate soft cartoon daylight cloud clusters on transparent alpha.
One large broad cluster, one medium flat cluster, one tiny wispy cluster. White
upper surfaces with cool pale-blue undersides, slightly painted edges, no dark
outline and no strong shadows. Arrange in one row with at least 12% transparent
space between them and generous outer padding so an automated atlas can crop
each cluster safely. No sky or other objects. Use the approved style frame.
~~~

Do not require perfect generated atlas spacing. The asset pipeline should inspect/crop the three clouds and record their actual UV rectangles, or regenerate each cloud separately if touching silhouettes prevent clean slicing.

### B2. Distant city

~~~text
Create only a panoramic distant city silhouette layer with transparent sky above.
A varied collection of softly painted mid-rise buildings, a few slim skyscrapers,
and tiny construction cranes in cool atmospheric pale blues. Horizon near the
lower quarter. All buildings remain distant and low contrast, with no readable
windows or signs. The skyline is tallest near the side thirds and lower behind
the centre where the game's tower stands. No hills, ground, foreground or sky
colour. Maintain the approved daylight style and soft perspective. Provide
generous horizontal overscan to allow portrait and desktop cropping.
~~~

### B3. Green hills

~~~text
Create a panoramic layer of rolling countryside hills on transparent alpha above
the hill silhouette. Lush warm-green slopes, scattered small tree masses, a few
gold-green grassy highlights and distant desaturated ridges. Low gentle centre
valley, greater visual interest near the sides. Painted but clean mobile-game
detail; no roads, buildings, people, fence or sky. This layer sits in front of the
distant city and behind a construction yard. Keep the foreground base easy to
overlap with another layer. Match the approved style and upper-left sunlight.
~~~

### B4. Construction perimeter

~~~text
Create a wide shallow front-facing construction-yard perimeter layer on genuine
transparent alpha. Low corrugated fencing and short posts along the bottom,
small warm sand mounds, a red shipping container on the far left, a blue shipping
container on the far right, a tiny wheelbarrow or pallet near a side. Centre 45%
of the image must stay low and visually quiet for a tower foundation placed in
front by code. Strongest props stay in the outer quarters. No central tower,
foundation platform, crane, text, people, background city, hills or sky.
Match the approved art style and daylight. Soft contact shading only near base.
~~~

### B5. Ground texture

~~~text
Create a seamless square diffuse texture of compact warm ochre construction soil,
small sand grains, restrained wheel wear and a few tiny stones. Uniform neutral
lighting, no painted perspective, no horizon, no large tracks, no harsh shadows,
no objects or writing. Soft stylised painted game material matching the approved
world, with low contrast so a foundation and tower remain dominant. All four
edges must tile cleanly. Do not create a photograph.
~~~

### B6. Brushed steel material

~~~text
Create a seamless square albedo texture of softly brushed neutral pale steel for
a cartoon construction game's bevelled objects. Fine subtle horizontal grain,
very restrained wear, no strong directional glare, no bolts, seams, panels,
rust holes, text or baked perspective. Uniform lighting; medium-low contrast.
Base tint is neutral so green/red/yellow/charcoal material colour can be applied
in the renderer. Match the approved soft painted premium-game style.
~~~

### B7. Gold inset material

~~~text
Create a square straight-on golden inset panel texture. A luminous warm yellow
centre, softly brushed metal, very subtle inset-square detailing, a little amber
shading near the perimeter and gentle upper-left highlight. Leave border bolts
and the coloured frame out; those are 3D geometry. No letters, numbers, symbols,
logos or large glare streaks. This is a reusable original material for chunky
cartoon steel blocks, not a photograph. Avoid making it look like a coin.
~~~

### B8. Lobby cover

~~~text
Create an original portrait 9:16 mobile game cover in the approved Tower Crash
world: a spectacular but readable colourful tower of square steel blocks with
glowing gold centres, a striped yellow pulley and chrome crane hook holding the
next red module, dust and a few gold glints around a fresh landing. Lush hills,
hazy city and a busy warm construction yard below. Hero tower occupies central
60% of the composition; important shapes fit inside the central 70% width for
cropping. Leave top 18% and bottom 15% relatively quiet for a Nex11 title overlay.
Bright premium game art. No text, logos, money, buttons or screenshot frame.
~~~

### B9. Loading art

~~~text
Create an original portrait 9:16 loading illustration consistent with the
approved Tower Crash cover. A tall dramatic stack of colourful steel modules
and a single suspended gold-centred block under a construction hook. Bright sky,
distant city and green hills; gentle atmospheric depth. Place the visual focus
in the central vertical band; top 20% and bottom 24% should have lower contrast
and little detail because the platform overlays its brand, game name and loading
bar. Preserve readability under a soft dark overlay. No baked interface or text.
~~~

### B10. Promotion banner

~~~text
Create an original wide 3:1 promotional illustration for the approved Tower Crash
world. Right 45% contains an impressive stack of colourful gold-centred modules,
a yellow crane hook and a dynamic fresh landing dust cloud. Left 50% is a calm
deep navy-to-blue atmospheric gradient with very subtle distant construction
silhouettes and sufficient empty space for white promotional text and a button
added by code. Keep the central join natural. No wording, badges, logos, currency
or interface elements. Recognisable rich daylight construction theme on right.
~~~

### B11. Game icon

~~~text
Create a square original game icon: three chunky square metal modules with gold
inset centres stacked neatly, green at bottom, yellow in middle, red near top,
with a tiny striped yellow pulley and chrome hook above. Bold coherent silhouette,
bright blue sky gradient background, a few tiny white impact puffs, warm soft
lighting and a polished bevelled mobile arcade look. Fill central 75% with the
hero. No text, logo, money, separate border or rounded-corner mask.
~~~

## C. Export and art QA

Have ChatGPT author scripts/build-tower-crash-assets.mjs. Reuse the existing asset tooling pattern, checking whether sharp is available and declaring it explicitly if necessary. Do not assume an undeclared transitive dependency will always exist. The script accepts master paths, creates deterministic runtime paths, sizes/encodes to WebP, preserves alpha, emits dimensions/bytes/UV metadata and fails on missing required inputs. It must not overwrite other games' assets, rename global brand files or run a cleanup across public/.

Budget guidance: sky is procedural; city/hills/yard each generally ≤300–450KB, cloud atlas ≤120KB, material maps ≤150KB each, cover/loading ≤300KB each, promo ≤250KB, icon ≤100KB. Final visual quality takes precedence over arbitrary compression; measure against the overall build-plan budget and adjust.

Check at 100% and at actual phone size: consistent perspective/light; no text or phantom objects; alpha edges against sky and dark panels; centre of scene remains clear; nothing clipped at portrait/landscape crops; no stretching from incorrect aspect ratios. Ground must tile without a grid seam. If a generated material has painted highlights that conflict with rendering lights, soften it or regenerate it rather than doubling the glare.

## D. ChatGPT code-generation prompts for models, UI and effects

These prompts produce real code assets in the specified modules, not raster substitutes. Use the already installed Three.js; do not add React Three Fiber solely for this game. Split reusable resources from per-block transforms and dispose them correctly.

| ID | Code asset / destination | Generation prompt |
|---|---|---|
| G01 | Sky and parallax, tower-renderer.ts | Build a cheap vertical three-stop daylight gradient and independent cloud/city/hill/yard layers with orthographic positioning, preserved aspect ratios and upper camera overscan. Scroll clouds slowly; move each background layer with its own subtle parallax. Never stretch yard art upward with tower height. |
| G02 | Tower blocks, tower-models.ts | Author a reusable bevelled square steel module with 1×0.78×0.7 logical proportions, coloured outer frame, golden recessed centre on the front, restrained metal grain, four gold corner bolts, slight ribs, top/side faces, contact shadow and upper-left sunlight. Five frame palettes share geometry/material resources. Provide attach point, footprint and centre-of-mass metadata, instanced bolts, shadow and low-quality variants. Avoid random perspective baked into textures. |
| G03 | Crane assembly, tower-models.ts | Build original procedural yellow/black striped pulley housing, upper cable, articulated chrome hook, hinge and separate short hanging cable. Pivot correctly for swaying and release; hook never floats detached before release. Provide a smooth retract/reconnect sequence for the next block. Use simple geometry and striped material generated in code. |
| G04 | Foundation, tower-models.ts | Build a squat concrete/steel platform, bevelled top, bolts, a recessed landing area, yellow/black safety border and warm contact shadows. Align front edge and perspective to blocks. Platform supports the centred first drop and remains spatially coherent as camera rises. |
| G05 | Foreground props, tower-models.ts | Build inexpensive original traffic cones with white reflective bands, a few pallets, low corrugated container side panels, small sand piles and safety barriers matching the painted yard. Keep props near side edges and out of the block landing path. Pool/share materials and hide distant details in Low quality. |
| G06 | Block fallback, Canvas2D/SVG renderer | Draw the same five readable block frames, golden panels, bolts, slight visible top/right face and platform in a consistent projected perspective. Use layered gradients and source art backgrounds. Preserve the same resolved-placement descriptors so fallback can rebuild an active tower from state. |
| U01 | COLLECT / BUILD, tower-controls.tsx | Create real accessible HTML buttons with raised blue/yellow styling, deep outline, top highlights, bottom shadow, small original collection/hook SVG marks, keyboard focus, disabled and pending states. Labels and PKR values remain DOM text. Use shared command callbacks and 48px minimum touch targets; pending activation cannot issue another request. No screenshot-as-button. |
| U02 | HUD and risk controls, tower-hud.tsx | Create dark translucent compact panels for floor, current collectable PKR, current multiplier, next multiplier and risk, with white/gold text and simple original icons. Use a persistent money/practice mode badge. Format data from server fixed-point values; never run independent payout logic in display components. Keep scene centre open. |
| U03 | Help/results/errors, tower-crash-game.tsx | Create concise first-use hints, mode-specific rules, original construction-styled result panels, reconnect state, error feedback and saved-round choices using existing modals/panel primitives. Show actual return separately from profit. Practice panels use score/height with no monetary claims. Keep logical focus and reduced-motion behaviour. |
| FX01 | Dust particles, tower-effects.ts | Generate soft white/ochre dust sprite masks procedurally using canvas radial gradients. Pool 12–24 particles for a landing and up to 60 for a collapse, with two sideways expanding lobes, downward gravity, rotation, size expansion and fade. No dark smoke or opaque squares. Honour quality/reduced-motion settings. |
| FX02 | Impact glints and ring, tower-effects.ts | Code an expanding thin gold impact ring, a few short star glints and tiny yellow metallic sparks. Bind to the actual contact frame and keep duration under 350ms. Use additive blending sparingly and avoid hiding the block silhouette. |
| FX03 | Fall / impact / camera, tower-renderer.ts | Implement detached block descent, tightening shadow, small landing squash/rebound, camera rise and capped short shake. Advance using a deterministic animation clock; financial safe/crash descriptor comes from server only. Pause rendering when hidden and reconstruct after recovery without replaying obsolete monetary effects. |
| FX04 | Collapse and debris, tower-effects.ts | Animate the failed top block tilting past support, dropping out, then lower blocks cascading with staggered delay, varied spin and 1–2 diminishing ground bounces. Reuse block models and pooled tiny fragments; no infinitely accumulating bodies. Restore clean idle scene after result reset. Provide a short reduced-motion crossfade alternative. |
| FX05 | Collect and top-reached, tower-effects.ts | Generate original simple gold coin discs, a restrained halo and celebration through existing confetti utilities. Coins have plain glints or a generic geometric mark, no competitor logo. Play once after a committed settlement. Distinguish top reached from manual collect, preserve readable PKR result text, and cap particles. |
| IC01 | HUD/help icons, shared local SVG component | Author a matched original tiny SVG set: crane hook, stack/height, plain coin, risk shield, practice target, sound/music, replay, keyboard and touch hint. Consistent rounded strokes, viewBox and optical size; reuse installed Lucide icons when they fit existing shell conventions. Never generate text glyphs as bitmaps. |

## E. Complete original sound pack

No source recordings or external sound library is required. ChatGPT must author scripts/generate-tower-crash-audio.mjs or equivalent deterministic local synthesizer, then render actual audio and audition it. Web Audio synthesis is an acceptable runtime alternative for adaptive short cues, but music/ambience should have reproducible outputs or deterministic score definitions.

### Shared audio production prompt

~~~text
Create a reproducible original sound pack for Nex11 Tower Crash using synthesis
and DSP only. Author code; do not fetch stock sounds, sample songs, or ask for
recordings. Use seeded noise, sine/triangle oscillators, filtered noise, resonant
metal partials, small pitch envelopes, soft saturation, short delay/reverb and
click-free fade envelopes. Write real PCM WAV files, 44.1kHz, 16-bit, mono by
default. Loop boundaries must align and have no clicks or volume jumps.

The sound is cheerful, solid and construction-themed: little cable/metal noises,
weighty but friendly block landings, bright precise success chimes, a satisfying
non-frightening collapse and restrained upbeat background music. No voices,
speech, licensed melody, piercing whistles or loud alarm sounds. Keep short
effects clear over quiet music, leave headroom, remove DC, normalise safely,
and measure peak amplitude. Implement each cue recipe below with separate files
and a machine-readable manifest of duration, gain, loop points and source seed.
~~~

Paths in this table are relative to public/sounds/tower-crash/. Names ending -N denote the explicit listed variants, not an unlimited asset family.

| ID / output | Duration | Exact cue-generation recipe | Trigger |
|---|---:|---|---|
| S01 button.wav | 0.07s | Very short wooden/metal tactile tick: a 600→300Hz triangle with 4ms attack/45ms decay plus a tiny high-passed noise transient; soft, no harsh click. | Accepted UI press; avoid double-playing shared click |
| S02 crane-loop.wav | 1.6s loop | Quiet mechanical cable ambience: filtered low-level noise, 120Hz hum, sparse resonant metallic 750/1190Hz partials and slow tremolo; crossfade loop to exact alignment. | Only while the crane actively presents/repositions a block |
| S03 release.wav | 0.14s | Clean metal latch clink: 1300/2100/3400Hz damped partials over a tiny noise burst; 2ms attack, rapid decay; no ringing tail over 200ms. | Hook detaches after server result is known / practice release |
| S04 fall.wav | 0.45s | Air whoosh using band-pass noise sweeping 1800→350Hz with rising then falling amplitude; no comical slide whistle. | Falling block; stop/fade at early impact |
| S05 land-1.wav, land-2.wav, land-3.wav | 0.32s each | Substantial layered thud: 95→48Hz sine body, 500Hz filtered noise knock, small 1000/1700Hz damped metal resonances. Three deterministic variations within ±6% pitch and ±15% decay. Roll off sub-bass below ~40Hz. | Actual successful contact; choose cosmetic variant independently from outcome RNG |
| S06 perfect.wav | 0.36s | Bright compact major-chord shimmer: D5/F#5/A5 bell-like partials in a fast upward arpeggio, short decay, tiny stereo effect only if supported; tame upper frequencies. | Practice perfect contact only |
| S07 combo.wav or generated score | 0.18s base | Short triangle/bell ping on D-major scale degrees, raising pitch with combo up to 10. Generate a base sample plus an explicit pitch map or synthesize with the shared manager. Do not make ten uncontrolled overlapping voices. | Practice combo increment |
| S08 collect.wav | 1.20s | Original four-note D5/F#5/A5/D6 ascending collect phrase, a soft warm chord bed, tiny synthesized coin ticks and a gently falling sparkle tail. Strong start, clear finish, no voice. | Confirmed manual collect |
| S09 crash.wav | 0.95s | Friendly structural collapse: short low thud, descending damped metallic groan from resonant noise, 3–5 staggered small impacts, filtered dusty tail. No explosion, scream or alarm. | First collapse contact after a confirmed loss / practice miss |
| S10 debris-1.wav, debris-2.wav | 0.28s each | Two sparse tiny metal/wood taps and filtered dust noise, much quieter than primary landing. Different deterministic spacing/pitch. | Limited secondary collapse bounces |
| S11 top-reached.wav | 1.60s | Original brighter extension of the collect motif with D4/A4 pad, D5/F#5/A5/E6/D6 short bell phrase and a final soft resolved chord; restrained celebratory energy. | Cap/top auto-collect; not played together with full collect cue |
| S12 error.wav | 0.18s | Quiet two-note neutral descending 330→294Hz marimba-like cue with short soft envelope; informative, never an aggressive buzzer. | Recoverable invalid command / error once per event |
| S13 ambience.wav | 8s loop | Very quiet open-air site bed: filtered broad-band air movement, distant low mechanical hum, sparse original tiny metallic ticks, no recognisable people/traffic recordings. No sudden events. Crossfade to seamless loop. | Foreground scene after user audio unlock |
| S14 music.wav | 20s loop | Original 8 bars in 4/4 at 96 BPM. D-major light construction groove: soft muted mallet/pluck, warm simple bass, low-volume shaker from filtered noise, sparse major/suspended harmony. Compose a fresh motif; no resemblance request to any song. Leave gaps for landings. Exact bar-aligned looping and gentle final-to-first resolution. | Background music when enabled |

The pack contains **17 exported audio files** if S07 uses a base sample: S01–S04 = 4; S05 = 3; S06–S09 = 4; S10 = 2; S11–S14 = 4. An adaptive synthesized combo cue can replace its base sample if its score and playback are reproducible.

### Adaptive mix and sound QA

- Suggested relative starting gains: button .25, crane .10, release .30, fall .20, land .65, perfect .40, combo .25, collect .65, crash .55, debris .18, top .65, error .20, ambience .07, music .12. These multiply the user's settings; tune by ear.
- Peak ceiling for files ≤−1dBFS; no clipping in a worst-case mixed impact; very short fades at start/end; no DC offset or tiny sounds amplified into loud noise by indiscriminate normalisation.
- Limit total simultaneous effect voices to 6, at most one crane loop, one ambience loop and one music loop. Duck music briefly during land/collect/crash; do not restart a full loop on every render.
- Ambience/crane are scene SFX, music uses bgMusic. Master mute affects both. Optional vibration always checks the saved vibration preference.
- Start on a gesture through the existing audio manager; no forced autoplay or repeated unlock prompts. Stop/fade loops when leaving the game or hiding the tab, and never interrupt another game's background after it has taken ownership.
- Render and listen to all files, including both seams of each loop. Check phone speaker and headphones when accessible. No claim that a naturalistic recording exists if the sound is synthesized.
- Extend shared audio facilities carefully for layer ownership and overlap; a local adapter should release only Tower Crash's nodes. The current shared manager supports a single background element, so decide whether ambience/crane use managed effect loops or a small shared extension before wiring.

## F. Machine-readable manifest and acceptance

Create a tracked manifest, for example lib/games/tower-crash-assets.json, containing all runtime file paths, IDs, dimensions/UVs, alpha expectations, byte size, generation prompt ID/version and optional audio duration/loop points. Record procedural assets with their module/export instead of a nonexistent image path. Build a focused asset verifier that checks every listed runtime file, dimensions where applicable, nonzero audio duration, valid alpha, total bytes and required path references. Do not verify against temp-tool URLs.

Generation order:

1. Generate F00 and self-review the style and scene hierarchy.
2. Generate BG01–BG04 and TX01–TX03 individually, using the same art reference.
3. Implement G01–G06; place actual block/crane/platform models into the background layers and tune the camera.
4. Implement U01–U03, FX01–FX05 and IC01 with real state/commands.
5. Produce and listen to S01–S14, all 17 files or documented equivalent adaptive cues; wire each trigger.
6. Generate MK01–MK04 after the in-game scene has a stable identity, then optimise and register the runtime art.
7. Run asset checks and capture idle, landing, tall tower, collect, collapse, practice perfect, desktop/mobile and fallback. Rework any inconsistent asset; do not call a manifest complete when its files are missing.

The finished asset set includes all listed imagery, production geometry/materials, animated effects, UI/icons, 17 audio outputs/adaptive equivalents, and their reproducible prompts. No user contribution is required.
