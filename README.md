# Pulse frontend

Independent React, TypeScript, Vite and Tailwind CSS 3 player client.

## Local preview

The current preview is available at http://127.0.0.1:3002/ and uses the local API on port 3000. The Vite development proxy forwards tenant API requests to the configured backend origin.

For a fresh local run, configure the API origin and tenant ID in `src/lib/api-key.ts`, then run:

```powershell
npm ci
npm run dev
```

Use `npm run build` for the production bundle and `npm run lint` for linting. Production requests go directly to the API origin in `src/lib/api-key.ts`. The tenant ID and API origin are public frontend configuration; keep credentials out of them.

## Vercel deployment

Create a Vercel project with the repository's `FE` directory as its Root Directory. The included `vercel.json` configures the Vite build, `dist` output, and a rewrite for client-side routes. Set `API_BASE_URL` and `TENANT_ID` in `src/lib/api-key.ts` before deployment. Both values are bundled into the public frontend; do not put secrets in them.

## Cloudflare Pages deployment

The included `wrangler.jsonc` configures the Pages project name as `x111` and the build output as `dist`. For a Git-connected Pages project, set the repository root to this frontend directory, the build command to `npm run build`, and the build output directory to `dist`. Cloudflare Pages serves this Vite SPA's application routes through its default SPA fallback.

For a direct Wrangler deployment, authenticate with `npx wrangler login`, create the Pages project once with `npx wrangler pages project create x111`, then run:

```powershell
npm run build
npm run pages:deploy
```

Use `npm run pages:dev` to preview the built `dist` directory with Pages locally. Wrangler is run through `npx` and does not need to be installed as an app dependency. Set `API_BASE_URL` and `TENANT_ID` in `src/lib/api-key.ts` before deployment; these values are public browser configuration, so keep credentials and private keys out of them.

## Player features

- Sign in, registration, optional referral attribution, profile editing and sign out
- Searchable catalogue, category filters, featured games and browser navigation
- Game controls for the catalogue's fixed games, Coin Flip, Mines, Hi-Lo, Dragon Tower, Tower Crash, Plinko, Teen Patti, Dragon Tiger, SkyRise and Colour Prediction
- Wallet balances, manual deposit screenshots, withdrawal requests and activity
- Daily spin, promotions, referrals and support contacts

Game results and wallet changes come from the API. Manual deposits require operator review. Provider integrations remain deferred. Round controls retain local round references for the current browser session where the API supports them.

The staging preview uses `pulse-seed-test`. Login details are kept separately in `BE/.env.seed.local`.

## Preview limitations

The local API was started with `RUN_BUSINESS_SWEEP=false` to avoid running the shared staging tenant sweep. Colour Prediction simulates its period timer and stages wagers locally, then sends one settlement packet when the period ends; its FE does not request game state or refresh the wallet summary after settlement. The API generates the period result and settles the wallet. Legacy state requests can still settle due legacy wagers for the viewed tenant and mode. Background settlement and referral processing require the normal worker in a suitable environment. Production defaults to enabling the sweep.

Frontend API configuration is stored in `src/lib/api-key.ts`; no `.env` file is required.

## Reference UI and PWA

The lobby, artwork, profile overview, authentication dialogs and install prompt follow the X111 full-stack reference. The original SVG card artwork and branded images are bundled locally.

Routes mirror the full-stack player URLs, including `/`, `/?game=skyrise`, `/protected/games/mines`, `/protected/profile?panel=records`, `/protected/invite`, `/protected/offers`, `/protected/support`, `/auth/login` and `/auth/sign-up`. Configure the deployment host to serve `index.html` for application paths.

The production build includes a web manifest, install icons, an install prompt and a service worker for the app shell and visited static assets. API responses are never cached. Install availability depends on browser support and a secure origin or localhost. The development server does not register the worker.

The dedicated staging seed was aligned to the 20 reference lobby games with `node scripts/seed-test-tenant.mjs --legacy-lobby` from BE. This opt-in command enables previously hidden reference games only for `pulse-seed-test`. Existing maintenance and coming-soon settings are preserved.

Password recovery and player search remain unavailable in the current API. Individual game rooms still use the shared FE controls and may differ from the full-stack game-specific screens.
