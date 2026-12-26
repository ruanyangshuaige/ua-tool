# UA Tool V1.7 — Google Ads creation with mandatory validation, paused by default

## Tính năng và giới hạn
- V1.6.1 Live Data First, OAuth/whitelist, D1, audit, naming, GEO, templates, conversion auto-selection, creative folder upload, YouTube URLs, preferences và simulation tiếp tục hoạt động.
- Android App installs / IAA: CPI (Google Play install, All users) và ROAS (Google Play install + eligible Firebase/GA4 ad_impression); optional target dùng đúng strategy. CPI và budget đổi sang micros, ROAS 73% đổi thành 0.73. Không hỗ trợ iOS/engagement/pre-registration.
- Review > Validate & create on Google Ads: chọn các draft đã lưu, xác nhận batch không chứa EU political advertising, chạy API **validateOnly=true**. Nếu lỗi, hiện lỗi Google Ads, resource/operation và request ID nếu có. Validation thành công không tạo tài nguyên. Sau đó xem lại cấu hình, xác nhận và bấm Create paused on Google Ads.
- Tất cả thao tác create mới do server xây từ draft riêng trong D1 và catalog Ads mới xác minh; client không gửi GAQL/mutate operations tùy ý. Save revision, hash payload và bản xác nhận có hạn 10 phút, nếu đổi nội dung hoặc qua tab khác thay đổi thì phải validate lại.
- Tạo batch nguyên tử qua GoogleAdsService.Mutate với partialFailure=false. Budget riêng theo campaign, App campaign + location/language criteria, conversion selective optimization, ad groups, App Ads (text, image và YouTube assets). Campaign và ad group **server ép PAUSED** kể cả nếu status mô phỏng là Enabled. App ad được tạo ENABLED nằm trong ad group PAUSED (Google không hỗ trợ điều khiển pause riêng App campaign ad theo cách thông thường); không có chức năng tự enable bất kỳ campaign/ad group nào.
- Add ad groups > Add ad groups to Google Ads: tải tối đa 500 Android App campaigns hiện có, chọn một campaign, thêm nhiều nhóm và creative sets, validate và confirm. New group luôn PAUSED; không tạo budget, không chỉnh campaign hiện có, ngay cả parent ENABLED.
- Lịch sử Real Google Ads jobs riêng theo UA/account, có Google resource names, trạng thái, lỗi và audit log. Nút Remove published drafts & view jobs chỉ xóa local D1 drafts đã chọn; không remove campaign trên Ads. Manage campaigns vẫn quản lý simulation, không phải dashboard thật.
- Chống double click/request replay bằng atomic D1 claims theo tên campaign hoặc campaign/group và draft ID; check trùng tên trực tiếp trên Google Ads. Khi Google trả lỗi xác định request atomic bị reject, claims được release. Khi timeout/mất mạng/5xx/response incomplete/receipt D1 lưu không được, UNKNOWN hoặc CREATING giữ khóa; không retry tự động. Phải kiểm tra Google Ads trước khi xử lý. Không đổi tên để lách khóa khi outcome chưa rõ. 
- Real creation disabled nếu chưa set GOOGLE_ADS_WRITE_ENABLED=true. Có thể bật theo email pilot với GOOGLE_ADS_WRITE_EMAILS. Google Ads permissions và whitelist vẫn bắt buộc. Không tạo conversion thật, không edit/pause/enable/delete campaign thật.
- 1 account/batch; tối đa 15 campaign, 50 ad groups, 400 operations, 8 MiB ảnh gốc riêng biệt. Existing campaign: tối đa 30 groups/request. Nhiều batch có thể gửi nối tiếp. Google Ads API tự kiểm tra quota, eligibility, billing/account and editorial constraints. Cloudflare Free CPU/time limits có thể khiến batch lớn thất bại; hãy giảm batch/ảnh. Không nâng cấp gói trả phí, không thêm R2/storage; không đảm bảo quota vô hạn.
- Ảnh thật đọc từ IndexedDB trên browser đã upload; hash SHA-256 và byte size được kiểm tra trên server, không gửi thumbnail 180px thay thế. Nếu UA khác hoặc máy khác chỉ có metadata, chọn chính xác file gốc ở màn Validate khi báo Missing original hoặc upload lại vào Creative Library. YouTube dùng video ID, không tải video. 
- Validate không đảm bảo quảng cáo được policy-approved/sẵn sàng chạy; Google có thể kiểm tra lại khi mutate hoặc review sau đó. Bắt buộc kiểm tra trạng thái thực trong Google Ads trước khi bất kỳ UA nào bật chạy. Ngân sách được thiết lập nhưng campaign/group paused không tự bắt đầu chi tiêu; bật chạy thủ công sau này sẽ có thể phát sinh chi phí quảng cáo.

## 1. Migration D1 trước khi push
Cloudflare > Storage & databases > D1 > ua-tool-db > Console. Chạy từng câu lệnh trong `migrations/0005_ads_publish.sql` (hai CREATE TABLE và một CREATE INDEX). Giữ migration 0001–0004 và bảng hiện có. Không chạy seed-local trên production. Không reset DB.

## 2. Cập nhật source trên Windows
Tải ZIP vào Downloads. ZIP không chứa wrangler.jsonc, .git, .dev.vars, .env, node_modules hay dist. Giữ UUID, secrets và config hiện có. Vào CMD:

```cmd
cd /d "C:\Users\Admin\Downloads\ua-tool"
git status
powershell -NoProfile -Command "Expand-Archive -LiteralPath '%USERPROFILE%\Downloads\UA-Tool-V1.7-Update.zip' -DestinationPath '%USERPROFILE%\Downloads\ua-tool' -Force"
npm ci
npm test
npm run build
git add src worker migrations tests docs package.json package-lock.json README.md tsconfig.json tsconfig.worker.json vite.config.ts index.html .gitignore cloudflare
git diff --cached --stat
git commit -m "V1.7: validate and create paused Google Ads campaigns"
git push origin main
```

Sao lưu nếu còn thay đổi chưa commit. Giữ nguyên Cloudflare bindings/variables của V1.6.1. Đợi Cloudflare Deployments Ready, Ctrl+F5, sidebar v1.7.

## 3. Quyền API và rollout
- Google Ads API v26, OAuth scope adwords đang có. UA phải có quyền tạo/chỉnh quảng cáo trên advertiser account; quyền chỉ xem là không đủ. Project Google Cloud phải có quyền creation/management production phù hợp. Google đã chuyển access level sang Cloud project; không tạo developer token mới nếu project hiện có đã hoạt động.
- Lúc đầu KHÔNG set GOOGLE_ADS_WRITE_ENABLED hoặc set false. Đăng nhập UA, dựng 1 campaign CPI text-only, Review > Validate & create on Google Ads > chọn draft, xác nhận no EU political ads > Validate on Google Ads. Thành công phải hiện Google validation passed và không có camp mới trong Google Ads.
- Khi validate ổn, Cloudflare > Workers & Pages > ua-tool > Settings > Variables and Secrets; thêm Text variable GOOGLE_ADS_WRITE_ENABLED = true, và GOOGLE_ADS_WRITE_EMAILS = email-pilot-đã-whitelist (nhiều mail phân cách dấu phẩy). Deploy thay đổi. Nếu không set biến email, tất cả UA whitelist có Google Ads write permission được phép tạo khi write enabled. Bắt đầu chỉ một email.
- Không cần thay đổi ADS_TOKEN_KEY, GOOGLE_ADS_ENABLED, OAuth client ID/secret hay D1 binding. Nếu muốn ngừng tạo thật, set GOOGLE_ADS_WRITE_ENABLED=false và deploy. Điều này không xóa campaign đã tạo, cũng không dừng một request đã gửi đi.
- Khi Google trả ACCESS/permission lỗi, kiểm tra quyền UA và Google Cloud project; không cấp thêm quyền toàn MCC chỉ để khắc phục nếu UA không có nhu cầu.

## 4. Test thực tế an toàn
1. Một advertiser ENABLED ít rủi ro, đúng app và account. Test CPI 1 campaign/1 group text-only, budget thấp theo quy trình nội bộ, GEO US, English, tên mới. Không chọn dữ liệu demo. 
2. Xác nhận validate pass, không có campaign mới trước khi bấm Create paused.
3. Kiểm tra chính xác account/bid/budget/name/GEO/conversion/creative, tick xác nhận, Create paused on Google Ads đúng một lần.
4. Mở Job history > Real Google Ads jobs: resource IDs thật. Mở Google Ads kiểm tra campaign PAUSED và ad group PAUSED, ad chứa đúng text. Tuyệt đối không bật chạy trong quá trình test. App ad có thể hiện enabled dưới group paused.
5. Repeat với ROAS 73% và eligible ad_impression. Test 1–2 original images và YouTube URL, sau đó mới test bulk. Không gửi batch lớn ngay trên Workers Free.
6. Add ad groups > chọn một existing App campaign, thêm một group với tên mới, validate/confirm; kiểm tra group PAUSED và budget/status của campaign không đổi.
7. Test email khác không trong pilot: validate được nếu có quyền Ads, nút tạo thật disabled. Admin xem audit. Test lỗi GEO/conversion/text/name: phải báo lỗi, không tạo. Test Demo mode: chỉ simulation.
8. Nếu UNKNOWN/CREATING: không retry, không sao chép tên khác, kiểm tra account đúng trên Ads và Job history. Khi không xác minh được kết quả, giữ khóa và liên hệ người quản trị/reconcile. Nếu REJECTED do API xác định không tạo gì, chỉnh lỗi và validate lại.

Rollback: đặt write flag false trước, redeploy V1.6.1 nếu cần. Giữ migration 0005, claims, audit và receipts. Rollback code không remove hoặc undo resource thật đã tạo.

## 5. Kiểm thử
- `npm run build`: client/Worker TS + Vite pass.
- `npm test`: 43/43 tests pass.
- `node --experimental-strip-types tests/live-worker-test.mjs`: regressions V1.6.1 pass; không mutate.
- `node --experimental-strip-types tests/publish-worker-test.mjs`: local workerd/D1 thực, synthetic Ads upstream; real-create route kiểm tra validate-only, write gates, same/different UA, forced PAUSED, existing real groups, concurrent duplicate, unknown/rejected, actual receipt path. Không gửi bất kỳ request đến Google Ads thật trong quá trình dev.
- Chromium executable không có trong môi trường phát triển, chưa test E2E browser/production. Validate-only production là bước nghiệm thu API đầu tiên.

Google documentation:
- https://developers.google.com/google-ads/api/docs/app-campaigns/create-campaign
- https://developers.google.com/google-ads/api/docs/app-campaigns/create-ad-group
- https://developers.google.com/google-ads/api/docs/concepts/api-structure
- https://developers.google.com/google-ads/api/docs/api-policy/access-levels
