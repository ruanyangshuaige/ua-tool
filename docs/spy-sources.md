# VIAPP • Đồng bộ quảng cáo thật

Trong workspace live mở Campaigns → Creative Spy → Tracking → Nguồn dữ liệu tự động. Admin cấu hình, UA xem trạng thái và Explorer. Chưa bật lịch mặc định. Một truy vấn chung cho mỗi nguồn. Chạy một lần thay cấu hình và dừng lịch cũ. Bật lịch & chạy lấy lượt đầu ngay. Cron kiểm tra mỗi 10 phút, nên giờ thực tế có thể chậm hơn lịch khoảng 10 phút. Tắt lịch giữ dữ liệu đã nhập. Không thay đổi ngân sách hay cấu hình Google Ads.

Tối đa 10 bản ghi/lượt, chưa phân trang. Chỉ chọn từng quốc gia EU. Kiểm tra liên kết Nguồn trước khi sử dụng. Không lưu file media, không suy đoán ngôn ngữ (und = chưa rõ), app, vertical hoặc CPI/ROAS. Trùng nền tảng + URL + GEO chỉ mở rộng khoảng ngày, giữ mã app. Danh sách Theo dõi advertiser riêng dùng cho Telegram, không tạo truy vấn mới. Chỉ dùng dữ liệu theo phạm vi được phép, kiểm tra quyền xử lý nội bộ, thời hạn lưu và xóa trước khi bật lịch. Không tự gửi dữ liệu sang AI. Nếu đã bật Telegram và advertiser khớp, nội dung có thể được gửi tới nhóm theo cấu hình hiện tại.

## Google • không cần tài khoản cho chế độ mẫu

1. Nhập VPN, chọn DE, nhấn Chạy một lần. Lượt đầu đọc một đoạn tệp công khai đã có SecureVPN.com khi kiểm tra. Dữ liệu Google thay đổi nên kết quả có thể khác. Xem link trong Explorer.
2. Mỗi lần tiếp theo đọc đoạn khác 512 KiB trong một tập con các tệp Google, lịch 30 phút. Tìm theo tên pháp nhân, tên công bố hoặc AR ID, không tìm nội dung video. Kết quả 0 chỉ áp dụng cho đoạn đã đọc. Có thể gặp mẫu cũ. Dữ liệu có ngày và liên kết, không có video gốc hay ad copy.
3. [Mô tả dataset](https://storage.googleapis.com/ads-transparency-center/api-data/README.txt) · [Điều khoản](https://adstransparency.google.com/terms). Google công bố EEA, Türkiye và Brazil. Không dùng API campaign để đọc đối thủ.

## Google • tìm toàn dataset bằng BigQuery, tùy chọn

1. Chọn project riêng tại [Google Cloud](https://console.cloud.google.com/projectcreate). Ưu tiên project không liên kết billing, dùng sandbox nếu tài khoản đủ điều kiện. [Bật BigQuery API](https://console.cloud.google.com/apis/library/bigquery.googleapis.com). Không chỉnh OAuth của UA Tool.
2. Trong [IAM & Admin → Service Accounts](https://console.cloud.google.com/iam-admin/serviceaccounts) chọn Create service account, đặt tên viapp-spy-reader. Chỉ cấp BigQuery Job User (roles/bigquery.jobUser) trên project riêng. Không cấp quyền Owner, Google Ads hay quyền đọc dữ liệu nội bộ.
3. Nếu chính sách tổ chức cho phép, mở service account → Keys → Add key → Create new key → JSON. Không tắt chính sách bảo mật nếu bị chặn. Không gửi file qua chat. Nén JSON thành một dòng và lưu trực tiếp làm secret bằng PowerShell trong thư mục ua-tool, thay đường dẫn thực tế.

       Get-Content -Raw -LiteralPath 'C:\duong-dan\key.json' | ConvertFrom-Json | ConvertTo-Json -Compress | npx.cmd wrangler secret put SPY_BQ_SA

4. Khi có SPY_BQ_SA, nguồn Google chuyển sang BigQuery. Chọn Chạy một lần để xem ước tính byte. Chưa có SPY_BQ_MAX_BYTES thì chỉ dry run. Nếu đồng ý, thêm secret SPY_BQ_MAX_BYTES với số nguyên byte tối đa mỗi truy vấn rồi chọn Chạy một lần. Worker dùng maximumBytesBilled. Nếu dự toán vượt trần sẽ không chạy. Lịch 24 giờ, lấy tối đa 10 kết quả mới nhất. [Giá BigQuery](https://cloud.google.com/bigquery/pricing) có mức miễn phí 1 TiB truy vấn mỗi tháng dùng chung, giới hạn mỗi truy vấn không bảo đảm tổng phí bằng 0. Kiểm tra quota, lịch và lượt chạy tay. Xóa SPY_BQ_SA để quay lại chế độ mẫu. Thu hồi khóa không dùng.

## TikTok

1. Vào [Commercial Content API](https://developers.tiktok.com/products/commercial-content-api/) → How to access → online application form. Đăng nhập TikTok for Developers bằng tài khoản tổ chức. Mô tả trung thực mục đích UA thương mại, GEO, dữ liệu cần, kiểm soát truy cập, thời gian lưu. Không tự nhận là nghiên cứu học thuật.
2. Chờ duyệt cho đúng mục đích. Nếu phạm vi không cho phép competitive intelligence thương mại, không bật. Hỏi commercial-research-questions@tiktok.com khi chưa rõ. Không dùng Marketing API hoặc cookie Creative Center.
3. Sau duyệt mở dự án được cấp quyền, lấy Client key và Client secret theo [Getting Started](https://developers.tiktok.com/docs/en/commercial-content-api-getting-started). Tạo secret SPY_TIKTOK_KEY và SPY_TIKTOK_SECRET. Worker tự xin client access token khi chạy.
4. Thử ReelShort hoặc từ khóa bản địa, DE/FR. [Query Ads](https://developers.tiktok.com/docs/en/commercial-content-api-query-ads) lấy 10 mẫu đầu trong 30 ngày đến hôm qua, lịch 6 giờ. Link chi tiết tạo từ ad ID cần kiểm chứng với tài khoản được duyệt.

## Meta

1. Đăng nhập Facebook cá nhân được phép đại diện team. Hoàn tất [xác minh danh tính và vị trí](https://www.facebook.com/id) theo yêu cầu của Meta. Mở [Ad Library API](https://www.facebook.com/ads/library/api/) và hoàn thành Get Started, đồng ý điều khoản nếu phù hợp.
2. Tại [Meta for Developers](https://developers.facebook.com/apps/) đăng ký developer, tạo hoặc chọn app phù hợp theo hướng dẫn Ad Library. Mở [Graph API Explorer](https://developers.facebook.com/tools/explorer/), chọn app đó và Generate User Access Token cho user đã được xác minh. Không dùng Page token hoặc App secret.
3. Chạy GET v27.0 /ads_archive với ad_type=ALL, ad_reached_countries=["DE"], search_terms=ReelShort, fields=id,page_name,ad_delivery_start_time. Nếu Meta yêu cầu thêm bước xét duyệt, hoàn tất ở app dashboard. Chỉ bật khi được phép dùng cho UA.
4. Lưu token với tên SPY_META_TOKEN. Kiểm tra hạn ở [Access Token Debugger](https://developers.facebook.com/tools/debug/accesstoken/), thay token trước khi hết hạn. Lịch 6 giờ, 10 mẫu ACTIVE đầu. Ngày cuối là ngày hệ thống quan sát trạng thái ACTIVE, không chứng minh phân phối liên tục. [Phạm vi Ads Archive](https://developers.facebook.com/docs/graph-api/reference/ads_archive/) không bảo đảm quảng cáo thương mại chỉ chạy ngoài EU.

## Cách nhập khóa an toàn

Cloudflare Dashboard → Workers & Pages → ua-tool → Settings → Variables and Secrets → Add → Secret. Nhập đúng tên, giá trị và lưu bản cập nhật. Hoặc trong CMD tại thư mục ua-tool chạy từng lệnh cần thiết rồi dán giá trị vào prompt ẩn.

    npx.cmd wrangler secret put SPY_TIKTOK_KEY
    npx.cmd wrangler secret put SPY_TIKTOK_SECRET
    npx.cmd wrangler secret put SPY_META_TOKEN
    npx.cmd wrangler secret put SPY_BQ_MAX_BYTES

Không thêm khóa vào Git, Vite, chat hoặc ảnh chụp. Cấu hình secret có thể tạo phiên bản Worker mới. Refresh Tracking sau khi lưu. Đã cấu hình chỉ xác nhận có khóa. HTTP 400 kiểm tra tham số/quyền, 401/403 kiểm tra token/quyền, 429 chờ hạn mức. Khi gặp lỗi định kỳ hãy tắt lịch. Không dùng scraping để thay thế.

Mẫu mô tả hồ sơ (điền thông tin thật trước khi gửi)

VIAPP requests access for internal commercial Android user acquisition and competitive creative analysis. We intend to query publicly disclosed ads in EU markets and retain limited advertiser metadata, source links, dates and available ad text for [retention period]. Access is restricted to authorized staff. We do not resell datasets or infer competitors' private spend or revenue. Please confirm whether this commercial use, retention and internal alerts are permitted.
