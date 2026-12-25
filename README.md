# UA Tool V1.3 — Email account sync demo

Bản demo Android App Campaign cho team UA dưới 5 người. Bản 1.3 giữ bidding IAA, creative text wrap và toàn bộ luồng V1.2.1, bổ sung đồng bộ tài khoản theo email giả lập; **không gọi Google Ads, Firebase, YouTube API hay Cloudflare account thật**. Mọi thao tác campaign/conversion là mô phỏng.

## Chạy trên Mac / Windows / Linux

Giải nén ZIP để có thư mục `UA Tool V1.3` trong Downloads. Đã đóng gói bản build sẵn, không cần npm install nếu máy có Python 3.

macOS:
```bash
cd "$HOME/Downloads/UA Tool V1.3"
python3 -m http.server 4179 --directory dist
```

Windows nhanh: nhấp đúp `Start-UA-Tool.bat`. Cần Python 3 (>=3.8) đã cài. File tự tìm Python Launcher, PATH hoặc thư mục cài theo user thông dụng, mở trình duyệt và chỉ lắng nghe trên loopback. Dừng bằng Ctrl+C. Nếu port 4179 đang dùng, dừng server trước.

Hoặc Windows PowerShell:
```powershell
cd "$HOME\Downloads\UA Tool V1.3"
py -m http.server 4179 --directory dist
```

Mở **http://localhost:4179**. Chọn Admin hoặc UA demo, không cần credentials thật. Dùng cùng port 4179 và cùng browser storage với V1.2.1 để giữ dữ liệu demo đã lưu; dừng server V1.2.1 trước khi chạy bản mới. Nếu muốn sửa code, cần Node.js 22.13+:
```bash
npm ci
npm run dev -- --port 5175
```
Mở http://localhost:5175.

## Cập nhật V1.3 — Account sync

- Đăng nhập giả lập bằng email trong User Management (allowlist active, không phân biệt hoa/thường) hoặc chọn 3 danh tính mẫu.
- Lúc đăng nhập, lấy account theo danh sách Shared emails từ nguồn giả lập, hiển thị số account. Sync Accounts ghi audit theo email; My Ads accounts hiển thị customer ID giả, currency, timezone.
- Admin workspace quản lý thư mục Google Ads Accounts để giả lập share/revoke; Admin không tự được quyền Ads. Không cần assign UA ID. Quyền được tính lại từ danh sách email hiện tại, kể cả sau reload; dữ liệu local cũ được migrate sang email một lần.
- Email không được share account sẽ không tạo campaign, conversion hoặc ad group. User chưa được allowlist/disabled không vào demo bằng email.
- Seed: admin@demo.local → 01,02; minh@demo.local → 01,02; linh@demo.local → 01. Thử đổi Shared emails trong Admin → Google Ads Accounts, đăng xuất và đăng nhập lại để kiểm tra.
- Demo chỉ mô phỏng quyền account-level editable (chưa mô phỏng Ads Read-only/Standard/Admin chi tiết). Không có OAuth thật, không đọc tài khoản Ads thật, không có MCC API. Local state không phải cơ chế bảo mật và không đồng bộ giữa máy/team. Không nhập dữ liệu thật hoặc bí mật.

## Deploy Cloudflare Pages (demo)

Xem `docs/DEPLOY-CLOUDFLARE.md`. ZIP **Cloudflare-Pages-Upload.zip** có sẵn đúng nội dung dist ở root, dùng Direct Upload trong dashboard, không cần Node/Python trên máy deploy, không cần domain. Chỉ deploy file ZIP đó hoặc thư mục dist, không deploy cả mã nguồn. Đây là static demo, không phải backend dùng chung.

## Cập nhật V1.2.1: nhập text Ad group

- Headline/description dài tự xuống dòng theo chiều rộng ô, kể cả chuỗi không có khoảng trắng. Xuống dòng hiển thị không tách asset; chỉ Enter hoặc ký tự xuống dòng khi paste mới tách asset.
- Hiển thị nội dung và bộ đếm từng asset, báo số ký tự cần bỏ; giữ nguyên 30/90 ký tự, tối đa 5 asset mỗi loại, không tự cắt text. Save creative bị chặn khi quá giới hạn.
- Áp dụng cho Ad groups và Creative Library.

## Bidding IAA

| Field | CPI | ROAS |
|---|---|---|
| Bidding focus | Install volume | In-app action value |
| Install conversion | Google Play install | Google Play install |
| Target users | All users | — |
| In-app action | Không chọn | Firebase / GA4 ad_impression dynamic value được ưu tiên |
| Set target | Bật mặc định, có thể tắt | Bật mặc định, có thể tắt |

Tự chọn theo **account + app**, không dựa vào tên campaign. Chọn install Primary trước, sau đó theo thứ tự tên; ROAS chỉ tự chọn ad_impression có dynamic value (ưu tiên Primary), không tự thay bằng purchase. Các action giá trị khác đủ điều kiện trong demo chỉ được chọn thủ công. Khi thiếu conversion, hiển thị cảnh báo và chặn tạo ở Review. Nút Auto select chọn lại cho app/account hiện tại; Apply to drafts áp dụng shared setup; Bulk có Auto conversions chọn lại cho từng camp theo đúng app/account/strategy. Setup và Matrix chia sẻ lựa chọn conversion theo context trong phiên; draft/template lưu đầy đủ ID. New ở đúng trường được điền trước tên, nguồn, event, value, count và Primary; có thể sửa và lưu mock. Không tự tạo conversion trên Google Ads.

Kịch bản test: Account 01 + APP76/APP71 có đủ install/ad_impression; Account 02 + APP76 chỉ có install để thử cảnh báo thiếu ROAS event; Account 02 + APP71 không có conversion. Đây đều là dữ liệu giả lập.

Target bid mặc định bật. Giá trị 0.2/70 trong seed demo vẫn là dữ liệu test (không hardcode 0.02/73 từ screenshot). Khi tắt target, dùng tên rõ ràng `APP76_IPTV_US_CPI_NoTarget_24122026` (quy ước tạm mới), và Matrix sinh một camp mỗi market thay vì mọi mức bid. Khi target bật, hai format tên cũ giữ nguyên. Không gửi bất kỳ request Ads trong demo; metadata lưu targetEnabled riêng với số nhập để dễ bật lại. Local validation không thay thế Google Ads API eligibility.

## Luồng tạo campaign mới

1. **Setup**: chọn account/app, CPI hoặc ROAS, install conversion và in-app actions phù hợp; chọn Standard hoặc Bulk. Cấu hình ở đây làm mặc định cho campaign mới; draft hiện có chỉ đổi khi bấm Apply to drafts. Có 2 draft mẫu để làm quen, hoặc Clear draft để làm mới. Có thể load template.
2. **Campaigns**: Standard là form từng campaign, Bulk là bảng hàng loạt. Generate matrix trực tiếp tại đây (hoặc Quick matrix từ Setup), tạo nhiều market × bid, daily budget, số group, creative; thay tên/hạn mức từng dòng; chọn các dòng để set budget/bid, duplicate hoặc remove; click tên để mở settings, Advanced settings ẩn các tùy chọn ít dùng. Tạo GEO và conversion ngay trong form, tự gán resource mới vào campaign khi tạo từ nút + của trường.
3. **Ad groups**: danh sách campaign bên trái và editor bên phải. Thêm từng group hoặc nhiều group, copy cấu trúc sang các draft khác (xác nhận trước khi thay thế), duplicate/delete group. Gán creative cho toàn bộ, campaign đang chọn hoặc group được chọn. Tạo creative ngay tại group và tự gán. Creative Editor hỗ trợ paste headline/description, upload file ảnh/chọn folder/drag & drop, xem thumbnail, hash dedup, paste YouTube links.
4. **Review**: auto local validation, tên/budget/cấu hình trước khi confirm simulation. Lỗi có thể quay lại sửa. Create campaigns → Confirm simulation. Job History lưu ID mô phỏng và kết quả. Campaign và Ad Group mới mặc định Paused.

Các bước có thể điều hướng qua thanh stepper, draft tự lưu. Khi draft rỗng, Standard tạo một bản nháp nếu Continue; Bulk mở matrix ngay mà không tự tạo campaign thừa. Tên đúng format `APP76_IPTV_US_CPI_0.2_24122026`, `APP76_IPTV_Tier1_Roas_70_24122026` nếu ngày là 24/12/2026. Ngày mặc định theo Việt Nam. Chặn trùng tên cùng account khi Validate.

## Các module còn lại

- Sidebar gọn, mở Resources hoặc Administration để truy cập các chức năng.
- Manage campaigns: tìm kiếm, checkbox chọn camp, chỉ hiện bulk edit budget/bid/status khi có lựa chọn; duplicate sang draft.
- Add ad groups: chọn camp đã tạo, số lượng, prefix, creative; có Select all và tạo creative tại chỗ.
- Job History; Conversion Actions (Google Play, Firebase/GA4, third party — chỉ mô phỏng); Creative Library; Applications; Templates; Market Presets (country code/name/exclude/worldwide); Language Presets.
- Admin: Google Ads Accounts, User Management, Activity History với before/after và CSV; Settings, backup metadata, reset sample.
- Theme Light/Dark/System theo identity; người dùng UA không thấy menu admin. Phân quyền frontend chỉ để demo.
- Dữ liệu browser-local riêng với V1/V1.1: LocalStorage key `ua-tool-iaa-v12-state` và `ua-tool-iaa-v12-session`; ảnh gốc trong IndexedDB. Chạy cổng 4179 để tách origin với bản cũ. Không tự migrate draft V1/V1.1. Không cần xóa bản cũ.

## Kỹ thuật

React 19, Vite, TypeScript, Tailwind 4, CVA/Radix Slot cho Button theo cấu trúc shadcn/ui, UI component/CSS tùy chỉnh và Lucide icons. Giữ các module nghiệp vụ và xử lý ảnh cũ; bổ sung model bidding, phân loại conversion, local validation và target optional trong `src/model.ts`. `src/main.tsx` chứa luồng wizard; `src/styles.css` chứa UI và responsive theme. `dist/` là production static build; `tests/` có unit/smoke test; `docs/` có kết quả kiểm thử. `wrangler.jsonc` dùng Workers Static Assets và `cloudflare/PRODUCTION.md` ghi kế hoạch production. Không deploy tự động.

```bash
npm test
npm run build
```

Browser tests: cài Python Playwright và Pillow, cài Chromium qua `python -m playwright install chromium`, serve dist tại 4173, rồi `python tests/browser_test.py`, `python tests/quick_flow_test.py` và `python tests/iaa_bidding_test.py`. Có thể đặt CHROMIUM_PATH và UA_TEST_URL.

Cloudflare Workers Static Assets (phương án khác, tùy chọn): `npx wrangler login`, `npm run deploy:demo` sau khi có quyền; hướng dẫn chính dùng Pages Direct Upload ở docs. Chỉ là static demo; nếu không đặt Access có thể public. Production phải tích hợp Workers API / D1 / R2 / Queues / Access và Google Ads REST credential; không dùng demo để chạy ads thật.

## Giới hạn

Không có OAuth thật, cloud database, cross-device sync, Google Ads/Firebase API, policy review, API validate_only, live retry/queue, rollback hoặc server-side audit. Job mô phỏng hoàn thành tức thì. Các field và conversion chưa xác minh trên tài khoản Google Ads thực tế; creative validation mới kiểm tra nội bộ (định dạng PNG/JPEG, max 5 MB, số lượng, text, URL và trùng SHA-256). Không kiểm tra video availability. Dashboard hiệu suất V2 chưa làm.
