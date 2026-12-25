# V1.5 verification

- Production TypeScript (client and Worker) + Vite build: passed.
- 26 Node tests: 20 existing + 6 new Ads tests; passed. New tests cover identity-bound encryption, OAuth scope, direct/MCC hierarchy, conversion owner/path, foreign/revoked-account denial, invalid ID rejection, fixed read endpoints.
- Local Wrangler + D1 migrations 0001 and 0002, simulated fixture: passed. Auth required, feature disabled fails closed, invalid/foreign request rejected, no mutate endpoint, CSRF, shared workspace, revision conflict, user permission revocation, audit, login page, campaign creation simulation.
- Chromium browser with synthetic Ads endpoints: passed auto-sync, changing account, app filter, CPI/IAA suggestions and dark mode. No real Google Ads account or credentials used.
- Production OAuth consent and genuine Google Ads API results are not tested here; validate with two whitelisted UAs after project access approval. No production deploy or real Google Ads mutation performed.
