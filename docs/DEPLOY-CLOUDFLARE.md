> Historical V1.4 setup. For existing production upgrade use UPDATE-V1.5-VI.md.

# UA Tool V1.4 — cập nhật GitHub + Cloudflare Workers + Google Login thật

## 0. Trước khi cập nhật
- Giữ project/repo hiện tại: GitHub ruanyangshuaige/ua-tool; Worker ua-tool. Địa chỉ ví dụ theo ảnh trước: https://ua-tool.ruanyangshuaige.workers.dev. Kiểm tra URL thật trong tab Domains của Worker.
- V1.4 dùng Google Auth và D1 thật nhưng chỉ mô phỏng Google Ads. Không mua thêm dịch vụ, không bật Workers Paid, không cần Zero Trust/card cho luồng này. Cloudflare Free limits vẫn áp dụng. Nếu giao diện yêu cầu dịch vụ trả phí, dừng và kiểm tra chứ không nâng cấp.
- V1.3 localStorage không tự chuyển sang database. Nếu cần giữ bản cũ, export backup và tạo tag/branch backup-v1.3 trong GitHub. Database V1.4 bắt đầu với tài khoản/mock resources mẫu.
- Giải nén ZIP V1.4. Chưa commit ngay. Cấu hình Google, D1 và secrets trước để lần auto deploy không lỗi.

## 1. Tạo database D1
1. Cloudflare Dashboard → Storage & databases → D1 SQL Database → Create database.
2. Đặt tên `ua-tool-db`. Chọn Free/default, không chọn tài nguyên trả phí.
3. Mở database, sao chép Database ID (UUID; không phải account ID).
4. Trong database mở tab Console. Mở file `migrations/0001_workspace.sql` trong ZIP bằng Notepad. Chạy từng câu SQL kết thúc bằng dấu chấm phẩy (hoặc toàn file nếu console hỗ trợ). Chỉ tạo bảng/index, không có dữ liệu thật. Kiểm tra bằng `SELECT name FROM sqlite_master WHERE type='table';` phải có workspace_meta, workspace_items, audit_events, sessions, google_identities.
5. Trong file wrangler.jsonc của source V1.4, thay chuỗi 00000000-0000-0000-0000-000000000000 bằng Database ID thật. Giữ name ua-tool, DB binding, assets, worker/index.ts, keep_vars và workers_dev.
   Nếu dùng Wrangler CLI thay cho Console: sau npm ci và cập nhật UUID, chạy `npx wrangler login`, `npx wrangler d1 migrations apply DB --remote`. Không cần chạy lệnh này nếu đã chạy schema qua Console; migration dùng CREATE IF NOT EXISTS nên có thể ghi migration history sau.
   Tuyệt đối không chạy tests/seed-local.ts hoặc fixture local trên database remote.

## 2. Tạo OAuth Client thật tại Google Cloud
1. Mở https://console.cloud.google.com/ bằng tài khoản công ty có quyền tạo project. Tạo/chọn project `UA Tool`; không bật dịch vụ tính phí.
2. Google Auth Platform → Branding / Get started: App name UA Tool, support email và contact email của Admin.
3. Audience: Internal nếu mọi người thuộc cùng tổ chức Google Workspace; nếu không, External và giữ Testing; thêm tất cả email UA/admin thật vào Test users (kể cả bootstrap admin). Chỉ dùng Gmail hoặc Google Workspace đã xác minh; app không chấp nhận Google account consumer dùng email ngoài Gmail không có hosted-domain.
4. Data Access: chỉ dùng openid, email, profile. Không thêm Google Ads scope. Không cần Developer Token ở bản này.
5. Clients → Create client → Web application. Tên UA Tool Web.
6. Authorized JavaScript origins: nếu có, nhập origin thật (ví dụ https://ua-tool.ruanyangshuaige.workers.dev). Authorized redirect URIs: chính xác origin + /api/auth/callback, ví dụ https://ua-tool.ruanyangshuaige.workers.dev/api/auth/callback. Không có dấu / ở cuối callback.
7. Create. Sao chép Client ID, Client Secret vào Cloudflare ở bước tiếp. Không gửi secret qua chat, không đưa vào GitHub hoặc frontend. Google có thể yêu cầu cấu hình/duyệt tùy tổ chức; chưa dùng scope Google Ads.
8. Khi thêm UA mới ở trạng thái External Testing, thêm email trong Google Audience Test users nữa.

## 3. Thêm Variables and Secrets
Cloudflare → Compute → Workers & Pages → ua-tool → Settings → Variables and Secrets → Add.
Thêm 4 mục sau trong môi trường Production:
| Name | Type | Value |
|---|---|---|
| GOOGLE_CLIENT_ID | Text hoặc Secret | OAuth Client ID |
| GOOGLE_CLIENT_SECRET | Secret | OAuth Client Secret |
| APP_ORIGIN | Text | Origin thật, ví dụ https://ua-tool.ruanyangshuaige.workers.dev (không trailing slash) |
| BOOTSTRAP_ADMIN_EMAILS | Secret | Email Google thật của bạn; nhiều admin phân cách dấu phẩy |
Lưu/Deploy changes theo dashboard. keep_vars=true trong wrangler giữ cấu hình dashboard khi GitHub deploy. Bootstrap chỉ dùng lần đầu D1 chưa có workspace; về sau quản lý whitelist bằng User Management. Không thêm UA thông thường vào bootstrap admin. Không submit thẻ/payment nếu chỉ dùng Free.

## 4. Update source trên GitHub (không cần Git CLI)
1. GitHub → ruanyangshuaige/ua-tool. Đảm bảo Private. Backup branch/tag V1.3 trước (tùy chọn nhưng nên làm).
2. Trong repo root chọn Add file → Upload files. Mở thư mục `UA Tool V1.4` đã giải nén, chọn file/folder bên trong (không upload nguyên folder lồng).
3. Upload các thư mục **src, worker, migrations, docs, cloudflare, tests** và các file **package.json, package-lock.json, index.html, vite.config.ts, tsconfig.json, tsconfig.worker.json, wrangler.jsonc (UUID đã thay), README.md, .gitignore**.
4. Không upload node_modules, dist, ZIP, .env, .dev.vars, Google client secret JSON, .bat hoặc file có dữ liệu thật. Nếu GitHub hỏi overwrite, dùng bản V1.4. File cũ không dùng như dist nếu tồn tại không ảnh hưởng build; tốt nhất bỏ khỏi repo ở commit riêng sau.
5. Commit vào main với message `V1.4 Google login + D1 shared workspace`. Nếu muốn review trước, tạo branch v1.4 rồi merge PR vào main khi đã chuẩn bị D1 + secrets.
6. Cloudflare → ua-tool → Settings → Build: build command `npm run build`, deploy command `npx wrangler deploy`, root directory trống (repo root), production branch main. Preview builds tắt để tránh preview URL chưa có OAuth callback. Node 22 (hoặc 24). Không dùng npm run deploy:demo.
7. Chờ Deployments Ready. Nếu workers.dev đang Disabled, config workers_dev:true sẽ bật lại khi deploy; kiểm tra Domains và URL. Nếu chưa bật, enable tại Domains. Frontend login sẽ public; API và mọi dữ liệu được bảo vệ bởi backend; không có mock sign-in trong build production. Không cần Zero Trust.
8. Mở URL thật. Nếu gặp lỗi callback mismatch, kiểm tra APP_ORIGIN và redirect URI ở Google Console; nếu Workspace unavailable, kiểm tra D1 binding ID/schema. Nếu email_not_allowed kiểm tra bootstrap/whitelist. Không dùng tài khoản Google thật để tạo campaign thật vì Ads vẫn mock.

## 5. Cấp quyền cho team & test
1. Admin email trong BOOTSTRAP_ADMIN_EMAILS đăng nhập Google trước. D1 tự seed tài nguyên fake, admin và hai mock Ads accounts được share cho bootstrap admin(s).
2. Administration → User Management → New user: tên, email Google UA, role UA, Active. Lưu và chờ Synced to D1. Admin role dùng cho người quản lý tool, không phải Google Ads Admin.
3. Google Ads Accounts → Edit → Shared emails: thêm email UA vào từng account demo. User whitelist và account grants là hai lớp khác nhau.
4. UA truy cập URL, Google Login, thấy My Ads accounts đúng quyền. Sync Accounts mô phỏng đồng bộ Ads directory; không có Google Ads API/OAuth scope.
5. Tạo preset, draft, custom GEO, creative thumbnail hoặc template ở một browser. Browser khác cùng account/team refresh workspace hoặc chờ 30s khi idle: dữ liệu xuất hiện. Khi sửa cùng thời điểm, stale write báo conflict; Refresh workspace để tải lại rồi nhập lại thay đổi. Không tự ghi đè.
6. Admin Activity History xem audit do server ghi; UA xem audit của mình. User Management disable UA → phiên API bị thu hồi ngay. Thử email chưa allowlist → không truy cập workspace.
7. Khi upload ảnh, thumbnail và metadata dùng chung, file gốc ở máy local. Không nhập dữ liệu ads thật hoặc secret vào demo.

## 6. Các bản cập nhật sau
Commit source mới lên main → Cloudflare tự build và deploy. Giữ UUID, Worker name, secrets. Nếu có migration mới, chạy migration remote trước/đúng thứ tự. Backup D1 qua dashboard/Time Travel và không rollback về V1.3 public mock nếu đang dùng dữ liệu mật. Khi lỗi có thể rollback bản V1.4 deployment trước, hoặc tạm disable workers.dev. D1 không rollback cùng Worker code.

## 7. Chi phí và giới hạn
Cloudflare Workers Free 100,000 request/day; D1 5 triệu row reads/day, 100,000 writes/day, 500 MB/database trên Free, 5 GB/account. Quota/mức có thể đổi; khi vượt giới hạn Free request thất bại, không tự nâng cấp Paid. Bản này không dùng R2, Queues, Google Ads, Cloudflare Access hoặc dịch vụ trả phí. Không cam kết vô điều kiện $0 nếu chủ tài khoản mua/nâng cấp các dịch vụ khác.
Tài liệu:
- https://developers.cloudflare.com/d1/get-started/
- https://developers.cloudflare.com/d1/platform/pricing/
- https://developers.cloudflare.com/d1/platform/limits/
- https://developers.cloudflare.com/workers/platform/limits/
- https://developers.cloudflare.com/workers/configuration/secrets/
- https://developers.google.com/workspace/guides/configure-oauth-consent
- https://developers.google.com/identity/protocols/oauth2/web-server
