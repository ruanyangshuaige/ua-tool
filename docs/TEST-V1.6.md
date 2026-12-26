# V1.6 verification

- Production build passed.
- 34/34 Node unit tests passed (existing V1.5 regressions plus targeted MCC/app query and live-catalog/alias/eligibility tests).
- Actual local workerd + D1 using Miniflare and synthetic intercepted Google Ads upstream: passed. Applies 0001/0002/0003, verifies per-UA token and account, unauthorized access blocked, D1 isolation and revision conflicts, save/reopen, confirmation simulation, no mutation, disconnect.
- Browser E2E test was attempted but installed Chromium launcher points to missing executable in the current environment. Browser test script provided; not claimed passed.
- No test against real Google Ads data, OAuth consent, GitHub or production Cloudflare for V1.6. V1.5 fetch fix retained.
