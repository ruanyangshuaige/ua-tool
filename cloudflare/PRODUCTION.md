# Production upgrade plan (not implemented)

Cloudflare-first: Workers Static Assets for frontend, Hono API Worker for service routes, D1 for organizations/users/roles/account grants, apps, presets, conversion cache, drafts, job status, template and append-only activity; private R2 for image staging and original shared asset sets; Queues for chunked bulk work; cron for stale staging cleanup and later reporting; Cloudflare Access with Google identity for <5 UA. These services are not provisioned in the demo.

## Identity and authorization
Validate Cloudflare Access JWT with issuer, audience, signature and expiry in Worker, derive actor from validated subject, not headers supplied by browser. Enforce org and account access on all API routes and worker consumption; re-check permission at execution. Use server-side audit log after actual operations. Ensure protected API and assets cannot bypass Access via workers.dev or alternate domains. Separate Google Ads OAuth consent from login; encrypted refresh tokens, developer token, client secret in backend secrets. Never expose in browser.

## Ads integration
Use versioned Google Ads REST API (verify currently supported version), validate_only before mutate, sync actual account currency/timezone, app IDs, geo target constants, conversion ownership and availability. Convert CPI/budget to account micros, ROAS percentage to ratio (70→0.7). Distinguish App Install bidding strategy and conversion requirements by current API. Do not assume Firebase/third party event import can be automated; check source-specific capabilities, show link to Google Ads setup if unsupported. Maintain stable name preview, deduplicate against actual account; no silent renaming.

Upload image bytes to private R2, hash, verify actual mime/dimensions/policy limits, then reuse Google Ads asset resource per account. Store YouTube ID only; check video eligibility at integration. R2 life cycle cleanup only after job settles; preserve permanent sets.

## Bulk execution
D1 job, immutable request/actor snapshots, unique idempotency keys per item. Queue one or several bounded campaign structures per message, apply campaign budget / campaign / criteria / groups / ads atomically where supported. Keep new campaigns Paused by default. Record individual resource IDs, error codes, and progress. Retry transient errors with backoff; for ambiguous mutate outcomes reconcile first rather than duplicate. Never retry already successful items. Dead-letter with manual reconciliation. Track concurrency and quota, flag simultaneous edit conflicts and show before/after. All audit writes server-side, not user-editable. Confirm impact of enabling campaigns and editing shared conversion settings.

## Deployment acceptance
Test Google Ads test accounts/validate-only first, confirm MCC token and OAuth rights, run real limited pilot with paused campaigns only after explicit approval. Check Cloudflare usage and free limits; no guarantee of $0 if usage exceeds free allowances. Production data must be shared server-side and backup/export tested. Dashboard metrics remain out of scope.
