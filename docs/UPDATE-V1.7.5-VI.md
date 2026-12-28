# UA Tool V1.7.5 — Manage Campaigns thật

Bản cập nhật cho V1.7.4. Giữ toàn bộ luồng tạo CPI/ROAS, creative 3 mode, naming, conversion, D1, Google login, audit, UI theme, Paused khi tạo. Không xử lý riêng lỗi conversion APP40. Không tự bật/tăng ngân sách campaign.

## 1. Bổ sung bảng quản lý campaign
- Account selector giữ nguyên tab Manage khi đổi account, chỉ account được chia sẻ cho Google identity hiện tại. Real Android App campaigns; không lẫn dữ liệu simulation.
- Filter app, trạng thái, strategy, GEO target, tên/ID; sort spend, ROAS, budget, name. Date Today/Yesterday/Last 7/30 days/custom (tối đa 91 ngày, theo múi giờ account). Sync thủ công, không có background polling.
- Cost, biddable app installs, actual CPI = cost / installs, Google Ads conversion value và actual ROAS = conversion value / cost. Giá trị Google Ads không đồng nghĩa doanh thu tổng AdMob; dữ liệu có độ trễ. Thiếu dữ liệu/mẫu số 0 hiển thị dấu —, warning khi API trả kết quả không đầy đủ. Chi phí dùng đơn vị tiền của account.
- Click tên campaign để mở ad groups. Có thể thêm groups theo creative đúng app, validate và tạo PAUSED, không chỉnh budget parent.
- Click budget/bid để đưa dòng vào Bulk Actions; tick nhiều dòng để chỉnh tối đa 20 campaign/batch. Budget đặt số tiền hoặc tăng/giảm số tiền/%; CPI/ROAS chỉ tác động dòng cùng strategy, không chuyển strategy. Status Pause/Enable. Không hỗ trợ Remove thật.
- Budget chia sẻ/non-daily/không xác minh được và portfolio/no-target hoặc bidding chưa hỗ trợ bị chặn. Không đổi loại bidding hay conversion. Chỉ target hiện có đủ điều kiện.
- Duplicate draft (một hoặc nhiều campaign; mỗi campaign review lần lượt): prefill app, target, budget, GEO preset và language khi match chính xác, location nếu API trả. Nếu không match phải chọn thủ công. Conversion tự chọn lại theo app. Có thể tái sử dụng cấu trúc nhóm và creative set từ job do UA này tạo trong V1.7.3+ còn snapshot và creative tương thích; các campaign khác chọn creative và số nhóm. Không tải ảnh/video gốc từ Google Ads hoặc sao chép mọi cấu hình lịch sử. Chỉ tạo draft PAUSED, review lại GEO, location, dates, naming, language, conversion, nhóm và assets. Nếu không có preset GEO phù hợp, tạo custom market trước. Ảnh gốc vẫn cần trong IndexedDB như trước.
- Review & validate: server đọc lại settings thật, kiểm tra permission, gọi validateOnly; hiển thị trước/sau từng dòng. Sau khi UA tick xác nhận, Apply real changes; ticket 5 phút, re-read/hash và D1 claims. Batch atomic, không partial failure; kết quả từng dòng cùng trạng thái batch. Không retry tự động. Edit history riêng theo email/account, Activity History server audit theo email. UNKNOWN/APPLYING khóa campaign; xác minh Google Ads và liên hệ admin/developer để reconcile, không xóa claims hoặc gửi lại khi chưa đối chiếu.
- Nếu một người chỉnh trực tiếp trong Google Ads giữa lần đọc cuối và write, API không cung cấp compare-and-swap; UA nên không chỉnh song song campaign đó trong Ads hoặc tab khác.

## 2. Migration D1 (bắt buộc)
Trước khi push source, vào Cloudflare → Storage & databases → D1 → ua-tool-db → Console (DB đang binding DB). Mở file migrations/0006_ads_manage.sql.
Copy từng câu SQL riêng (3 câu) vào Console và Execute, bỏ comment. Không xóa bảng cũ. Xác minh:
```sql
SELECT name FROM sqlite_master WHERE type='table' AND name IN ('ads_manage_jobs','ads_manage_claims');
```
Phải thấy 2 bảng. Không chạy lại migration 0001–0005 nếu đã hoàn thành. Nếu đã dùng Wrangler migration bookkeeping và config trỏ đúng DB thật thì có thể dùng npx wrangler d1 migrations apply DB --remote; với lịch sử chạy SQL thủ công nên dùng Console như trên.

## 3. Update GitHub
Giải nén ZIP đè trực tiếp vào C:\Users\Admin\Downloads\ua-tool đang ở V1.7.4. Không thay wrangler.jsonc, DB UUID, secrets, OAuth, .git. CMD:
```cmd
cd /d "C:\Users\Admin\Downloads\ua-tool"
git status
npm ci
npm test
npm run build
git add src worker tests migrations docs README.md package.json package-lock.json
git diff --cached --stat
git commit -m "V1.7.5 - Live campaign management"
git push origin main
```
Đợi deployment Ready, Ctrl+F5, kiểm tra version 1.7.5. Các chức năng tạo campaign V1.7.4 không cần thay quyền.

## 4. Bật quyền quản lý thật (sau khi test đọc và validate)
Mặc định quản lý chỉ đọc/validate; không cần thêm biến để test.
Trong worker ua-tool → Settings → Variables and Secrets (production), thêm Text:
- GOOGLE_ADS_MANAGE_ENABLED = true
- GOOGLE_ADS_MANAGE_EMAILS = email pilot (có thể thêm danh sách email phân cách dấu phẩy). Nếu bỏ trống, dùng danh sách quyền ghi hiện có.
Vẫn phải có GOOGLE_ADS_ENABLED=true, GOOGLE_ADS_WRITE_ENABLED=true, và email nằm trong GOOGLE_ADS_WRITE_EMAILS nếu biến đó có cấu hình. Quyền này không vượt quyền Ads thật của user. Giữ GOOGLE_ADS_MANAGE_ENABLED=false nếu chưa muốn chỉnh sửa thật. Deploy biến và Ctrl+F5. Không thêm credit card, dịch vụ trả phí hoặc billing plan.

## 5. Test trên tài khoản pilot
- Manage Campaigns: so sánh 1 account/1 campaign với Google Ads cùng ngày, timezone, currency; kiểm tra filters, expand group, Sync. 
- Chọn 1 campaign đang Paused để test budget nhỏ hoặc CPI/ROAS đúng strategy (không Enable). Review & validate; so sánh Before → After. Khi chưa bật biến quản lý, Apply bị disable.
- Bật permission cho email pilot, validate lại rồi Apply real changes. Kiểm tra Google Ads và Edit history, Activity History. Nhấn lại không tạo thêm mutation.
- Thử chọn 2 campaign CPI/ROAS (khác nhau): đổi CPI chỉ dòng CPI, đổi ROAS chỉ dòng ROAS. Validate trước, không áp dụng nếu chưa cần.
- Test Duplicate: tạo nháp từ campaign thật; kiểm tra đúng app và market, creative. Validate và create PAUSED nếu muốn.
- Test Add paused groups trên 1 campaign, no EU political advertising theo đúng nội dung, validate và xác nhận.
- Không Enable campaign khi chưa muốn chạy thật. Không tự chỉnh budget trên campaign đang chạy trong lúc test. Nếu UNKNOWN/APPLYING, xem Google Ads và edit history, không retry.

## 6. Nền tảng Telegram tương lai
Có pure function spendAlert trong src/manage-model.ts kèm tests. Chỉ đánh giá hai window đã hoàn chỉnh, cùng currency, có baseline >0, min spend, tỷ lệ spend và ngưỡng ROAS. Không hiện alert production, không cron, không bot token, không Telegram call và không tự Pause/Enable.
Gợi ý bản sau: Cloudflare Worker scheduled job → đọc Ads theo từng identity được ủy quyền → lưu snapshot theo account/campaign/time zone trong D1 → so sánh cửa sổ cùng độ dài/cùng giờ (baseline ngày trước hoặc trung vị 7 ngày) → quy tắc min spend + spend spike + ROAS thấp, chờ độ trễ conversion → cooldown & unique alert ID chống spam → Telegram bot gửi cho nhóm UA được phép. Cần quyền rõ ràng cho account/token chạy nền, quản lý revocation, secret BOT_TOKEN và chat ID, quota, opt-in per account, và không gửi raw token/account data ra ngoài. Alert chỉ thông báo, không tự tăng budget hoặc pause. Ngưỡng ví dụ: tiêu >= $50, tăng >=2x so với baseline cùng giờ, ROAS <50%, chỉnh riêng mỗi app/market. Không áp dụng chung cho mọi campaign nếu chưa thống nhất.

## 7. Kiểm thử và giới hạn
Build frontend/Worker TypeScript, 61 unit tests, 3 local integration suites với D1 thực local và Google Ads giả lập. Browser automation đã viết nhưng môi trường hiện tại thiếu Chromium executable nên chưa chạy được UI smoke; chưa gửi Google Ads mutation production. Cần pilot test thật để xác nhận GAQL và behavior theo account. Không thêm background requests hay yêu cầu paid plan; vẫn chịu giới hạn Workers Free/D1/Google Ads API.
