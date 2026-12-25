# UA Tool V1.4 — tests
- TypeScript frontend and Worker, Vite production build: PASS.
- 20/20 Node model/security tests: V1.3 behavior, permissions, normalized email, grants, visibility, guarded mutations, references, Google signed JWT issuer/audience/nonce/expiry/email verification, tamper rejection.
- V1.3 regression: 5/5 Chromium workflows on explicitly compiled local-only demo mode (email mock, text wrap, full wizard, quick bulk, IAA).
- Local Worker/D1: schema applied, unauthenticated requests rejected, missing Google config fails closed, cross-origin mutations denied, scoped UA payload and write rules, revision conflict, independent browser sessions share data, server-owned audit, grants revoked by disabling user, logout.
- Local D1 tests use synthetic session rows inserted by fixture script into local database only. No dev bypass is present in Worker code. Google signature verification tested with generated RSA key. Real OAuth exchange with Google and remote Cloudflare deploy not exercised (requires user's client ID/secret, database and deployed domain).
- Wrangler local runtime on development host required a test-environment-only os.networkInterfaces fallback to start; no such override in app or deploy code.
- Production frontend no mock sign-in. Actual Ads actions remain simulated. D1 stores thumbnails and metadata, not original images. Existing V1.3 local state is not auto-migrated.
- Real local D1-backed Chromium wizard: also created seed campaigns through Review/Confirm simulation, verified the other session sees created campaigns and cleared drafts, and verified server audit. PASS.
- npm ci --dry-run in isolated directory: lockfile resolves without errors. No production credentials, D1 ID or secrets included.
