# UA Tool V1.6.1 | Live-first

## Thay đổi
- Sau khi Google login, Create campaigns tự tải tài khoản Google Ads thật của chính email UA; tài khoản quảng cáo ENABLED được chọn tự động theo lựa chọn gần nhất, hoặc account hợp lệ đầu tiên. Không mặc định hiện tài khoản mock; không có account hoặc mất kết nối thì hiện thông báo và nút Sync/Connect.
- Đổi account tại Setup. Mỗi account vẫn giữ draft riêng theo UA như V1.6; lưu trước khi chuyển hoặc yêu cầu xác nhận bỏ chỉnh sửa chưa lưu. MCC không phải account để tạo camp. Không cấp quyền Ads qua vai trò Admin tool.
- App dropdown ưu tiên tên Google Play lấy từ install conversion tương ứng package. Nếu account chỉ có một app và tên account có APP + số, đề xuất APP code và short name (ví dụ APP78 · ReelTales); UA xác nhận một lần bằng nút Use hoặc chỉnh sửa. Alias hiện có không bị ghi đè. Nếu nhiều app hoặc không suy ra được, nhập alias thủ công. Tên không phải catalog Google Play đầy đủ.
- Ghi nhớ account cuối, app, strategy, bật/tắt target và giá trị CPI/ROAS mặc định theo email UA trong D1. Cấu hình riêng mỗi account; không ghi ngân sách hoặc GEO. Các target 0.2 và 70 ban đầu là mẫu, không phải khuyến nghị. Target nhập Setup áp dụng cho campaign standard mới; matrix vẫn dùng danh sách bid riêng. Draft cũ không đổi trừ Apply to drafts. Conversion tự chọn đúng app theo quy tắc V1.6; không fallback sang app/event khác.
- Settings > Open demo mode để dùng tính năng demo và dữ liệu mẫu trước đây, Return to live data để quay lại. Reload/đăng nhập mới luôn trở về live. User Management, audit và theme tiếp tục hoạt động; account/conversion demo vẫn có trong demo mode.
- Không Google Ads mutate, không validate_only, không tạo campaign/ad group/conversion thật, không chi phí quảng cáo. Không thêm OAuth scope, secret, binding hay dịch vụ trả phí. Free quota Cloudflare/Google vẫn áp dụng.

## Cập nhật Cloudflare trước khi push

Cloudflare > Storage & databases > D1 > ua-tool-db > Console. Chạy nội dung `migrations/0004_live_ui_preferences.sql`:

```sql
CREATE TABLE IF NOT EXISTS live_ui_preferences (
 user_id TEXT NOT NULL,
 email TEXT NOT NULL,
 customer_id TEXT NOT NULL,
 data TEXT NOT NULL,
 updated_at INTEGER NOT NULL,
 PRIMARY KEY (user_id,email,customer_id)
);
```

Không xóa, reset hoặc tạo DB mới. Giữ migration 0001–0003 và toàn bộ dữ liệu cũ.

## Update source trên Windows CMD

Tải bản ZIP vào Downloads. Sao lưu thay đổi local chưa commit. Mở CMD và chạy:

```cmd
cd /d "C:\Users\Admin\Downloads\ua-tool"
git status
powershell -NoProfile -Command "Expand-Archive -LiteralPath '%USERPROFILE%\Downloads\UA-Tool-V1.6.1-Update.zip' -DestinationPath '%USERPROFILE%\Downloads\ua-tool' -Force"
npm ci
npm test
npm run build
git status
git add src worker migrations tests docs package.json package-lock.json README.md tsconfig.json tsconfig.worker.json vite.config.ts index.html .gitignore cloudflare
git diff --cached --stat
git commit -m "V1.6.1: live-first campaign builder"
git push origin main
```

ZIP không chứa wrangler.jsonc, .git, .dev.vars, .env, node_modules hay dist; giữ nguyên config production và D1 UUID đang chạy. Không commit secret. Cloudflare > Workers & Pages > ua-tool > Deployments: chờ commit mới Ready. Nếu chưa kết nối auto deploy, deploy bằng pipeline hiện có. Không cần đổi GOOGLE_ADS_ENABLED, developer token, Google OAuth hoặc ADS_TOKEN_KEY.

## Checklist test production
1. Ctrl+F5 tại https://ua-tool.ruanyangshuaige.workers.dev/. Sidebar v1.6.1. Đăng nhập email đã whitelist và kết nối Ads.
2. Create campaigns phải hiện account thật tự động. Với [DTech] APP78 ReelTales: Short Movies, app thật com.shortmovie.playreel.mini; nếu chưa đặt alias, xác nhận Use APP78 · ReelTales.
3. Chọn CPI: Google Play installs được tự chọn, All users. Nhập 0.2 chẳng hạn, Continue to campaigns. Test tên APP78_ReelTales_US_CPI_0.2_DDMMYYYY.
4. Chọn ROAS: Google Play installs + ad_impression eligible tự chọn, nhập 73 (%) chẳng hạn. Test APP78_ReelTales_US_Roas_73_DDMMYYYY. Nếu đã có draft, Add campaign để tạo row mới hoặc Apply to drafts nếu chủ động muốn đổi toàn bộ.
5. Bulk matrix, custom GEO, nhiều ad groups, upload folder ảnh, YouTube, template, Review, Confirm simulation. Kiểm tra Job history. Không có camp thật trong Ads.
6. Khi trạng thái đã lưu D1, reload: account, app, target strategy, target gần nhất phải còn. Đổi account ở Setup (nếu có nhiều account); quay về kiểm tra draft cũ. Test email khác: không có catalog/draft của UA khác. User Management vẫn dùng được cho Admin.
7. Settings > Open demo mode > Return to live data. Demo không trộn với live. Nếu không có quyền Ads, UI phải yêu cầu connect/sync, không hiện mock account.
8. Activity History ghi các thao tác đọc và thay đổi private plan theo actor. Preference UI không tạo job/campaign và không sửa Ads.

## Kiểm thử và giới hạn
- 37 unit tests: account selection, alias suggestion, preference validation, CPI/ROAS, account scope, simulation, auth và những chức năng cũ.
- Worker/D1 integration: migrations, quyền theo UA, valid/invalid preference, draft persistence, CAS, cross-account denial, simulation, disconnect; Ads upstream synthetic.
- Browser E2E script đã cập nhật, nhưng Chromium wrapper thiếu binary thực tế trong môi trường này; cần test trên production. Không deploy, không dùng OAuth/Google Ads thực trong phiên phát triển.
- App chỉ lấy Android package từ campaign/conversion hiện có, không phải toàn bộ app Google Play. Một live workspace/account, không tạo nhiều account trong một batch.
- Nếu có lỗi sau update, rollback về deployment V1.6; bảng 0004 có thể giữ nguyên, không ảnh hưởng bảng cũ.
