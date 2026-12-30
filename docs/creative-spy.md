# VIAPP Creative Spy trong UA Tool

Đăng nhập Google như cũ, mở workspace live → Campaigns → Creative Spy. Không hiển thị ở demo. Admin và UA dùng chung metadata Spy trong toàn workspace, kể cả mã app đã lưu. Không đưa dữ liệu campaign riêng, token hay chi phí nội bộ vào Spy. Admin có thêm Activity và snapshot R2. Mã app được gợi ý từ Applications của workspace hiện tại. Creative Library gốc và luồng publish giữ riêng.

## Triển khai

Giữ cấu hình OAuth, D1 và Worker hiện có. Kiểm tra các migration đang chờ trước khi triển khai. File 0008_spy.sql chỉ thêm spy_items, spy_logs, spy_watches và index. Trên bản đã áp dụng đủ 0001–0007, dùng quy trình sau tại thư mục ua-tool.

~~~powershell
npm.cmd test
npm.cmd run test:integration
npm.cmd run build
npx.cmd wrangler deploy --dry-run
npx.cmd wrangler d1 migrations list ua-tool-db --remote
~~~

Sau khi kiểm tra đúng môi trường và các migration chờ, áp dụng bằng npx wrangler d1 migrations apply ua-tool-db --remote rồi npm run deploy. Không dùng cấu hình Worker standalone. Nếu rollback, khôi phục phiên bản Worker cũ và giữ nguyên các bảng spy_.

## Tùy chọn

- Thêm binding ai với binding SPY_AI vào wrangler.jsonc nếu cho phép gửi transcript tới Workers AI. Không phân tích file video trực tiếp.
- Thêm r2_buckets với binding SPY_ARCHIVE và bucket_name của bucket riêng tư để mở snapshot admin.
- Dùng wrangler secret put SPY_TG_TOKEN và wrangler secret put SPY_TG_CHAT riêng. Chỉ bật nếu cho phép gửi tên advertiser và trích đoạn copy vào nhóm. Dùng Cron hiện có tại 00, 06, 12, 18 giờ UTC, tối đa 10 mẫu/lần. Không quét nền tảng. Khi mất mạng sau khi đánh dấu đã gửi có thể bỏ sót tin.
- Chạy node docs/spy-poc.mjs ReelShort để kiểm tra nguồn độc lập, không dùng token Google Ads của UA Tool.
- Test Worker dùng Miniflare, D1 local và dữ liệu thử riêng.

## Sử dụng

Tracking → nhập chính xác advertiser trước khi nhập dữ liệu. Explorer → thêm từng mẫu hoặc dán mảng JSON tối đa 40 phần tử. Mỗi phần tử có các chuỗi sau.

- platform thuộc Google, Meta, TikTok, Mintegral. advertiser là tên trên nguồn. url là permalink HTTPS ổn định.
- geo là mã quốc gia hai chữ, lang là mã ngôn ngữ. Dùng từng nước riêng trong EU/GCC.
- vertical thuộc Short Drama, IPTV, Android Utility Apps, Khác. format thuộc Video, Image, Playable, Text, Other.
- first và last là ngày quan sát YYYY-MM-DD (UTC). copy là nội dung hoặc transcript có quyền sử dụng. app là mã nội bộ. Hai trường cuối có thể bỏ trống.
- Dùng cùng platform + URL + GEO sẽ bỏ qua bản trùng, kể cả khi ngày đã thay đổi. Chưa có cập nhật vòng đời tự động. Mở Chi tiết để gán một mã app chung hoặc xóa mã để bỏ khỏi Library.
- Điểm làm tròn = 70 × min(1, số ngày từ first đến last tính cả hai đầu / 30) + 30 × max(0, 1 − số ngày kể từ last / 30). Khoảng quan sát có thể gián đoạn. Không đo chi tiêu, CPI, ROAS hay hiệu quả IAA.
- Pilot hiển thị 1.000 bản ghi gần nhất, lọc phía client. Trước khi mở rộng cần phân trang server, chuẩn hóa ID nguồn, upsert ngày, index theo truy vấn và API riêng cho VIAPP UA Tool. core.ts xử lý dữ liệu, worker.ts là API /api/v1, main.tsx là UI, poc.mjs độc lập.
