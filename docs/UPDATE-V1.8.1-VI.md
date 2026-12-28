# V1.8.1 — Shared Ads account ownership
V1.8.1 keeps all V1.8 monitoring rules, Google Ads campaign flows, PAUSED creation safeguards, existing D1 data and Telegram config.

## What's new
- Monitoring & alerts shows highlighted email chips for every verified active workspace member with access to the selected Google Ads account.
- Telegram digests show a group heading and every verified email in bold, before the alert details. Emails are text, not Telegram @mentions or private delivery.
- The monitoring coordinator is the technical owner of the single subscription; this is NOT exclusive Ads account ownership. Other UAs who have permission on Google Ads may continue creating/editing campaigns according to their real permissions. Existing monitoring settings editing/transfer, deduplication and private history rules remain unchanged.
- Read-only Google Ads checks: if the current Google Ads grant has administrator rights, query confirmed direct user access via customer_user_access and intersect with active workspace whitelist (ADMIN/STANDARD/READ_ONLY). Otherwise verify each active team member through their own connected OAuth grant: direct share first, then up to 2 direct MCC roots for inherited access. Do not send external emails or unverified workspace emails. 
- Intended for the current team of up to 5 active users (one current UA + up to 4 peers). If a user has not connected, the API rejects access, MCC verification is incomplete, or team exceeds this bound, the list may be incomplete; the UI and alert message indicate partial verification. Google Ads access list may include read-only members; does not confer write permissions. If Google Ads administrator query confirms a direct share, a team member can appear even before connecting the tool. In all cases, Telegram consent for the destination group is still required.
- Roster is refreshed on opening/refreshing monitoring and before each new digest; no additional verification on ticks without notifications. Revoked access is omitted on next successful check. Past alert history remains unchanged. Alerts still use one coordinator/dedup logic and never mutate campaigns.

## Deploy
If V1.8 already deployed: no additional D1 migration, cron or Cloudflare variable changes. ZIP is cumulative from V1.7.5, so if not yet deployed V1.8, also complete docs/UPDATE-V1.8-VI.md (migration 0007, Cron Trigger, Telegram configuration).
Extract ZIP over C:\Users\Admin\Downloads\ua-tool, keeping production wrangler.jsonc, secrets and DB UUID. The ZIP does not include production config. If still on V1.7.5, add cron trigger to your existing wrangler.jsonc BEFORE push.

CMD:
```cmd
cd /d "C:\Users\Admin\Downloads\ua-tool"
npm ci
npm test
npm run build
git add src worker tests docs migrations README.md package.json package-lock.json
git status
git commit -m "Update UA Tool to V1.8.1 shared Ads ownership"
git push origin main
```
If moving from V1.7.5, also stage the edited wrangler.jsonc before committing. After Cloudflare Ready, Ctrl+F5.

## Test
1. Two active workspace UAs independently connect Google Ads; share the same real Ads account for both. Choose the account in Monitoring & alerts. Both emails should be highlighted. Coordinator has a separate label.
2. Open another account only shared to one UA; the other email must not appear unless access also exists via MCC. Login as that other UA: no access to private account unless Google authorizes it.
3. When a real rule matches and a digest is sent, all verified emails should be bold; exactly one digest, no duplicates per incident window.
4. Revoke one UA's Ads access in Google Ads and refresh; verify that email is omitted when access is no longer confirmed. A revoked direct share may still remain accessible via MCC.
5. If no admin rights and user not connected, the roster warns about incomplete verification. Connect Ads using that user's own work email and refresh.
6. Keep the Telegram group restricted to members authorized to view the opted-in account; no additional auto-pause, bid or budget changes.

Local tests use synthetic Google Ads/Telegram, not production. Under Free tier quota, peer verification is bounded/best effort. Test real accounts first.
