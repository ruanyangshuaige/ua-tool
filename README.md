# UA Tool V1.8.1 — Shared Ads access & Telegram Alerts

React/Vite/TypeScript/Tailwind + Cloudflare Workers/D1. V1.4 keeps V1.3's campaign builder, CPI/ROAS IAA, automatic conversion selection, naming, bulk campaigns and groups, text wrap, custom GEO, creative library/folder images/YouTube, templates, resources, theme, account sync and history. Google sign-in is real. V1.5 reads real Ads accounts and conversion actions using the signed-in UA’s OAuth grant. Existing simulation data remains separate. V1.7 adds explicitly confirmed PAUSED campaign/ad-group creation; conversion actions remain read-only. No paid Cloudflare service, external DB, or R2 is required by this update.

## Deploy on the existing GitHub/Workers project
**Existing V1.8:** Follow **docs/UPDATE-V1.8.1-VI.md**. Show verified shared UA emails on monitoring and in Telegram digests; one coordinator remains for deduplication. No new migration or production variables.

**Existing V1.7.5:** Follow **docs/UPDATE-V1.8-VI.md**. Apply migration 0007, add the cron trigger to your existing production Wrangler config, and configure Telegram secrets. Five configurable read-only monitoring rules with cooldown, opt-in ownership and delivery history. No automatic edits.

**Existing V1.7.4:** Follow **docs/UPDATE-V1.7.5-VI.md**. Apply migration 0006 before deployment. Live campaign reports, separate validated editing, bulk budget/bid/status, duplication to draft and group expansion. Management writes are disabled until explicitly enabled; no automatic alert delivery.

**Existing V1.7.3:** Follow **docs/UPDATE-V1.7.4-VI.md**. Three creative assignment modes, app-scoped creative selection and clearer bulk actions. No new D1 migration or production configuration change.

**Existing V1.7.2:** Follow **docs/UPDATE-V1.7.3-VI.md**. Quick campaign, saved quick preferences, draft lifecycle, loading and Setup strategy synchronization. No schema migration. Revalidate any open pre-update validation ticket.

**Existing V1.7.1:** Follow **docs/UPDATE-V1.7.2-VI.md** for App campaign image ratio/size checks. No new D1 migration or configuration change.

**Existing V1.7:** Follow **docs/UPDATE-V1.7.1-VI.md** to fix media asset validation. No new D1 migration or configuration change. Keep real creation disabled until live validation passes.

**Existing V1.6.1:** Follow **docs/UPDATE-V1.7-VI.md**; apply migration 0005 before deployment. Real creation is disabled by default, then enabled via GOOGLE_ADS_WRITE_ENABLED and optional GOOGLE_ADS_WRITE_EMAILS. Previous version descriptions below are historical.

**Existing V1.6:** Follow **docs/UPDATE-V1.6.1-VI.md**; run migration 0004 first. Keep the existing production Wrangler config, credentials, and database.

**Existing V1.5:** Follow **docs/UPDATE-V1.6-VI.md**. Run migration 0003 before deploying. Do not replace your production Wrangler config or OAuth credentials. V1.5 setup guide is historical. **Existing V1.4:** Follow **docs/UPDATE-V1.5-VI.md**, then migration 0003. Keep the current production D1 UUID and Worker config; apply migration 0002, enable Google Ads API and scope on the existing OAuth project, add ADS_TOKEN_KEY + GOOGLE_ADS_ENABLED. Do not publish credentials. Previous deployment guide is historical.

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

Local OAuth needs a separate Google Web OAuth client with localhost callback and a local .dev.vars (see .dev.vars.example if creating manually: GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, APP_ORIGIN, BOOTSTRAP_ADMIN_EMAILS). Never commit values. A local Worker without config fails closed. Production app needs backend, do not use Python static server for V1.5 production.

Optional test-only local mock build: create `.env.local-demo` with `VITE_LOCAL_DEMO=1`, run `npm run build:local-demo`, serve dist with a local static server (localhost only), then rebuild with `npm run build` before deployment. Production build cannot enable mock login regardless of this environment file. Do not deploy local-demo build.

Local integration test setup (developer only): create separate local D1 persist dir, apply migrations locally, then generate fixture SQL with `node --experimental-strip-types tests/seed-local.ts` and apply via Wrangler **--local** only. Start wrangler dev and run tests/worker_integration.py with Playwright Chromium. Never apply fake sessions or fixture SQL to remote database.

## Cost
Use Workers Free and D1 Free; no upgrade configured. Free tier limits can cause requests to fail, not an automatic paid upgrade. See current dashboard quotas. Only read requests sent; no campaign/conversion writes or spend. Users must configure API access on their OAuth Cloud project. Real OAuth, real Google Ads API responses and production deploy must be verified by your team. Tests use local Worker/D1 and synthetic Ads responses.

## V1.5 security boundary

Per-UA encrypted Ads grant (AES-256-GCM with identity-bound authenticated data) in D1, authenticated on server. No refresh tokens in browser or audit. Only fixed Google Ads v26 search/list operations; no generic proxy or mutate. Each conversion read re-verifies account membership via the individual UA grant. Live data is not persisted to shared workspace or imported into the simulation. Bounded results show partial warnings; no automatic paid upgrades or background jobs.

## V1.6 Live Campaign Builder

Open an enabled Ads advertiser from Accounts & conversions. The existing four-step wizard loads verified package IDs and eligible install / ad revenue conversions for that account. Live plans are saved separately per user and actual account in D1, with read-only Google metadata revalidated when opened, stale, or before simulated campaign saves. No mutate or validate_only. Shared demo resources remain unchanged; copy additional shared presets into the private plan as necessary. See docs/UPDATE-V1.6-VI.md for updated migration, security limits, tests and deployment.

## V1.6.1 – Live-first workflow
Production opens Create campaigns with the signed-in UA's verified Ads accounts; no demo fallback. Select an enabled advertiser directly in Setup. The most recent account, app and bidding defaults are saved per approved identity in D1 (migration 0004). New aliases can be suggested from a single-app account name; the UA must confirm naming. The displayed package remains the real verified package. Optional Demo mode is accessed under Settings and resets to live on reload. Existing D1 plans, whitelist, presets and audit are retained. All campaign actions remain simulations. See docs/UPDATE-V1.6.1-VI.md.

## V1.7 real paused creation
Review > Validate & create on Google Ads. The server builds and validates a fixed atomic create-only request from verified saved drafts and original assets. Explicit confirmation, 10-minute validation hash, version checks, per-user authorization, duplicate locks, receipts and audit are mandatory. Campaign and ad group status are always PAUSED; existing campaign ad groups only add paused groups and ads. Conversion writes, real editing/enabling/deleting and dashboard metrics remain out of scope. See docs/UPDATE-V1.7-VI.md.
