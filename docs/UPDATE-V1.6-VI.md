# UA Tool V1.6 — Campaign Builder dùng dữ liệu Google Ads thật (chỉ đọc)

## Nội dung nâng cấp

- Giữ OAuth, whitelist, D1, audit, phân quyền, Google Ads API v26 của V1.5, bao gồm bản sửa fetch trên Cloudflare đã được kiểm tra production.
- Accounts & conversions > chọn account quảng cáo ENABLED > Plan campaigns with this account. MCC chỉ là đường truy cập; không thể dùng MCC làm campaign account.
- Giữ wizard 4 bước Setup / Campaigns / Ad groups / Review, standard, market × bid matrix, bulk edit, custom GEO, creative, folder image, YouTube, templates, naming, theme và lịch sử mô phỏng. Không có mutation Google Ads.
- App Android thật lấy từ package ID của conversion actions và app campaign hiện có (GAQL campaign.app_campaign_setting.app_id và app_store). Đây không phải toàn bộ catalog Google Play/Firebase; app chưa có campaign hoặc conversion có thể chưa xuất hiện. iOS chưa hỗ trợ.
- Nếu package trùng chính xác Applications đã lưu ở workspace chung, tự dùng code và short name. Nếu chưa có, Edit app naming: ví dụ APP76 và IPTV. Tên alias chỉ dùng cho naming, không đổi package, không tạo app thật. Quy ước APP + số.
- CPI: Install volume, All users, chọn enabled GOOGLE_PLAY_DOWNLOAD đúng package (ưu tiên primary). ROAS: In-app action value, chọn install + primary enabled Firebase Android/GA4 ad_impression có value setting xác nhận không bắt buộc default value. Nếu API trả về value không rõ hoặc không có action phù hợp, không tự suy diễn/đổi thành event khác. Không dùng first_open hoặc purchase thay thế. Auto select hoạt động khi chuyển strategy/app; UA có thể chọn trong danh sách hợp lệ. Bidding và giá trị CPI/ROAS do UA chọn; mức mặc định 0.2 / 70 chỉ là mẫu, budget theo currency của account, không phải mức giá Google khuyến nghị.
- Kết quả chỉ là local simulation. Review và Confirm simulation lưu kế hoạch riêng trong D1, không gọi Google Ads mutate, không gọi validate_only, không tạo camp/adgroup/conversion/asset thật, không có ngân sách Ads phát sinh.
- Live workspace riêng theo user_id + email + customer ID. Admin của tool không mặc nhiên thấy catalog/draft thật của người khác. Shared demo V1.5 còn nguyên; các preset creative/GEO/language chung được sao chép lần đầu vào live workspace riêng, có nút Copy shared presets để lấy thêm preset mới (không ghi đè chỉnh sửa riêng). Có thể map cấu trúc shared template sang account/app đang chọn trong Setup > Load saved template > Use shared template structure; cần copy shared preset nếu template tham chiếu preset mới. Template live riêng có thể lưu/load như trước. Kế hoạch live không trộn với bản demo cũ. Audit chung ghi người, thời điểm, số thay đổi (không lộ tên account thật hoặc conversion riêng). Các bản ghi draft/private plan lưu theo UA/account.
- Re-verify quyền qua Google Ads API mỗi lần mở/sync account, khi lưu nếu catalog quá 5 phút, và trước khi ghi campaign mô phỏng. Trong 5 phút giữa lần kiểm tra, draft edits dùng catalog server-side đã xác thực; không lưu token hoặc catalog trong localStorage. Nếu revoke whitelist hoặc disconnect, request bị chặn. Nếu app/action hết quyền hoặc bị disable, không được xác nhận kế hoạch với conversion không còn hợp lệ. Một account mỗi live builder; quay lại danh sách để đổi account.
- Giới hạn để giữ Free Plan: một private workspace tối đa 1.5MB JSON (ảnh thumbnail, preset, plan), giới hạn tài khoản/hierarchy V1.5; tìm MCC child có kiểm chứng, tối đa 20 direct roots; app campaign query một trang, nếu lỗi/partial có cảnh báo; conversion query tối đa 3 trang. Không bảo đảm tất cả dữ liệu trong account cực lớn.
- Không thêm OAuth scope, secret, API Cloud project, R2 hoặc dịch vụ trả phí. Không cần cấp quyền lại nếu OAuth đang kết nối. Cloudflare/Google API quota vẫn áp dụng.

## Cập nhật trên production V1.5 đang hoạt động

### 1. D1 migration trước khi push

Cloudflare > Storage & databases > D1 > ua-tool-db > Console. Chạy SQL của migrations/0003_live_builder.sql.

```sql
CREATE TABLE IF NOT EXISTS live_builder (
 user_id TEXT NOT NULL,
 email TEXT NOT NULL,
 customer_id TEXT NOT NULL,
 revision INTEGER NOT NULL CHECK(revision>=0),
 checked_at INTEGER NOT NULL,
 data TEXT NOT NULL,
 PRIMARY KEY (user_id, email, customer_id)
);
```

Không xóa bảng cũ, không tạo DB mới. Migration idempotent. Không chạy seed-local.ts trên production.

### 2. Copy source tự động trên Windows

Tải ZIP UA-Tool-V1.6-Update.zip vào Downloads, bảo đảm repo đang là V1.5 đã commit và không có file sửa dở. ZIP upgrade không chứa wrangler.jsonc, .git, .env, .dev.vars, dist/node_modules hoặc .bat. ZIP có đầy đủ root config TypeScript/Vite/index.html. Không cần copy thủ công.

CMD:
```cmd
cd /d "C:\Users\Admin\Downloads\ua-tool"
git status
```

Nếu có thay đổi chưa commit, backup/commit các thay đổi cần giữ trước khi giải nén. Nếu clean, chạy:

```cmd
powershell -NoProfile -Command "Expand-Archive -LiteralPath '%USERPROFILE%\Downloads\UA-Tool-V1.6-Update.zip' -DestinationPath '%USERPROFILE%\Downloads\ua-tool' -Force"
npm ci
npm test
npm run build
git status
```

File wrangler.jsonc production giữ nguyên, DB UUID và keep_vars:true không thay đổi. Không commit secrets, node_modules hoặc dist. Kiểm tra git status rồi:

```cmd
git add src worker migrations tests docs package.json package-lock.json README.md tsconfig.json tsconfig.worker.json vite.config.ts index.html .gitignore
git diff --cached --stat
git commit -m "V1.6: live data campaign builder simulation"
git push origin main
```

Cloudflare > Workers & Pages > ua-tool > Deployments. Chờ commit mới Ready. Giữ 6 variables cũ, GOOGLE_ADS_ENABLED=true. Không cần đổi ADS_TOKEN_KEY, Client ID / Client Secret, D1 UUID.

### 3. Test
1. Mở https://ua-tool.ruanyangshuaige.workers.dev, Ctrl+F5. Kiểm tra version V1.6 dưới sidebar.
2. Accounts & conversions > chọn advertiser (không phải MCC) > Plan campaigns with this account.
3. Setup: xác nhận package và alias. Nếu chưa có alias bấm Edit app naming, nhập APP76 / IPTV (hoặc alias thực tế).
4. CPI: thấy Install volume, All users, Google Play install; ROAS: thấy In-app action value và action ad_impression phù hợp. Nếu không thấy, check conversion source, status, primary, value setting trong Google Ads, Sync. Không tự tạo conversion thật.
5. Add draft hoặc Bulk matrix, chọn market/GEO, bid, budget, ad groups, creative được copy từ preset chung. Review. Confirm simulation. Không có Google Ads create request.
6. Quay lại accounts, chọn account khác; vào lại account cũ, draft/plans riêng phải còn. Test bằng email khác và kiểm tra không thấy draft/catalog của UA khác.
7. Activity History xem thao tác, actor, thời gian và số lượng thay đổi. Demo workspace vẫn có thể dùng riêng.

Nếu cần rollback: redeploy commit V1.5 đã chạy ổn. Giữ nguyên migration 0003, dữ liệu không bị mất. Nếu API lỗi, quay về Accounts & conversions và bấm Sync now, Reconnect nếu cần. Nếu có lỗi khi lưu, lưu lại nội dung cần giữ trước khi Refresh; bản ghi đã save vẫn tồn tại. Không dùng Google Ads validate_only hoặc mutation ở V1.6.

## Kiểm thử

- npm run build (client + Worker TS + Vite), npm test: 34 unit tests.
- node --experimental-strip-types tests/live-worker-test.mjs: actual local workerd/D1 with intercepted upstream. Tests use synthetic accounts only. Không kết nối Google Ads thật.
- Browser script tests/live-builder-ui.py được cung cấp (UA_BROWSER_TEST=1 node --experimental-strip-types tests/live-worker-test.mjs; Python Playwright và Chromium thực tế cần được cài, CHROMIUM_PATH nếu cần). Môi trường phát triển không có executable Chromium chạy được nên chưa hoàn thành browser E2E. Cần UA test giao diện trên production sau deploy.
- Production deployment / real data chưa thực hiện bởi ChatGPT.

Tài liệu Google: https://developers.google.com/google-ads/api/docs/app-campaigns/create-campaign và https://developers.google.com/google-ads/api/fields/v26/campaign.
