# V1.3 test results — 25 Dec 2026

- TypeScript / Vite production build: PASS.
- Node business/model: 14/14 PASS (12 prior cases + normalized email access, inactive/unlisted user, explicit revoke, migration from legacy ID grants).
- Chromium email sync: PASS (unknown email blocked; direct email sign-in case-insensitive, seed account scope, Sync, reload, share and revoke, audit, admin role does not grant implicit Ads account access, no-account screen).
- Chromium text wrap: PASS (logical assets preserved, no horizontal overflow, 30/90 limits, overlength feedback, max count, save).
- Chromium original wizard / management: PASS (standard, bulk, custom GEO, conversion, images/folder, YouTube, template, jobs, audit persistence, permissions, themes; no page errors).
- Chromium quick flow: PASS (clear draft, matrix, multiple ad groups, copy structure, review; no viewport overflow).
- Chromium IAA: PASS (CPI / ROAS distinct conversion roles, auto selection, missing actions block, optional targets, matrix/bulk).
- Local launcher Python server: HTTP 200 on 127.0.0.1:4179 using production build (Linux environment); Windows .bat has not been executed on a Windows host.
- Visual inspection: My Ads accounts table at 1280 × 800.
- Cloudflare deployment ZIP: verified archive integrity and root index.html/assets; actual Cloudflare account deployment not performed.
- Demo only, editable account-level mock grants; no real Google OAuth / Ads API / MCC / Ads roles, no shared backend, no secure authentication. No real campaigns, billing or Google/Cloudflare service changes.
