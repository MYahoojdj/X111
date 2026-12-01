# Tower Crash implementation status

Updated 30 October 2026. Implemented and audited locally; no external deployment or commit was made.

## Finished behavior

- [x] Full viewport scene on desktop and phones, with no scrolling in the game or controls.
- [x] Translucent Controls button opens mode, stake, risk, quality and sound settings.
- [x] Build/Collect and practice Drop remain on the scene; landing area stays visible.
- [x] Actual generated textured Three.js blocks, crane/hook, background layers, foundation, props, dust, glints, collapse and collect effects are connected.
- [x] Separate timing practice with support/stability checks, score, capped perfect combos, best score, pause and reset.
- [x] Keyboard, mouse and tap input, repeated-input guard, menu focus containment, Escape handling and viewport zoom support.
- [x] Compact rules sections and paginated history. Active wagers display In progress and money records preserve cents.
- [x] Durable money operation IDs, accepted-request recovery, current-state replays and cross-tab recovery.
- [x] Server-side stake debit, versioned build/collect, one settlement, exact integer accounting and owned completed-round verification.
- [x] New draw scheme binds client seed, nonce and purpose. Legacy rounds preserve their original scheme.
- [x] Scoped audio ownership, shared mute/settings, hidden-tab clock handling and cleanup.
- [x] Install prompts do not cover an active game.

## Verification

- Production build, TypeScript, targeted lint and actual-source runtime checks passed.
- 20 real development-database test groups passed, including races, replay, ownership, exact ledger/counters, caps, large decimals, locked wallets, expiry, injected rollback and maintenance behavior. All temporary fixtures were cleaned up.
- Row security is enabled and direct anon/authenticated SELECT access is denied on the three Tower tables and game_rounds.
- Asset pack/ZIP round-trip passed for 74 files; no replacement raster art was needed.
- Authenticated browser checks and no-scroll measurements cover small phones, portrait, tablet, landscape and desktop. Evidence is in artifacts/tower-crash-audit/browser.json.
- Physical-device testing and speaker/headphone audition remain manual checks; the audio retains objective waveform/seam QA.

## Database and review state

The user explicitly confirmed the connected database is development/test. Migration 0016_tower_crash.sql was applied and registered after verifying earlier migration history. The connected Tower Crash registry row was already live; its availability was not changed during this audit.

The review preview runs the built app at http://localhost:3000/?game=tower-crash. It is a local preview, not a production deployment. For editing, stop this preview before restarting the usual development server. Preview process/build details are in artifacts/tower-crash-audit/checks.json.

See tower-crash-audit.md for findings, checks, commands and remaining test limits.
