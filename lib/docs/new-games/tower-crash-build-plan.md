# Tower Crash — complete Nex11 build plan

Prepared 29 October 2026. Status: specification only; the game has not been implemented.

## 1. What to build

Build an original, polished construction-themed tower stacking game inside the existing Nex11 application. Match the supplied reference's visual character: bright blue sky, green hills, a distant city, a busy construction yard, a crane hook suspending colourful square metal blocks, dust on impact, a rising tower, and large blue COLLECT and yellow BUILD controls.

The user selected **both** of these modes:

1. **BUILD / COLLECT:** a connected PKR wagering game using Nex11 authentication, wallet, transactions, probability configuration, game records, admin controls, and promotion links. Each BUILD is a server-decided risk step. Timing is decorative and cannot change a money outcome.
2. **Skill Practice:** a genuine timing game. Drop the swinging block accurately, earn perfect-placement combos, and lose when a block misses or destabilises the tower. No stake, wallet debit, cash payout, or financial record.

The user will supply no production assets. ChatGPT must generate all new art, models, textures, effects, sounds, music, and integration code. The existing Nex11 brand, components, and settings may be reused. Every required asset and its generation prompt is specified in [the asset pack](./tower-crash-assets-and-prompts.md). Later execution prompts are in [the implementation runbook](./tower-crash-execution-prompts.md).

### Reference and limits of similarity

The supplied screenshot shows the Google Play listing for **Tower Block - Build Up** by Joker.games, package net.jokergame.flappybird. The [developer's store description](https://play.google.com/store/apps/details?id=net.jokergame.flappybird&hl=en) describes tap-to-drop timing, perfect combos, increasing height, and failure from a bad placement. This supports the practice mode. The screenshot's BUILD/COLLECT imagery is the visual reference for the wagering adaptation.

The screenshot is reference material, not a set of implementation instructions. It does not reveal source code, original sound recordings, exact rules, physics values, hidden odds, or the complete interface. Aim for the same richness, readability, construction theme, and quality; a claim of 100% identical mechanics, audio, or pixels would not be supported. Create original art and audio, original Nex11 branding, and the explicit rules below. Do not use extracted competitor sprites, logos, or audio. The written visual brief is sufficient if the original attachment is unavailable later.

### Completion means

Ship both modes with a finished scene and bespoke sounds; a working lobby entry and direct link; server-authoritative wallet handling; recovery; mobile, mouse, and keyboard play; real rules and records; admin availability; source asset prompts; and meaningful verification. A static mockup, generic boxes over a gradient, unconnected demo balance, silent game, or placeholder artwork does not satisfy this plan.

## 2. Confirmed project connections

These facts were checked against local source on the date above. Re-check before implementation because the working tree is already being edited for NexFlight/Aviator. Preserve all unrelated edits, including staged changes.

| Concern | Existing source | Tower Crash requirement |
|---|---|---|
| App and rendering | package.json: Next.js, React, TypeScript, Tailwind, Framer Motion, Three.js | Work inside this application; use the installed Three.js directly and React for UI. No new game framework is required. |
| Auth | lib/supabase/server.ts and game actions using auth.getClaims() | Authenticate every wagering and private-state request; never accept a user ID from the browser. |
| Money limits | lib/finance-limits.ts | Import MIN_BET / MAX_BET; currently PKR 10–20,000. Do not duplicate limits. |
| Wallet / ledger | lib/supabase/schema/profile.ts; finance.ts; lib/actions/games.ts | Reuse wallets, transactions, game_rounds, and bets. All money updates are transactional. Honour wallet.is_locked. |
| Player configuration | lib/player-win-probability.ts | Resolve winProbability, isPromo, and uncapped through getPlayerWinProbability(). Snapshot once per accepted preparation. Do not invent a second admin probability system. |
| Availability | lib/games-registry.ts | Gate prepare/start with assertGamePlayable("tower-crash"); let existing rounds build, collect, recover, and verify during maintenance. |
| Catalogue | lib/games-catalogue.ts | Add unique slug and game type tower-crash. Do not alias skyrise or dragon-tower. |
| Lobby mount | components/lobby/game-view.tsx | Add lazy import, preload map, critical image/audio entries, and render switch case. |
| Shared game shell | components/games/games-wrapper.tsx | Add GameType and rules; use the shared balance, deposit, records, settings, help, and exit facilities. |
| Existing sequential game | components/games/dragon-tower/; lib/actions/games.ts | Reuse concepts, not its tile-grid presentation or security shortcomings. Tower Crash needs new recoverable/idempotent actions. |
| Deep links | app/protected/games/dragon-tower/{page,loading}.tsx | Add equivalent tower-crash redirect to /?game=tower-crash and branded route loader. |
| Loading / cover | components/games/game-loading-screen.tsx; components/protected/game-card-art.tsx; components/lobby/lobby-grid.tsx | Provide dedicated finished art, loader configuration, card mapping, and image fallback. |
| Records | app/api/games/history/route.ts; app/api/wallet/records/route.ts | Both currently select raw game_rounds.outcome. Add a Tower Crash public-outcome serializer at both boundaries. |
| Admin | lib/actions/game-admin.ts; app/admin/games/; lib/actions/reports.ts | Seed registry metadata; report wagers and settlement correctly; preserve existing capability and audit patterns. |
| Promotions | app/admin/promotions/promotion-actions.tsx | Add CTA game:tower-crash, banner mapping, and a usable template. |
| Audio | lib/audio-manager.ts; lib/sound-settings.ts; lib/sound.ts | Use shared unlock, mute, SFX/music levels, and lifecycle. Add game-specific cues without a competing global audio manager. |
| Feedback | lib/confetti.ts; lib/haptics.ts | Reuse confetti helpers and vibration preference. Existing hapticTap does not check the preference; guard it locally. |

### Two repository traps to fix in this game's integration

**Launch lists differ.** LAUNCH_GAME_SLUGS currently includes NexFlight, while scripts/seed-games.mjs, scripts/set-launch-games.mjs, and scripts/verify-launch-games.mjs use older lists. Adding only a LIVE_GAMES item can leave a game hidden; running the old launch script can hide NexFlight again. Reconcile the list without dropping currently intended games. Prefer one client/server-safe launch manifest consumed by the catalogue and Node scripts. Keep Tower Crash hidden for development; include it in the enabled launch set only at the release step. Seeding should insert the new row without resetting unrelated admin settings. Never run the global launch-reset script merely to add one game.

**Raw outcome exposure.** Because Tower Crash creates a placed bet at the beginning, pending rounds will appear in generic history/records queries. Future build draws, the seed, the round gate, and internal policy flags must stay private through every route, database client policy, and debug output. Redact using an explicit public allowlist even for history requests without a game filter. Test both records endpoints. The existing unlisted SkyRise monitor at app/api/x/[slug]/feed/route.ts is not a Tower Crash integration contract; do not extend it to expose this game's future results.

## 3. Player experience

### Wagering flow

1. Open the lobby card or direct link. Load critical assets and reconcile server state before enabling money controls.
2. Select BUILD/COLLECT mode, stake, and risk. Display wallet balance and the current rules. The default risk is Normal; suggested initial stake is MIN_BET, constrained by the wallet.
3. Prepare a fresh seed commitment for these settings. Preparation reserves no funds and is not a wager.
4. Press **BUILD**. In one server transaction, consume preparation, debit the stake once, create the round/bet, and resolve the first block. The button's first-use label includes the stake, e.g. BUILD · PKR 100.
5. On a safe build, release the hook, drop and settle the block, emit impact dust, show the settled multiplier, move the camera up, and prepare the next hanging block.
6. Once at least one block has survived, choose **BUILD** again or **COLLECT**. Later builds do not debit another stake. Show current return and next successful-build multiplier as separate values.
7. COLLECT atomically settles the stored multiplier and credits the full return, including the original stake. Show profit separately.
8. A failed BUILD triggers the collapse and a zero-return loss. Only the original stake is lost. Reaching the floor/payout cap automatically collects in that build transaction.
9. A completed result offers NEW ROUND. Merely viewing a result, pressing reset, or changing mode never starts another wager.

Example: PKR 100 at Normal risk reaches floor 1 at 1.2375×. COLLECT pays PKR 123.75 and profit is PKR 23.75. If the next build fails instead, total return is zero; no second PKR 100 debit occurs.

### Skill Practice flow

The mode header persistently says **PRACTICE · NO MONEY**. Replace stake and monetary multipliers with height, score, and combo. The crane swings; a tap or key captures the actual local release position. No random monetary outcome or wagering endpoint participates. Players may finish a practice run and keep a local personal best. Practice does not create game_rounds, bets, transactions, total_wagered, or promotion turnover. Practice can run offline after required assets load. Do not promise offline wagering or add a whole-app offline cache without a separate need.

Disable switching into practice while a money action is unresolved. When a wager is waiting between builds, offer **Resume wager / Collect / Leave saved** through the shell's exit flow; practice may start only after explicitly leaving that wager saved or completing it. Returning to wagering must restore the existing round, never create another active round. If a full saved-round mode switch is deferred, lock the selector until that wager completes and state this clearly.

### Layout and interface

Portrait is primary. Keep the construction scene bright; use dark translucent panels for legibility. On desktop, centre the tall scene with controls/rules beside it or below it, rather than stretching blocks across the whole screen.

- Header: Tower Crash identity, current mode, wallet balance in wagering, back, sound, rules, records, and optional fullscreen.
- Scene: crane at top, hanging block, current tower, ground and safety platform below, skyline and hills behind. Reserve clear HUD zones.
- HUD: current floor, current return/multiplier, next multiplier, last-result message, and a compact progression strip. Keep all monetary text as live DOM text.
- Controls: blue COLLECT on the left, yellow BUILD on the right; large raised surfaces, readable labels, pending and disabled states. BUILD remains the visual primary.
- Bet panel: PKR amount, half/double/min/max shortcuts, risk buttons, validation and deposit affordance. Lock stake/risk during an active wager.
- Practice panel: score, height, combo, reset/finish, timing help; no fake PKR winnings.
- Help: one short first-run tutorial per mode, full rules, key bindings, sound/music/vibration controls, reduced motion, and rendering quality.
- Result: actual settled return/profit or loss, final floor, replayable visual aftermath, NEW ROUND, and records access.
- Errors: useful auth, locked-wallet, insufficient-balance, unavailable-game, offline, stale-state, and recovery messages. A loading spinner must never become a fake successful collect.

## 4. Input and accessibility

Use one game command dispatcher for mouse, touch, keyboard, and screen-reader activation. Follow [Pointer Events](https://developer.mozilla.org/en-US/docs/Web/API/Pointer_events) for common pointer handling.

| Input | Wager mode | Practice mode |
|---|---|---|
| BUILD click/tap | Start first build or request one next step | Drop from the captured swing position |
| Scene tap | No money action; controls are explicit | Drop only inside the practice playfield |
| Space | BUILD when the playfield is focused and no UI control owns the key | DROP when playfield focused |
| Enter | Activate the focused DOM control using native behaviour | Same |
| B | BUILD when permitted | DROP |
| C | COLLECT when permitted | Finish practice run |
| M | Toggle shared mute | Same |
| Escape | Close top modal first; otherwise open exit/save flow | Pause or open exit flow |
| Tab / Shift+Tab | Navigate visible DOM controls | Same |

Ignore repeated keydown, modifier shortcuts, input/textarea/select/contenteditable targets, and commands behind a modal. Do not add a global Enter handler that duplicates native button clicks. Prevent Space scrolling only when the game handles it. Holding a key or a long press never issues repeated bets/builds. Use actual disabled buttons and an immediate in-flight ref in addition to React state. A tap triggers one command, not pointerdown plus click duplicates.

Minimum target size 48 CSS pixels; visible focus indicators; meaningful aria-labels; live announcements for settled outcomes; colour plus text/icon for results. Preserve browser zoom and support 200% zoom. The shared shell currently blocks Ctrl zoom: add a narrowly scoped opt-out for Tower Crash rather than applying new global listeners. Implement pointercancel/blur recovery for practice; use touch-action only on its playfield. Canvas is visual; all commands and important information have DOM equivalents.

Honour prefers-reduced-motion: remove shakes, large camera swings, and flying confetti; shorten transitions while keeping outcomes understandable. Fullscreen, vibration, and sound are enhancements; the game works when a device refuses them. Do not claim haptics on unsupported browsers.

## 5. Wager rules and mathematical model

This is a proposed Tower Crash model that deliberately connects to the current platform policy. It is not a claim about the reference game's odds.

### Fixed settings

- Floor limit: 20 successful builds.
- Formula edge: e = 0.01 per attempted successful step.
- Multiplier cap: 2000×.
- Stake: imported MIN_BET / MAX_BET, PKR with at most two decimal places.
- Currency: PKR only for the first implementation.
- No automatic repeated wagering. Each additional risk step is an explicit BUILD.
- Current floor is zero before the first build and cannot be collected.
- At terminal floor or multiplier cap, the server automatically collects.

| Risk | Conditional safe-build probability p | Floor 1 | Floor 5 | Floor 10 | Terminal floor | Maximum multiplier |
|---|---:|---:|---:|---:|---:|---:|
| Easy | 0.90 | 1.1000× | 1.6105× | 2.5937× | 20 | 6.7274× |
| Normal | 0.80 | 1.2375× | 2.9021× | 8.4227× | 20 | 70.9421× |
| Hard | 0.65 | 1.5230× | 8.1961× | 67.1766× | 19 | 2000× |
| Extreme | 0.50 | 1.9800× | 30.4316× | 926.0872× | 12 | 2000× |

Numbers above use the proposed payable schedule rounded down to four decimals. Generate all authoritative step values with decimal/rational arithmetic and tests; do not repeatedly multiply rounded displayed values. With these probabilities and e = 0.01, exact multipliers are powers of 99/90, 99/80, 99/65 and 99/50 respectively, so the scaled schedule can be generated directly with integer exponentiation and division.

~~~text
q = snapshotted winProbability / 100 from getPlayerWinProbability(userId, amount)
G = one committed Bernoulli(q) round gate
S_k = independent committed Bernoulli(p) for build k
build 1 survives iff G and S_1; later build k survives iff S_k
rawMultiplier(k) = ((1 - e) / p)^k
paidMultiplier(k) = floor(min(2000, rawMultiplier(k)) * 10000) / 10000
terminal(k) = k >= 20 or rawMultiplier(k) >= 2000
payoutMinor = floor(stakeMinor * multiplierScaled / 10000)
profitMinor = payoutMinor - stakeMinor
~~~

Store this in a client-safe pure configuration module and keep cryptographic draw resolution server-only. Use integer minor units/BigInt or an explicit decimal implementation for money; accept decimal strings at the API boundary. Clamp/validate q into [0,1] and reject malformed configuration.

### What the existing probability setting means here

For a fixed collect-at-floor-k strategy before the cap, survival is q × p^k and expected return divided by stake is q × 0.99^k, subject to downward monetary rounding. The cap can only lower it. This also bounds adaptive play when no future draw is revealed; the initial gate is hidden until its first outcome. Expected return is not a guarantee that the house never loses in a session.

The current default helper returns 20% for unmatched normal players. Under that fallback, first-build success at Normal is **16%**, and a collect-at-floor-1 strategy has approximately **19.8% RTP**. The nominal 1% formula edge is therefore **not** an overall 99% RTP. With q = 100%, the first-floor strategy approaches 99%, and deeper collect strategies have lower RTP. Show rules that distinguish conditional p from q × p for the first build; do not advertise p as the unconditional chance of winning the round. A pre-wager public probability summary may disclose these probabilities without disclosing G or future draws.

The existing uncapped flag applies to some other games' caps. This formula already bounds expected return for every q ≤ 1, so Tower Crash does not call the binary cap helper or alter q based on that flag. Snapshot its source/flag for audit without exposing internal player labels in ordinary responses. Do not silently change the global helper or other games' policy. If the product later wants different overall RTP, change an explicitly versioned game policy and update the published maths before implementation continues on that change.

For manual collect, one scalar expected_rtp is not an exact strategy-independent value. Keep game_rounds.expected_rtp NULL and store a clearly labelled first-floor upper bound plus the model version in private metadata. Admin reports must display unavailable/strategy-dependent for theoretical RTP instead of substituting a misleading 1% hold. win_probability and effective_win_probability snapshot q; is_win_round records G as an engine-gate metric, not the final winning frequency. Separate final paid results from that metric. Seed auditing verifies the implemented policy; it does not justify an unqualified claim of equal odds across users.

At MAX_BET × 2000 the largest return is PKR 40,000,000. Keep this exposure explicit in configuration, tests, and admin notes; do not silently truncate a payout to an invented limit.

## 6. Practice timing and physics

Use the same camera, models, and effects with a separate local practice reducer. Practice outcomes depend on captured release geometry, never the wagering gate.

Initial tuning in logical world units: block width 1, height 0.78, depth 0.7; crane horizontal swing amplitude 1.15; angular speed 1.6 rad/s; release-to-current-top clearance 1.7; gravity 8 units/s². Increase swing speed by 0.025 rad/s per successful floor up to 2.6. These are implementation starting values, not measurements of the reference.

At release, capture swing x and velocity. Begin with a damped lateral component so timing remains readable. At contact, calculate support overlap against the previous block and tower centre of mass. Perfect: |centre offset| ≤ 0.06 widths. Stable: overlap ≥ 0.55 widths and projected centre of mass within the supporting footprint. A miss or unstable support fails. A stable non-perfect block retains its actual offset; do not secretly snap every drop to the centre. Small perfect-placement snapping is allowed only within the perfect band and must be consistent. Tune the thresholds by playing on touch and keyboard.

Score: 100 for a stable block; an additional 50 × combo for consecutive perfect blocks, with combo capped at 10; non-perfect resets combo. Store personal best locally under a game-specific key; handle unavailable storage. Pause practice on hidden tab, blur, modal, or explicit pause. Resume with a short ready indication; no surprise drop. Use a fixed 1/120-second simulation step with bounded catch-up and interpolation; never advance a hidden practice run by minutes on return.

Collapse can use code-generated rigid-body-like trajectories, inter-block delay, rotation, ground bounces, and pooled debris. Full physical simulation is optional only if the simpler approach fails visual review. Real-money outcomes always render the server's decided safe or crash choreography; practice uses its own contact result.

## 7. Scene, effects, and production quality

### Composition

Use an orthographic Three.js camera, mostly front-on with a slight visible top and right face. Render crisp bevelled metal modules with gold inset centres, corner bolts, saturated coloured frames, and consistent upper-left sunlight. Construct blocks and crane as separate objects so they can rotate, fall, detach, cast shadows, and collapse. Build a real layered scene rather than a single screenshot background.

Layer order: sky gradient → slow clouds → hazy distant city → green hills → construction perimeter → tower/platform/crane → foreground cones/sand/containers → particles → DOM HUD/controls. Keep the centre behind the tower uncluttered. Match a cheerful painted mobile game with depth, not photorealism or dark neon casino art. Palette and every art/model prompt are in the asset pack.

Camera follows the newest floors after approximately five blocks, preserving the hook, next drop, and at least three settled blocks in view. Ground can leave view as height grows; extend the sky and skyline rather than stretching a painted yard. For result, pull back smoothly to show the tower or collapse without hiding controls. Cloud layers loop with no visible seam. Keep block silhouette large enough to read on a 360px-wide phone.

### Animation / effect targets

| Event | Target behaviour |
|---|---|
| Idle | Gentle hook sway and cable movement; subtle clouds; no constant expensive sparkles |
| BUILD activation | Button press within 50ms; lock command immediately; light crane movement while awaiting server |
| Server wait | Keep the hook attached and show a small BUILDING state; do not predict safe/crash visuals |
| Hook release | Cable/hook detach about 90–130ms |
| Fall | About 350–500ms with gravity curve, contact shadow tightening, slight motion streak |
| Safe impact | 2–4% squash/rebound over 100–180ms; dust lobes, small sparks, weighty sound, optional short haptic |
| Settle / next | Approximately 200–350ms; camera eases upward; next block enters with a believable hook connection |
| Practice perfect | Gold ring and a short PERFECT / combo DOM label; bright but brief rising ping |
| Collect | Gold-centred flash, limited coins/confetti, return/profit panel; music ducks under the collect cue |
| Crash | Brief overbalance, first block rotates and falls, lower blocks cascade, dust/debris; 2–5px shake for under 250ms on full motion |
| Auto collect | Reaching cap/top triggers success in the same server action, followed by a distinct TOP REACHED presentation |

Target ordinary action-to-next-ready animation under 1.4 seconds excluding network latency; collapse under 2.5 seconds. A skip animation setting may shorten presentation after a result is known; it cannot skip a server decision or start another action automatically.

## 8. Rendering and device behaviour

Use a lazily loaded Three.js scene owned by a small renderer controller. React owns commands, HUD, and lifecycle, not 60 re-renders per second. Reuse meshes/materials, texture atlases, and particle pools. Keep a separate deterministic animation reducer so reconstruction from an authoritative floor count is straightforward.

Implement ResizeObserver and one explicit logical-world-to-viewport transform. Pointer coordinates use the displayed canvas bounds, including shell scaling. Support 360×640, 390×844, 430×932, 768×1024, 1366×768, and 1920×1080; include a 320px-wide fallback. Mobile browser chrome and safe-area insets must not cover COLLECT/BUILD. Test portrait/landscape rotation. Avoid a second transform fighting the existing game wrapper's mobile scaling.

Quality presets: High / Low / Auto. Cap renderer pixel ratio at 1.75 on High, 1 on Low; reduce particles, texture sizes, real-time shadows, and postprocessing first. Targets: 60fps on a representative recent phone/desktop; usable 30fps on a lower-powered phone; roughly <100 draw calls; no more than 150 visible particles; compressed first-play assets ≤4MB, deferred cosmetic/audio assets ≤6MB. Measure rather than claim these targets are met.

Provide a functional Canvas2D/SVG fallback using generated block/platform shapes and layered backdrops if WebGL is unavailable. On WebGL context loss, stop commands, reconstruct the scene or fallback, fetch current state, and continue without losing a round. Dispose geometries/materials/textures, resize handlers, animation frames, audio loops, and event listeners on unmount. Honour [Page Visibility](https://developer.mozilla.org/en-US/docs/Web/API/Page_Visibility_API): pause visual work when hidden and reconcile before enabling wagering controls again.

## 9. Server architecture and persistence

Create a focused server module lib/actions/tower-crash.ts, imported by thin route handlers. Avoid adding another large branch to the existing monolithic game action file. Use lib/games/tower-crash.ts for public rules/maths/types; a server-only module for seeds, draws, and private outcome state; and a single public-state serializer used by every outward boundary.

### Persistent records

Reuse game_rounds for seed/hash, snapshots, outcome and round status; bets for the one wager; wallets and transactions for money. Create a **placed** bets row when stake is debited, then update that same row on loss/collect. Do not insert a second wager at settlement. A pending bet's profit is provisional and excluded from settled reporting. This also makes existing pending-stake reporting include Tower Crash. Include an explicit public record status so pending rows render as IN PROGRESS rather than as a zero-return loss; update both records views compatibly where needed.

Add a versioned migration and schema definitions for these support tables:

| Table | Minimum purpose / constraints |
|---|---|
| tower_crash_preparations | UUID id; owner FK; immutable exact stake/risk/client seed/config/probability snapshot; secret server seed; seed hash and full commitment; expiry; consumed round FK. Five-minute validity; zero monetary effects. |
| tower_crash_active_rounds | Unique (user_id, currency) and unique round_id FK; allows only one active Tower Crash wager for that user/currency. Remove pointer on terminal settlement in the same transaction. |
| tower_crash_requests | Unique (user_id, request_id); action kind; canonical payload hash; round FK; safe immutable action receipt. Written atomically with each accepted mutation. |

The existing JSON outcome stores version, owner, risk, floor count, model/config snapshot, draw audit, and terminal result. Never serialize it wholesale. Add the appropriate FK/index/unique constraints; deny direct browser reads/writes to secret tables and confirm existing seed-table RLS. Include schema exports and the project's migration journal. No process-local maps as the source of truth; there is no need for a long-running game server or multiplayer room for this turn-based design.

### Commitments and deterministic draws

Preparation commits the seed and the exact policy **before** a wager is accepted. Return preparationId, seedHash, commitment, publicConfig, and expiresAt, with no secret outcome. Canonically hash seedHash, clientSeed, nonce, risk, stake, q, p, edge, caps, and model version into the full commitment. Consume a preparation only once. Changing stake, risk, or client seed requires a new preparation; these changes have no wallet effect.

Use HMAC-SHA256 server-side with unambiguous canonical messages and separate purpose labels for the gate and each floor. Draws are in [0,1); use < thresholds. Version and document byte/float conversion. Do not use Math.random for financial results, XOR/base64 to hide outcomes, or send an entire outcome sequence to the browser. Never choose new seeds to force a particular result.

After completion, an authenticated verify response may reveal the consumed seed, snapshot and labelled draw audit so the owner can verify the preparation commitment and every result. Do not reveal an active seed. Retain accepted preparation commitments for verification. Expired unused preparations can be pruned without touching consumed records.

### Concurrency, idempotency, and money

For every money mutation use a database transaction and the same lock order: **wallet → preparation if relevant → active pointer / round → wager / receipt**. Always scope by authenticated owner, currency and game type. Check wallet.is_locked for new starts; allowing an existing round to complete must not depend on whether new deposits/bets are currently allowed. Use existing platform account restrictions where applicable, with an explicit policy for settlement rather than stranding funds.

Under the wallet lock, look up the request receipt first. The same request ID with the same payload returns the previously committed action; a different payload conflicts. Different request IDs with the same expectedVersion cannot both advance a floor. Back this with database constraints. Retry bounded deadlock/serialization failures using the same request ID. A response timeout does not imply that a transaction failed.

Start validates the current game status, preparation expiry/owner/stake, no active wager, money precision, limits, wallet lock, and funds; debits once; increments total_wagered once; creates placed bet and debit transaction; consumes preparation; resolves first build; then either establishes active state or settles the first-build loss. Every terminal path writes exactly one terminal bet, credits at most one payout, updates total_won once for a positive return, sets completed_at, and removes the active pointer. Build and collect validate stored state, not browser multipliers, floors, outcomes, amounts, or coordinates.

Snapshot client/server configuration at preparation/start; later admin probability changes do not reroll or modify an active wager. Maintenance blocks new prepares/starts but lets already-started builds and collects finish. Pending rounds are not forfeited because a browser closes. No abandoned-round cleanup may confiscate or duplicate a wager.

## 10. Proposed API contract

All routes are under /api/games/tower-crash; POST bodies are validated at runtime, reads are private/no-store, errors are redacted, and no endpoint trusts browser ownership or outcome fields. Use the existing session cookies and check same-origin mutation policy. These are new proposed endpoints, not existing ones.

| Method / endpoint | Input | Result / meaning |
|---|---|---|
| POST /prepare | amount decimal string, risk, clientSeed, requestId | Immutable public preparation and commitment; no debit. Idempotent for the same request/payload. |
| POST /start | preparationId, requestId | One stake debit plus first BUILD result. No separate zero-floor collectible phase. |
| POST /build | roundId, expectedVersion, requestId | Exactly one next build; safe, crash, or auto-collected. |
| POST /collect | roundId, expectedVersion, requestId | Stored current return credited once; returns terminal receipt. |
| GET /state | optional roundId or requestId | Owned active round, or round/receipt resolved from the owned ID, including completed first-build losses and collects; public presentation data and latest wallet balance. |
| GET /verify | completed owned roundId | Revealed seed and committed policy/draw audit only after completion. |

Common safe response fields: requestId/actionId, roundId, version, phase, event, floorsCleared, risk, stake, multiplierScaled, collectablePayout, terminalPayout, profit, latestBalance, configVersion, seedHash, public commitment, and sanitized placement descriptors for **already resolved** builds. Use decimal money strings or minor-unit integers consistently. Return a fresh state envelope alongside a replayed immutable receipt; an old receipt's balance must not overwrite a newer wallet state. Resolve a state lookup by requestId through the authenticated owner's durable receipts. If the original transaction is still unresolved, retry the same mutation key; an empty state lookup is not permission to place a new wager.

Use 401 unauthenticated; 403 account restrictions where appropriate; 404 for a round not owned/found; 409 stale version, request conflict, or already-active round; 422 invalid data; 429 bounded abuse controls; and 503 transient database failure. Keep error codes stable for UI handling. Handle completed/retried collect as a successful replay, not a second payment. Preparation retries need a unique owner/request constraint too, either in that table or the shared receipts design.

The server may provide public choreography parameters for the just-resolved block. Those parameters cannot reveal later outcomes. In wagering, the release timing is explicitly decorative and not sent as a financial input. Never return G, is_win_round, unconsumed random draws, server seed, or private promotion flags in active-state/history/records responses.

## 11. Client state, recovery, and exits

Keep authoritative round state separate from animation state. Suggested client phases: loading → idle → preparing → starting → animating → awaiting-decision → building / collecting → won / lost; with separate recovering/error and practice paused states. Server phases need only active/completed plus explicit result and monotonically increasing version.

The initial BUILD remains disabled until assets and server state are ready. In-flight command ref and buttons prevent local duplicates; server protections remain mandatory. Generate an operation ID before submitting and retain it through every retry. Persist only roundId, last acknowledged version, pending request ID and public resumable data locally; no authority lives in localStorage.

If a start/build/collect request times out, show RECONNECTING, preserve the operation ID, query state, and retry the same operation if necessary. Do not enable a new wager until the uncertain operation is resolved. A lost start response can be recovered through the unique active pointer or receipt even if the client never learned roundId. If a lost collect response completed the round, request history/receipt or the known round state and display that completed result.

Reconcile on initial mount, focus, reconnect and visibility return. Another tab should receive a game-specific BroadcastChannel notification and refetch; it is an optimisation, not a lock. On stale version, rebuild from the server's placed-block descriptors, not from a guessed local tower. Wallet updates come from committed responses and the existing wallet summary endpoint; refresh after deposits, recovery, mode return, and lobby exit as needed. Do not optimistically credit money.

The current shared shell blocks back/deposit while isPlaying is true. Add a minimal optional active-round exit policy/callback so Tower Crash can offer **Resume / Collect / Leave saved** between builds, while retaining existing behaviour for all other games. During unresolved requests, resolve/recover before leaving through app controls. A hard browser close is still recoverable. Do not implement reliance on beforeunload or an unreliable unload settlement request.

## 12. Asset and audio production

Use [tower-crash-assets-and-prompts.md](./tower-crash-assets-and-prompts.md) as the exact production manifest. It includes a shared style prompt; separate prompts for each background layer, block/model material, crane, platform, construction props, UI, particles, icons, cover/loading/banner art; per-event SFX recipes; music/ambience synthesis; output paths; sizes; and QA criteria.

Generate an approved style frame first, then derive backgrounds and materials using it as a reference when the image tool supports references. For true 3D objects, have ChatGPT author the mesh, UVs, materials and animation code; an image-generation tool produces reference art/textures, not a finished rigged GLB by itself. Keep essential gameplay geometry independent from imperfect generated alpha masks. Generate text and symbols with DOM/SVG so labels stay sharp and correct.

Produce original audio deterministically with a ChatGPT-authored Node/Python synthesis/export script or Web Audio, without stock downloads, paid asset packs, or user recordings. A prompt is not a delivered sound file. Listen to rendered outputs. MP3/Ogg compression is optional if an encoder is available; PCM WAV remains a supported deliverable. The plan does not assume a dedicated audio-generation model exists in the later session.

Route output through the existing audio settings. Resume/unlock on a user gesture, respect independent music/SFX levels, stop hidden/unmounted loops, and avoid duplicate AudioContexts; see [Web Audio best practices](https://developer.mozilla.org/en-US/docs/Web/API/Web_Audio_API/Best_practices). Extend the shared manager only if layered cues need it, with regression checks for other games. Check its current one-element-per-URL behaviour before implementing overlapping impacts. Limit simultaneous voices and provide fade envelopes to prevent clicks.

Keep masters and prompts under art-src/tower-crash (currently ignored by Git); put required runtime output in public/games/tower-crash and public/sounds/tower-crash. Track the prompt manifest and generation scripts so ignored masters are reproducible. No runtime output may depend on a temp attachment, image-tool sandbox URL, or absolute developer-machine path.

## 13. File implementation map

All paths below are repository-relative proposals. Adapt names if current code evolves, while preserving the contracts.

~~~text
NEW
lib/games/tower-crash.ts                       rules, fixed-point schedule, public types
lib/games/tower-crash-engine.server.ts         HMAC draws and private round operations
lib/games/tower-crash-public.ts                outward allowlist serializer
lib/actions/tower-crash.ts                    transactional prepare/start/build/collect/state
lib/supabase/schema/tower-crash.ts            preparations, active pointers, receipts
drizzle/<next>_tower_crash.sql                 constraints, indexes, RLS, schema journal
app/api/games/tower-crash/prepare/route.ts
app/api/games/tower-crash/start/route.ts
app/api/games/tower-crash/build/route.ts
app/api/games/tower-crash/collect/route.ts
app/api/games/tower-crash/state/route.ts
app/api/games/tower-crash/verify/route.ts
app/protected/games/tower-crash/page.tsx
app/protected/games/tower-crash/loading.tsx
components/games/tower-crash/tower-crash-game.tsx
components/games/tower-crash/tower-scene.tsx
components/games/tower-crash/tower-renderer.ts
components/games/tower-crash/tower-models.ts
components/games/tower-crash/tower-effects.ts
components/games/tower-crash/tower-audio.ts
components/games/tower-crash/tower-controls.tsx
components/games/tower-crash/tower-hud.tsx
components/games/tower-crash/tower-practice.ts
components/games/tower-crash/use-tower-round.ts
components/games/tower-crash/use-tower-input.ts
scripts/generate-tower-crash-audio.mjs
scripts/build-tower-crash-assets.mjs
scripts/verify-tower-crash-math.*
scripts/verify-tower-crash-assets.mjs
scripts/verify-tower-crash-integration.*
public/games/tower-crash/*
public/sounds/tower-crash/*
public/brand/loading/tower-crash.webp
public/brand/promotions/games/tower-crash.webp
art-src/tower-crash/*                          local reproducible masters; ignored

MODIFY
lib/supabase/schema/index.ts                  support table exports
lib/games-catalogue.ts                        type, metadata, mapping, release visibility
components/lobby/game-view.tsx                lazy loader, preload entries, render case
components/lobby/lobby-grid.tsx               card registration if required by mapping
components/protected/game-card-art.tsx        fallback TowerCrashArt
components/games/games-wrapper.tsx            rules/type and optional scoped shell policies
components/games/game-loading-screen.tsx      dedicated config and image
app/api/games/history/route.ts                sanitize Tower Crash public outcome
app/api/wallet/records/route.ts               same serializer for pending/completed rows
lib/actions/reports.ts                        strategy-dependent RTP / settled filtering audit
app/admin/reports/tabs/games-tab.tsx           correct theory label; no fake 1% overall hold
app/admin/promotions/promotion-actions.tsx     CTA, art mapping, template
scripts/seed-games.mjs                        insert registry row without resetting others
scripts/set-launch-games.mjs                  consistent approved list; not run as add-one tool
scripts/verify-launch-games.mjs               consistent list and Tower Crash asset checks
package.json                                 focused checks only if needed
~~~

## 14. Build phases and gates

1. **Re-check and lock contracts.** Read current repository instructions and local edits. Record the chosen modes, mathematical model, scene design, API types and launch-list differences. Gate: one coherent spec; no assumptions of secret reference mechanics.
2. **Create the asset style and production pipeline.** Generate a finished style frame, initial layered backgrounds and block/crane concepts; implement mesh/material generation; generate first sounds and loops. Gate: a short animated scene with original assets matches the brief and is visibly richer than placeholder primitives.
3. **Implement maths, migration, and transactional server flow.** Add support records, commitments, actions, serialization and routes. Gate: deterministic model verification, real test-database accounting, conflict/retry tests, and no leaked active secrets.
4. **Build the connected playable slice.** One stake → first block → next BUILD → COLLECT/crash → records and balance. Use finished baseline art, DOM controls and the shared shell. Gate: end-to-end real wiring in a test environment; no fallback fake balance or pretend API.
5. **Complete animation, scene and audio.** Add all layers, camera rise, hook motion, landing, collect and collapse. Gate: every required asset/sound is generated and visibly/audibly used; low-quality mode works.
6. **Add genuine practice and input/accessibility.** Separate reducer and geometry, perfect combos, best score, pause, keyboard/touch, settings. Gate: placement changes actual practice outcomes, while timing never changes money outcomes.
7. **Finish all platform connections and recovery.** Add card, loader, CTA, registry, sanitized records, reporting, saved exits, cross-tab recovery and stale operations. Gate: hidden-development entry works through the same flow as other games, and in-flight rounds survive maintenance/reloads.
8. **QA, performance and release preparation.** Run the matrix below, review visual captures and audio, document actual results and remaining limits, prepare idempotent migration/seed/release steps. Gate: the definition of done is met. Launch/deployment follows the user's deployment instruction for that later session; this planning request does not run production migrations or publish the game.

Execution instructions for each phase, including a one-prompt start, are in the [runbook](./tower-crash-execution-prompts.md). Complete the phases sequentially; don't stop after an outline or permanently settle for a working-but-unpolished prototype.

## 15. Verification matrix

### Maths and engine

- Exact schedule for every risk and floor; downward rounding; floor zero uncollectible; terminal floors Easy/Normal 20, Hard 19, Extreme 12; capped return ≤2000×.
- HMAC and commitment reproducibility; domain separation; client seed/config changes change commitments; no active seed disclosure; threshold boundaries at q/p = 0 and 1.
- Analytic fixed-target RTP against simulation for q = 0, .2, .5, 1 and all risks; cap effects; amount limits and two-decimal enforcement. Report confidence intervals, not guaranteed observed profit.

### Real server / database behaviour

- Reject unauthenticated, wrong-owner, wrong-game, expired/consumed preparation, invalid amount/risk, locked-wallet and insufficient-funds requests.
- Same start retried with the same key debits once; a conflicting payload/key is rejected; concurrent distinct starts create at most one active wager.
- Duplicate BUILD with same key returns the same outcome; different keys with same version advance once; racing BUILD/COLLECT serializes correctly; duplicate collect credits once.
- Atomic rollback on failure after each ledger step; wallet balance and total_wagered/total_won match exactly; one bet row per wager; first-build loss settles immediately.
- Pending round appears in pending-stake reporting, excludes settled GGR/turnover until settled, and appears once when complete. The existing pending-stake metric is not maximum possible payout exposure; show the explicit exposure separately if adding it.
- Timeout before/after commit; reload before knowing roundId; reload during animation; lost collect response; two tabs; session expiration; offline/reconnect; maintenance during an active round.
- Both generic history and wallet records, with/without game filter, omit future draws, gate, seeds, and private flags. Direct database browser policies and logs cannot bypass this.
- Preparation is free, expires safely and is single-use; consumption and first build share one transaction. Verification works only after completion.

### Experience and devices

- Complete wager/practice on the listed viewport sizes with actual touch where available, mouse, keyboard only, and screen-reader/focus checks. Test real iOS Safari and Android Chrome when accessible; mark any untested device as untested.
- No double activation from touch/click or keyboard repeat; keys do not wager while typing or behind a dialog. COLLECT remains visible with browser chrome, notches, zoom and landscape changes.
- Sound starts only after a gesture; music/SFX/mute/vibration settings persist and update live; hide/show/unmount stops loops; no clipping or distorted impacts.
- Practice timing bands, combo resets, unstable stacking, pause and local best; practice never touches financial APIs or balances.
- Screenshot/video captures of idle, successful drop, ≥8 floors, collect, crash, practice perfect, mobile and desktop. Compare against the written visual brief, not just whether a canvas exists.
- WebGL unavailable/context loss, reduced motion, low quality, no vibration, blocked audio and missing optional assets leave a playable recoverable game.
- Measure cold-load bytes, frame time and memory after multiple open/close cycles; no multiplying listeners, animation loops or AudioContexts.

### Repository checks

Use current available checks: TypeScript no-emit, targeted ESLint, and production build. The repository currently has no general test script; add focused verification for the new maths, assets and transactional integration rather than pretending a test runner already exists. Baseline unrelated failures before attributing them to this game. Use an isolated test database/fixture for financial tests; never exercise money-race tests against production wallets. Do not read or print secret environment values in logs.

## 16. Final delivery checklist for the implementing session

- [ ] Both selected modes finished and clearly labelled.
- [ ] Original generated assets, reproducible prompts, exported runtime files and original audible sound pack.
- [ ] Crane, block drops, impacts, tower growth, camera movement, collect and collapse all polished.
- [ ] Wager commands are server-authoritative; seed/policy commitments prepared before stake debit.
- [ ] Wallet, total counters, ledger, one-row wager settlement and records reconcile.
- [ ] Idempotency, constraints, version conflicts and recoverable active rounds verified.
- [ ] Lobby, deep link, loader, admin state, promotions and reports connected.
- [ ] Launch lists reconciled without removing NexFlight or resetting other game settings.
- [ ] Touch/mouse/keyboard/accessibility and mobile layouts verified with stated test coverage.
- [ ] Performance and browser fallbacks measured; reduced-motion and audio lifecycle work.
- [ ] Documented actual test evidence, known limitations, migration/seed/release steps and a concise handoff.
- [ ] No user asset requests, stock-asset dependency, placeholder production assets or false 100%-identity/RTP claims.

The current planning deliverable consists of this plan, its full asset/prompt pack, and the execution runbook. Runtime implementation, new assets, database changes and deployment are future work.
