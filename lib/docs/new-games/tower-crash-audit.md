# Tower Crash implementation audit

Updated 30 October 2026. Scope: the local Nex11 implementation and the user-confirmed development/test database.

## Result

Tower Crash now uses the generated Three.js artwork and models in the actual game. The scene fills the available viewport on desktop and phones. A translucent **Controls** button opens mode, stake, risk, quality, and sound settings. Main play buttons stay on the scene. Rules use short sections and history uses pages; the game and controls need no scrolling.

## Issues repaired

| Issue found | Repair |
| --- | --- |
| All three Tower Crash database tables were absent | Applied the authorized `0016_tower_crash.sql` migration and registered its hash after verifying preceding migrations. |
| Flat fallback rendering was used as the primary scene | Connected the real textured models, crane/hook, background layers, foundation, props, pooled effects, and camera tracking. |
| Narrow or short screens clipped controls | Replaced the side panel with a viewport-sized scene and an accessible controls overlay. |
| The landing area could fall behind the action buttons | Adjusted the camera and height-dependent tower following. |
| Money controls could become available after an uncertain request | Store an operation before sending it; retain its request ID and disable new money commands until recovery resolves it. |
| Older request receipts could restore an obsolete round state | Replays return the latest owned round state; recovery reports whether the request was accepted. |
| Preparing the same request concurrently could race | Serialize preparation requests on the wallet row, consistently with start/build/collect. |
| Balance conversion could lose cents on large numbers | Parse stored database decimals directly into integer minor units. |
| The client seed did not affect the draw | New preparations commit the `hmac-context-v2` scheme; HMAC binds client seed, nonce and purpose, using an exact 53-bit sample. Legacy rounds retain their original draw scheme. |
| Invalid risks could match inherited object properties | Validate own risk keys and runtime action inputs. |
| Database failures could expose internal error details | Return allowlisted error codes and generic service failures. |
| Keyboard input was blocked by closed dialogs or the outer lobby dialog | Exclude the outer game container, make closed sheets inert, and detect actual open dialogs. |
| Escape also opened the lobby exit prompt | Handle practice Escape before the lobby shortcut and preserve saved-round exit handling. |
| Focus could escape into the lobby or closed sheets | Add focus containment, Escape handling and focus restoration. Label sound sliders and vibration controls. |
| Practice scoring and repeated inputs were inconsistent | Use the tested placement/support model, 100 + 50 × perfect combo scoring, a combo cap of 10, and an immediate input guard. |
| Hidden tabs could advance the drop clock | Pause the animation clock and practice movement; require intentional resume after leaving the page. |
| Sound loops could outlive the game | Own and dispose the Tower loops and scoped effects, respecting shared mute/music/SFX settings. |
| Active history could look like settled zero profit | Show “In progress”, preserve cents, and display the stored four-decimal multiplier. |
| Install prompts could cover the game | Defer the automatic install prompt while a game is open. |
| Production build failed in the existing monitor page's font loader | Preserve Orbitron using the official local font file and its SIL OFL license. |

## Verification

The database harness runs the actual TypeScript actions and real database transactions. Authentication identity, availability and probability boundaries are explicit test stubs. The harness uses separate temporary profiles/wallets, controls only its own preparation seeds, and cleans up its exact fixture IDs. It does not wager from the signed-in browser wallet.

`artifacts/tower-crash-audit/database.json` records 17 passing groups covering concurrent preparation/start/build/collect, single debit and settlement, exact counters and ledger entries, receipt recovery, stale versions, request conflicts, ownership, seed verification, automatic floor-20 collection, competing active starts, first-build loss, large decimal balances, locked/insufficient wallets, and expired preparations. Cleanup passed. Three additional fault/maintenance groups in faults.json passed: failures injected after all start or collect writes roll back the whole transaction, same-key retries settle once, and maintenance blocks new wagers while existing rounds and accepted replays remain available. There are 20 passing database groups in total. Direct browser-role SELECT access to the three Tower tables and game_rounds was also verified denied, with row security enabled.

`verify:tower:runtime` executes actual game modules, including integer multipliers/caps, payout rounding, invalid inputs, HMAC context separation and sample range, commitment binding, practice scoring/support, paused animation timing and public secret redaction. Static route/integration checks also pass.

The asset ZIP round-trip still passes: 74 entries, current source hashes, distinct loading/promotion files, and complete rebuild inputs. No replacement raster artwork was required.

Final browser measurements and screenshots are in `artifacts/tower-crash-audit/`. The browser checks include real authenticated loading, settings, stake validation, risk choices, practice drop/results, keyboard input, pause/resume, dialog focus, rules, history, high/low rendering, mute, reset, and cashier open/close. The cashier was not submitted.

No-scroll measurements passed for nominal 320×568, 390×844, 768×1024, 844×390 and 1365×585/641 viewports. The measurements record no scroll containers, no clipped dialog content and no buttons outside the viewport. Invalid-stake overlays were checked at the smallest phone and landscape sizes. The final desktop screenshot also verifies the corrected camera/ground view. Build, TypeScript and targeted lint passed; existing unrelated Tailwind utility warnings remain.

## Reproduce

```text
npm run verify:tower:runtime
npm run verify:tower:integration
npm run assets:tower:verify-pack
npm run verify:tower:database -- --confirm-development-db
node scripts/verify-tower-crash-faults.mjs --confirm-development-db
npx tsc --noEmit
npx next build --webpack
```

Run the database command only against a designated development database. Do not run it against production. The migration was authorized only for the connected development/test environment. Production deployment, commits and pushes were not performed.

## Limits

Physical Android/iOS hardware, touch latency on real devices, speaker/headphone listening, and a sustained low-end-device performance soak have not been certified. The sound files retain their objective waveform/seam QA. Browser tests use viewport sizes rather than a claim of physical-device coverage. A real wager was not submitted from the signed-in browser account; money actions were exercised through the isolated development fixtures described above.
