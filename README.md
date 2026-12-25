# UA Tool V1.4 — Shared workspace + Google authentication

React/Vite/TypeScript/Tailwind + Cloudflare Workers/D1. V1.4 keeps V1.3's campaign builder, CPI/ROAS IAA, automatic conversion selection, naming, bulk campaigns and groups, text wrap, custom GEO, creative library/folder images/YouTube, templates, resources, theme, account sync and history. Google sign-in is real; Google Ads accounts/campaigns/conversions remain mock. No Ads API, paid Cloudflare service, external DB, or R2 is used.

## Deploy on the existing GitHub/Workers project
Read **docs/DEPLOY-CLOUDFLARE.md** before uploading. Create D1, run migrations, create Google OAuth web client, set runtime secrets, update `database_id` in wrangler.jsonc, THEN commit V1.4 files to the existing repository root. Keep the Worker name `ua-tool`. Do not publish Client Secret or .dev.vars in GitHub.

## Data and authentication
- OAuth authorization code + state, PKCE, nonce, signed ID token verification (issuer, audience, validity, email_verified). Google Workspace or Gmail accounts only (consumer Google accounts with third-party email are not treated as authoritative mailbox identity). Server session D1 token hash, HttpOnly Secure SameSite cookies, 8-hour expiry.
- Bootstrap admins from BOOTSTRAP_ADMIN_EMAILS only on first initialization; subsequent whitelist managed in User Management. Inactive users blocked; sessions revoked on disabling, deleting, identity/role change. Admin role manages users and account directory, does not automatically grant mock Ads accounts. First bootstrap roles receive sample account grants; after that grant by email. No alternate demo identities in production.
- D1 entity records and append-only server audit rows. Every save checks authorization; compare-and-swap revision prevents overwrite across browsers. Save debounced 500 ms; data refresh every 30s while idle, on focus, or manually. Conflicting unsaved changes are not auto-merged; client prompts refresh then redo. Do not exit until Synced to D1.
- Account-scoped campaigns, draft, conversions and templates; apps, markets, languages and creative sets shared among approved users. Admin has directory and all audit/job logs, UA sees their own logs. Recent 300 audit entries loaded/exportable per actor scope; D1 retains older entries. Audit payload thumbnails omitted to avoid duplicating bytes.
- Images: folders/selection still supported; 180px thumbnails + metadata are shared via D1, original files remain in browser-local IndexedDB (not shared). No live ad asset upload. Limits: 20 images per creative, 5MB original per image, 750 KB serialized entity, 2 MB change request; no hard truncation of text.
- V1.3 browser-local data is NOT migrated to D1 automatically. Keep old demo export as reference; fresh D1 starts seed mock resources plus actual bootstrap admin(s). Different origins or browsers in V1.3 were isolated.

## Local developer build and tests

Node 22.13+ (Node 24 also tested).

```bash
npm ci
npm test
npm run build
npx wrangler d1 migrations apply DB --local
npx wrangler dev --local
```

Local OAuth needs a separate Google Web OAuth client with localhost callback and a local .dev.vars (see .dev.vars.example if creating manually: GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, APP_ORIGIN, BOOTSTRAP_ADMIN_EMAILS). Never commit values. A local Worker without config fails closed. Production app needs backend, do not use Python static server for V1.4 production.

Optional test-only local mock build: create `.env.local-demo` with `VITE_LOCAL_DEMO=1`, run `npm run build:local-demo`, serve dist with a local static server (localhost only), then rebuild with `npm run build` before deployment. Production build cannot enable mock login regardless of this environment file. Do not deploy local-demo build.

Local integration test setup (developer only): create separate local D1 persist dir, apply migrations locally, then generate fixture SQL with `node --experimental-strip-types tests/seed-local.ts` and apply via Wrangler **--local** only. Start wrangler dev and run tests/worker_integration.py with Playwright Chromium. Never apply fake sessions or fixture SQL to remote database.

## Cost
Use Workers Free and D1 Free; no upgrade configured. Free tier limits can cause requests to fail, not an automatic paid upgrade. See current dashboard quotas. No Google Ads requests sent. Users must configure their own Google OAuth project/credentials and Cloudflare database. Real OAuth login and production deploy cannot be verified without access to the actual account.
