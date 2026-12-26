> Historical V1.5 setup. For updating a working V1.5 installation use UPDATE-V1.6-VI.md.

# UA Tool V1.5 — cập nhật GitHub & Google Ads API chỉ đọc

Dành cho Worker đang chạy V1.4, repository ruanyangshuaige/ua-tool. Không tạo Worker mới; không tạo D1 mới. Không cần Zero Trust hoặc R2. Google Ads API đọc dữ liệu thật; toàn bộ màn tạo camp/ad group/conversion cũ vẫn mô phỏng, không gửi mutation tới Google Ads.

## 1. Google Cloud: dùng đúng project đang có OAuth của V1.4

1. Mở https://console.cloud.google.com/ và chọn project chứa GOOGLE_CLIENT_ID của V1.4.
2. APIs & Services > Library > Google Ads API > Enable. Mở trang Google Ads API Overview: https://console.cloud.google.com/apis/api/googleads.googleapis.com/overview (chọn đúng project).
3. Kiểm tra API access level. Xin Explorer access (hoặc Basic nếu Explorer không khả dụng). Test access chỉ sử dụng tài khoản thử nghiệm, không đọc được tài khoản production. Điền mô tả trung thực: internal UA tool, tối đa 5 users, authenticated Google account, read-only account discovery and conversion-action metadata, no advertising mutations. Chờ Google duyệt nếu cần.
4. Theo tài liệu cập nhật 09/09/2026, developer token đã sunset; quyền API gắn với Google Cloud project tạo OAuth client. Không tạo MCC chỉ để lấy developer token. Tham khảo: https://developers.google.com/google-ads/api/docs/api-policy/developer-token và https://developers.google.com/google-ads/api/docs/api-policy/access-levels
5. Google Auth Platform > Data Access > Add or remove scopes: thêm https://www.googleapis.com/auth/adwords. Giữ openid, email, profile. Nếu không thấy, nhập thủ công scope. Lưu.
6. Google Auth Platform > Audience: nếu External/Testing, thêm email của tất cả UA vào Test users. Với Workspace cùng tổ chức, Internal có thể phù hợp nếu tổ chức cho phép. Với External/Testing, refresh token thường hết hạn sau 7 ngày khi dùng Ads scope; UA Reconnect khi cần. Nếu muốn đưa ra Production, thực hiện các yêu cầu xác minh OAuth/brand của Google theo tình trạng app, không tự bỏ qua.
7. Google Auth Platform > Clients > client web hiện tại. Giữ Authorized JavaScript origins (nếu đã cấu hình) là https://ua-tool.ruanyangshuaige.workers.dev và Authorized redirect URI chính xác là https://ua-tool.ruanyangshuaige.workers.dev/api/auth/callback . Không thêm dấu / sau callback. Giữ Client ID/Client Secret đang chạy; không đổi project.
8. Mỗi UA phải có quyền vào Google Ads account bằng chính email đăng nhập; nếu UA có quyền trên MCC, công cụ đọc hierarchy của MCC đó. Không dùng một refresh token của Admin cho cả team.

OAuth Google Ads chỉ có scope adwords, không có scope chỉ đọc riêng. Quyền ứng dụng ở mức mã nguồn: endpoint ngoài chỉ là ListAccessibleCustomers và GAQL Search; không có mutate. Có thể cấp quyền Google Ads Read-only cho người chỉ đọc, nhưng không thay đổi quyền của UA cần vận hành Ads bên ngoài tool.

## 2. D1: bổ sung bảng mã hóa thông tin OAuth

Mở Cloudflare > Storage & databases > D1 > ua-tool-db > Console. Chạy nội dung file migrations/0002_ads_read.sql, chỉ 1 câu CREATE TABLE IF NOT EXISTS ads_credentials. Kiểm tra Tables thấy ads_credentials. Không xóa/recreate database, không chạy seed-local.ts, không reset workspace. Đây là migration bổ sung, không đụng dữ liệu V1.4. Có thể chạy lại an toàn. Không cần chạy migration 0001 nếu V1.4 đã hoạt động.

## 3. Cloudflare: giữ nguyên secrets V1.4

Workers & Pages > ua-tool > Settings > Variables and Secrets. Thêm một Secret mới:
- ADS_TOKEN_KEY: 64 ký tự hex ngẫu nhiên, tạo ngay trên máy bạn. Trong Windows CMD (đã cài Node):
  `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`
  Copy kết quả vào Secret. Không gửi cho ChatGPT, không lưu trong GitHub, không thay đổi sau khi cấp quyền (đổi key làm UA phải reconnect). Nếu cần xoay key, xóa grants cũ theo quy trình admin và cho UA reconnect.
- GOOGLE_ADS_ENABLED: Text, đặt false lúc đầu. Sau khi deploy thành công và được Google cấp production access, đổi thành true và deploy lại.
- Giữ nguyên GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, APP_ORIGIN=https://ua-tool.ruanyangshuaige.workers.dev, BOOTSTRAP_ADMIN_EMAILS.

Lưu ý: wrangler.jsonc trong ZIP là template với database_id = 000...; **KHÔNG ghi đè file wrangler.jsonc đang chạy thật**, giữ DB UUID thật và keep_vars:true. Giữ binding DB, ASSETS, Worker name ua-tool, workers_dev và preview_urls:false. Không commit .dev.vars, .env, token, key. Không cần developer token cho Google Ads API cloud-managed hiện tại. Biến GOOGLE_ADS_DEVELOPER_TOKEN tùy chọn tương thích cũ, không cần thêm.

## 4. Cập nhật repo GitHub đã kết nối

1. Backup thư mục C:\Users\Admin\Downloads\ua-tool và đảm bảo không có thay đổi chưa commit cần giữ. Giải nén ZIP vào thư mục mới.
2. Copy nội dung src/, worker/, migrations/, tests/, docs/, package.json, package-lock.json, README.md, tsconfig.json, tsconfig.worker.json, vite.config.ts, index.html, .gitignore vào thư mục repo hiện tại, ghi đè file trùng tên. Giữ wrangler.jsonc thật, thư mục .git và các cấu hình riêng. Không copy file SQL fixture, node_modules, dist hay .env. Chú ý thư mục cloudflare/ cũ là tài liệu lịch sử, không dùng Pages static.
3. Mở CMD:
   ```bat
   cd /d "C:\Users\Admin\Downloads\ua-tool"
   git status
   npm ci
   npm test
   npm run build
   git add src worker migrations tests docs package.json package-lock.json README.md tsconfig.json tsconfig.worker.json vite.config.ts index.html .gitignore
   git diff --cached --stat
   git status
   git commit -m "V1.5: read-only Google Ads API per UA"
   git push origin main
   ```
   Nếu dùng GitHub Desktop: chọn repository, xem danh sách thay đổi, kiểm tra không có secret và không đổi DB UUID, commit và push.
4. Cloudflare > Workers & Pages > ua-tool > Deployments: kiểm tra deployment từ main có trạng thái Ready. Build command npm run build; deploy command npx wrangler deploy. Giữ configuration và production variables đang có. Nếu không tự deploy, kiểm tra Git integration hoặc dùng npm run deploy trên máy đã đăng nhập Wrangler (chỉ khi wrangler.jsonc chứa UUID thật).
5. Đặt GOOGLE_ADS_ENABLED=true và lưu/deploy. Mở URL tool.

## 5. Test với 2 UA trước khi triển khai toàn team

- Đăng xuất V1.4 rồi đăng nhập lại V1.5. Chọn đúng Google email đã vào whitelist, chấp thuận Ads scope. Không chia sẻ token.
- Google Ads · Live > Accounts & conversions là trang mặc định. Tự tải account, tự đọc conversion của account đầu tiên. Chọn account khác để đọc conversion tương ứng. Lọc theo App ID. CPI: Google Play download enabled; ROAS IAA: event ad_impression enabled, primary và API xác nhận không bắt buộc default value. Đây chỉ là gợi ý, không bảo đảm eligibility hoặc dữ liệu giá trị thực tế.
- UA A và B có quyền khác nhau: so sánh danh sách với Google Ads UI của từng email. Admin của UA Tool không mặc nhiên xem account thật của UA khác. Live data không được chép vào database workspace chung, không trộn với account/conversion giả lập.
- Thu hồi chia sẻ Ads của một UA, Sync now lại. Tài khoản không còn được xác nhận không thể đọc conversion. Disable UA ở User Management thì session bị thu hồi và local Ads grant bị xóa.
- Activity History lưu người đọc, thời gian, số lượng kết quả/partial; không lưu danh sách account ID thật, conversion thật, token trong audit. Google Ads data không giữ ở localStorage.
- Test lại Create campaigns > Review > Confirm simulation. Không có Ads spend hoặc tạo camp thật.

## Troubleshooting

- API setup required: bật flag, cấu hình đủ key, client ID và secret; deploy Worker mới. 
- D1 lỗi: chạy 0002_ads_read.sql trong D1 đúng binding.
- Access denied/403: Google API chưa Enable, project chưa có Explorer/Basic, tài khoản test-only, chưa được share, UA chưa consent hoặc Workspace admin chặn OAuth.
- Không cấp Ads permission: chọn Sign in without requesting Ads permission để vào workspace cũ; Connect/Reconnect khi sẵn sàng. Grant đã có vẫn có thể sử dụng cho đến khi Disconnect.
- Refresh token hết hạn (External Testing): bấm Reconnect. Disconnect chỉ xóa token khỏi tool; để thu hồi consent trên Google, vào https://myaccount.google.com/connections.
- Nếu đồng bộ một phần, đọc cảnh báo; tối đa 20 direct account, 6 manager roots, 2 trang hierarchy và 3 trang conversion mỗi request. Conversion đọc lại quyền trước query. Không có retry tự động / sync nền. Một số account bị hủy/không có quyền đọc chi tiết có thể không hiện.
- Rate limit/limit Free: chờ và thử lại; không nâng paid plan tự động. Google Ads API miễn phí, nhưng có quota; Worker/D1 Free có giới hạn. Không đảm bảo dịch vụ bên thứ ba miễn phí vô thời hạn.
- Rollback: đặt GOOGLE_ADS_ENABLED=false trước; redeploy V1.4 commit đã hoạt động nếu cần. Giữ D1 và bảng mới, không xóa DB.

Docs chính thức:
- https://developers.google.com/google-ads/api/docs/api-policy/developer-token
- https://developers.google.com/google-ads/api/docs/api-policy/access-levels
- https://developers.google.com/google-ads/api/docs/account-management/listing-accounts
- https://developers.google.com/google-ads/api/fields/v26/conversion_action
- https://developers.google.com/identity/protocols/oauth2
- https://developers.cloudflare.com/workers/platform/limits/
- https://developers.cloudflare.com/d1/platform/pricing/
