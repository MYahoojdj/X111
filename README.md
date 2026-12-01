# nex11

## Deploy X111 to Cloudflare Workers..

Connect the X111 repository and set the Worker name to `x111`, the production branch to `main`, and the root directory to `/`. Use `npm run cloudflare:build` as the build command and `npm run cloudflare:deploy` as the deploy command.

- Under **Builds**, set `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `NEXT_PUBLIC_SITE_URL`, and `NEXT_PUBLIC_SANDBOX_MODE` using X111’s environment. Rebuild after changing these values.
- Under **Runtime variables and secrets → Production**, set `DB_URL` and `SUPABASE_SERVICE_ROLE_KEY` as secrets. Set `APP_BASE_URL` to the public X111 origin if using it for notification links. Keep the optional monitor slug `PEEK_SLUG` secret if the monitor is enabled.
- Add the Worker and custom-domain auth callback URLs to the redirect allow-list in X111’s Supabase project. Verify sign-in, player and admin navigation, and payment flows before moving production traffic.
