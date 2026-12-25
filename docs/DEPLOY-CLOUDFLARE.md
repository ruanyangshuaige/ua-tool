# Deploy UA Tool V1.3 lên Cloudflare Pages (demo)

## 0. Chuẩn bị & giới hạn

- Tài khoản Cloudflare Free, trình duyệt, file `Cloudflare-Pages-Upload.zip` trong thư mục UA Tool V1.3. ZIP này chứa index.html và assets/ ở root, đã build sẵn.
- Không cần tên miền, Node, npm, Python, Worker, D1, R2 hay kết nối Google Ads để deploy demo. Cloudflare Pages static requests miễn phí theo docs tại thời điểm kiểm tra; bản này không dùng Functions. Không đăng ký thêm dịch vụ trả phí.
- Chỉ demo dữ liệu giả: mọi người mở cùng URL nhưng mỗi browser/profile giữ data/audit/grants riêng bằng localStorage. Mock login không xác minh danh tính; không phải phân quyền an toàn. Site Pages mặc định có thể truy cập công khai. Không dùng email thật, token, mật khẩu, thông tin chiến dịch thật. Không dùng để chạy quảng cáo thật.
- Khi cần production dùng chung: OAuth thật, server-side account authorization, D1, private assets, audit server-side và access protection. Chưa triển khai trong V1.3.

## 1. Đăng nhập Cloudflare

1. Mở https://dash.cloudflare.com/
2. Tạo tài khoản miễn phí hoặc đăng nhập tài khoản hiện có. Xác thực email nếu Cloudflare yêu cầu.
3. Chọn account muốn dùng trong dashboard. Mở Workers & Pages (có thể ở Compute).

## 2. Tạo Pages project

1. Chọn Create application.
2. Chọn Get started / Pages rồi chọn Drag and drop your files (Direct Upload). Nếu nằm ở màn tạo Worker, chuyển sang Pages.
3. Nhập Project name, ví dụ `ua-tool-demo` (nếu tên đã được dùng, chọn tên khác).
4. Kéo thả **Cloudflare-Pages-Upload.zip**. Không kéo cả ZIP source, vì index.html phải ở root của upload. Cũng có thể upload trực tiếp thư mục dist nếu dashboard hỗ trợ folder.
5. Chọn Deploy site. Chờ upload hoàn thành, chọn Save and Deploy nếu dashboard hiển thị nút đó.
6. Mở URL mà dashboard cung cấp, ví dụ https://ua-tool-demo.pages.dev/ (chỉ ví dụ, không phải URL đã tạo).

## 3. Test sau deploy

- Mở URL qua HTTPS, chọn Minh → thấy 2 tài khoản, Linh → 1 tài khoản; vào My Ads accounts, bấm Sync Accounts.
- Admin → Administration → Google Ads Accounts → Edit → chỉnh Shared emails. Đăng xuất và đổi danh tính để test cấp/thu hồi quyền trong cùng browser.
- Test campaign CPI & ROAS, custom GEO, bulk ad groups, text wrap, ảnh folder, URL video (không dùng dữ liệu thật), Review → Confirm simulation. Xem Activity History.
- Reload để kiểm tra localStorage. Mở ẩn danh hoặc máy UA khác sẽ có dữ liệu seed riêng, không thấy history từ browser trước. Local localhost:4179 và pages.dev là hai origin nên cũng không chia sẻ data.

## 4. Cập nhật lần sau

1. Vào Workers & Pages → project đã tạo → Create a new deployment.
2. Chọn Production, upload Cloudflare-Pages-Upload.zip từ bản mới, Save and Deploy.
3. Mở URL cũ kiểm tra version footer. Reload nếu đang xem bản cũ. Dữ liệu local vẫn ở cùng origin nếu schema tương thích.
4. Project tạo bằng Direct Upload không chuyển trực tiếp sang Git integration; nếu cần CI/Git, tạo project riêng.

## 5. Tài liệu chính thức

- Direct Upload: https://developers.cloudflare.com/pages/get-started/direct-upload/
- Static asset pricing: https://developers.cloudflare.com/pages/functions/pricing/
- Limits: https://developers.cloudflare.com/pages/platform/limits/

Tên nút/dashboard có thể thay đổi theo giao diện tài khoản. Không có Cloudflare deployment nào được thực hiện từ môi trường phát triển; đây là hướng dẫn tự deploy.
