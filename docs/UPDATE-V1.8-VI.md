# UA Tool V1.8 — Monitoring & Telegram Alerts
Cập nhật trên V1.7.5. Giữ mọi chức năng cũ, dữ liệu, cấu hình và quyền Google Ads. Monitoring chỉ đọc; không tự Pause/Enable, đổi bid hay ngân sách. Chưa tích hợp AdMob API.

## 1. 5 cảnh báo và cách tính
Mỗi Ads account có một subscription do một UA sở hữu để chống gửi trùng. Chọn tất cả Android Apps hoặc một app; chỉ campaign ENABLED, tối đa 100 campaign trong scope. Ngưỡng tiền theo currency của account (không mặc định USD). Bảng dưới là giá trị mặc định có thể sửa/tắt riêng từng rule.

| Rule | Điều kiện mặc định |
|---|---|
| Spend spike + low ROAS | Campaign ROAS: spend >= 50, tăng >= 2x so với cùng giờ hôm qua, ROAS < 50%. Baseline spend > 0. |
| High CPI | Campaign CPI: ngày đầy đủ gần nhất đã qua buffer, spend >= 20 và >= 20 installs; CPI thực tế >= target hiện tại x 1.5. |
| No conversion value | Campaign ROAS: spend >= 50 hôm nay trong giờ đã qua buffer, attributed conversion value = 0. |
| Conversion drop | Ngày đầy đủ: spend >= 20, volume giảm >= 50% so với trung bình 7 ngày trước; baseline >= 30/ngày. CPI dùng biddable app installs, ROAS dùng Google Ads conversions; yêu cầu đủ 7 ngày và ít nhất 3 ngày có volume. |
| Scaling opportunity | ROAS >= target hiện tại x 1.2 và spend >= 30/ngày, ít nhất 80% ngân sách ngày hiện tại trong từng ngày của 3 ngày liên tiếp. Chỉ budget daily không shared, target hợp lệ. Không phải tín hiệu budget-limited chính thức. |

ROAS = conversion value / cost x 100. CPI = cost / installs, không tính khi installs = 0. No conversion value không khẳng định doanh thu AdMob bằng 0. Conversion attribution có thể chậm hơn buffer, nên kiểm tra Google Ads trước khi quyết định. Dữ liệu lịch sử dùng bid/budget HIỆN TẠI làm mốc, không phải bid/budget lịch sử. Scope chỉ Android App campaign acquisition CPI/ROAS, không áp dụng cho campaign khác. Không suy diễn từ dữ liệu thiếu, baseline không hợp lệ hay GAQL partial; màn hình hiển thị warning. Nếu API không trả đúng schema cho loại báo cáo, rule tương ứng bị bỏ qua. Múi giờ theo account. Buffer mặc định 3h: lúc 14h chỉ lấy giờ 00–10 (cutoff 11h), hàng ngày dùng ngày hôm qua khi qua 03h, trước đó dùng D-2. 

## 2. Apply SQL D1 trước khi deploy
Cloudflare → Storage & databases → D1 → ua-tool-db → Console. Mở migrations/0007_alerts.sql. Copy từng câu riêng (6 câu, 4 CREATE TABLE + 2 CREATE INDEX), Execute từng câu. Chỉ chạy migration mới; không reset D1.
Kiểm tra:
```sql
SELECT name FROM sqlite_master WHERE type='table' AND name IN ('alert_subscriptions','alert_incidents','alert_events','alert_scheduler_guard');
```
Phải thấy 4 bảng. Với lịch sử chạy SQL tay, tiếp tục Console thay vì chạy toàn bộ migration qua CLI. Không xóa bảng cũ.

## 3. Update source + GitHub
Giải nén ZIP đè vào C:\Users\Admin\Downloads\ua-tool (đang V1.7.5); ZIP chỉ có file thêm/sửa, không chứa wrangler.jsonc, .git, node_modules, secrets, DB ID. 
Mở wrangler.jsonc HIỆN CÓ của bạn, thêm dòng sau ở cấp root (ví dụ sau dòng "preview_urls": false,). Giữ nguyên DB UUID thật, bindings, keep_vars và các settings production:
```json
"triggers": { "crons": ["*/2 * * * *"] },
```
Nếu đã có triggers, thêm cron đúng vào danh sách hiện có thay vì tạo khóa thứ hai. JSONC đúng cú pháp. Cron chạy 1 tick / 2 phút, một account đến hạn / tick. Không cần xóa các biến Google Ads hiện tại. ALERTS_ENABLED mặc định off khi thiếu biến.
CMD:
```cmd
cd /d "C:\Users\Admin\Downloads\ua-tool"
npm ci
npm test
npm run build
git status
git add src worker tests migrations docs README.md package.json package-lock.json wrangler.jsonc
git diff --cached --stat
git commit -m "Upgrade UA Tool to v1.8 Telegram alerts"
git push origin main
```
Dừng nếu test/build lỗi; không push .dev.vars, token hay secrets. Kiểm tra Cloudflare Workers & Pages → ua-tool → Deployments: Ready build mới, Git commit đúng; Settings → Triggers / Cron Triggers: có */2 * * * *. Nếu dashboard không thấy, kiểm tra config đã được deploy. Cron thay đổi có thể cần thời gian lan truyền. Ctrl+F5 trên tool và kiểm tra footer v1.8.

## 4. Tạo Telegram Bot
1. Telegram → tìm @BotFather (chính thức) → /newbot → đặt tên + username kết thúc bằng bot. Copy token; không đưa vào GitHub, chat công khai, frontend hoặc ảnh chụp.
2. Tạo group riêng cho team UA (không public, không mời người không được phép xem dữ liệu Ads). Add bot vào group, cho phép gửi tin. Dùng bot mới riêng cho tool, không dùng webhook hay bot đang có ứng dụng khác polling.
3. Cloudflare → ua-tool → Settings → Variables and Secrets → Add → Production:
   - TELEGRAM_BOT_TOKEN: Secret, token BotFather.
   - Ban đầu chưa cần TELEGRAM_CHAT_ID. Giữ ALERTS_ENABLED off.
   Deploy.
4. Trong group gửi lệnh /start@ten_bot_cua_ban (thay đúng username) để bot nhận event kể cả privacy mode mặc định. Đăng nhập UA Tool bằng admin có quyền Ads thật, chọn một tài khoản trong Monitoring & alerts → Telegram setup → Find group IDs. Copy ID âm đúng group (thường -100...). Không chia sẻ token bằng URL. Nếu không ra, gửi lại command trong group, chờ 30s rồi thử; bot phải ở group, không có webhook/getUpdates consumer khác.
5. Thêm TELEGRAM_CHAT_ID: Secret, giá trị ID âm vừa lấy. Deploy. Trong UA Tool admin → refresh → Test Telegram. Group nhận tin test chung không chứa dữ liệu Ads. Hạn chế một test trong 5 phút cho cả tool.
6. Sau test đúng group, thêm ALERTS_ENABLED: Text = true; Deploy. Kiểm tra Cron Trigger và tool. Để dừng gửi toàn bộ, đặt ALERTS_ENABLED=false rồi deploy (không xóa OAuth hoặc subscription). Cần kiểm tra lại group thành viên mỗi khi thay đổi; nếu đổi chat ID, các UA phải xác nhận lại và lưu settings. Token mới cần update Secret và test.

## 5. UA sử dụng
- Monitoring & alerts → chọn Ads account được share cho email đăng nhập (Google Ads OAuth thật + whitelist tool).
- Chọn app hoặc tất cả Android Apps, điều chỉnh rule/ngưỡng, interval mục tiêu 15/30/60 phút, cooldown 1–24h, lag và recovery.
- Preview now: đọc Ads thật, hiển thị matching rules/warnings, không gửi Telegram. Dùng ngưỡng phù hợp account và kiểm tra cùng ngày/múi giờ trong Manage Campaigns.
- Bật Enable monitoring, tick xác nhận tất cả thành viên group được phép xem metrics của tài khoản này và Save settings. Nếu group không đáp ứng, KHÔNG bật monitoring cho account đó. Có thể để tắt và preview thủ công. Thay đổi settings phải xác nhận lại khi enable.
- Đợi cron kiểm tra đến hạn; nếu có rule match, group nhận tối đa 8 cảnh báo/1 digest kiểm tra, ưu tiên critical. Refresh để xem Last check, Next due, Alert history. Không có match thì không gửi. Nếu không thấy, kiểm tra switch, cron, Google Ads grant, ngưỡng, lỗi và lag. Có thể thử một account pilot, chỉnh ngưỡng thấp cho một rule thực sự match ở preview (không phải tạo spend mới).
- Chống spam: mỗi campaign/rule chỉ gửi một lần trong cùng cửa sổ quan sát, cooldown mặc định 4h cho lần gửi tiếp theo; recovery tối đa một lần khi quan sát mới bình thường. Mỗi tick chỉ 1 digest, các rule dư được xét lại ở tick sau. D1 giữ incident và event khi gửi thành công, lỗi hoặc kết quả chưa biết. Không tự gửi lại cùng cửa sổ nếu Telegram timeout/UNKNOWN/REJECTED; kiểm tra log và permission trước. SENDING có thể là kết quả không xác định khi worker bị dừng.
- Một UA làm owner cho mỗi account, không gửi trùng nếu nhiều UA cùng có quyền Ads. Owner stop & release để chuyển ownership; admin cũng có thể release nếu Google Ads thực sự share account đó cho admin. Sử dụng grant của owner, không lấy quyền MCC toàn công ty. Nếu owner bị revoke/logout OAuth/disconnect hoặc mất quyền Ads, lịch kiểm tra lỗi/không gửi; reassignment cần kết nối đúng tài khoản. Session trình duyệt không cần mở. Khi UA không còn nhìn thấy account, admin có quyền Ads cần release hoặc tắt global switch. Giữ alert history riêng theo owner. Audit log ghi thao tác cấu hình.
- Group dùng chung là một điểm đến duy nhất, chưa routing riêng từng UA/chat. Thành viên group có thể đọc toàn bộ dữ liệu được gửi. Chỉ bật tài khoản mà tất cả thành viên có quyền xem.

## 6. Quota, test và giới hạn
Không thêm paid service, không yêu cầu add thẻ. Vẫn có quota Worker Free (CPU, subrequests, D1, Google Ads API). Cron mỗi phút, tối đa một tài khoản mỗi lượt. 13 tài khoản cần 1.248 lượt trong 1.440 lượt có thể chạy mỗi ngày, với 2 lượt dự phòng mỗi chu kỳ 15 phút. Account lớn/GAQL chậm/CPU quota có thể làm lịch lỗi, không bảo đảm realtime; nếu cần thử trước với 1 account, phạm vi app nhỏ. Kiểm tra Cloudflare Metrics, Logs nếu có; không bật paid plan tự động. Worker/Telegram không cam kết exactly-once; bảo thủ đánh dấu trước khi gửi, có thể bỏ sót tin khi delivery không chắc chắn để giảm spam. Không có hệ thống tự điều chỉnh ngân sách/bid/status.
Kiểm thử local: TypeScript và Vite build, unit test và local Worker/D1 với Ads + Telegram giả lập. Chưa kết nối Telegram hoặc chạy cron trên production, chưa kiểm chứng GAQL thực tế hoặc quota ở account của bạn. UI browser smoke chưa được xác nhận trên máy này. Nên rollout với account pilot trước khi opt-in team.
