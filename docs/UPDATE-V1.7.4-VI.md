# UA Tool V1.7.4 — Creative assignment & Bulk Actions

Bản cập nhật cho V1.7.3. Giữ nguyên dữ liệu, đăng nhập thật, phân quyền, audit, cấu hình API, Quick Campaign, CPI/ROAS, naming, GEO, templates, validation và tạo PAUSED. Không cần chạy SQL mới, thêm dịch vụ trả phí hoặc thay Wrangler. Không tự bật quảng cáo.

## 1. Gán creative theo app
Vào Resources → Creative Library, mở Edit creative set, chọn Application đúng app (ví dụ APP78 ReelTales) rồi lưu. Creative mới mặc định theo app đang chọn. App được nhận diện bằng package ID, không phải tên hiển thị.
Creative cũ không có app vẫn được giữ dưới nhãn Unassigned / shared và có thể chọn thủ công. Không tự suy đoán app từ tên creative. Khi chỉ có đúng một creative đã gán cho app, tool tự chọn trong luồng nhanh; nếu nhiều hoặc chưa có thì UA chọn. Creative thuộc app khác bị lọc khỏi selector và server chặn khi validate/publish. Có thể đổi bộ lọc trong Creative Library để quản lý creative của app khác.

Ảnh gốc vẫn ở IndexedDB của trình duyệt đã upload như V1.7.3; D1 lưu metadata và thumbnail. Nếu đổi thiết bị, upload lại file gốc cần thiết trước khi publish.

## 2. Bulk: ba chế độ trong Generate matrix
- Same creative: một bộ dùng cho tất cả campaign và ad group. Chọn số ad group mỗi campaign.
- By market: gán một bộ cho mỗi thị trường/preset GEO. Mỗi bid của cùng thị trường dùng bộ đó. Chọn số ad group mỗi campaign.
- Multiple creatives: mỗi creative đã chọn tạo đúng một ad group trong mỗi campaign. Select app creatives chọn tất cả creative đã gán app (không tự chọn bộ unassigned). Không cần nhập số ad group.
- Ví dụ 2 market × 3 bids = 6 campaign. Chọn 3 creative ở chế độ Multiple = 18 ad group, mỗi campaign có 3 ad group với 3 bộ khác nhau. Tên group có dạng AG 01 · Creative name, AG 02 · Creative name.
- Xem trước tên camp, creative, tổng nhóm và budget. Add to draft để chỉnh tiếp. Add & validate mở luồng Google validateOnly, không tự tạo campaign. Giới hạn publish cũ vẫn áp dụng; batch lớn chia nhỏ.

## 3. Bulk Actions
Tick campaign trong bảng draft; thanh thao tác chỉ hiện khi có campaign được chọn.
- Daily budget: Apply để gán budget mỗi ngày cho từng camp đã chọn (không phải tổng budget).
- Target CPI và Target ROAS % hiển thị theo loại campaign đã chọn; Apply chỉ chỉnh loại tương ứng, không đổi chiến lược của loại còn lại.
- Creative set: Apply to groups đổi bộ creative của các group hiện có trong campaign được chọn, giữ nguyên tên và số group. Add groups thêm N group mới cho mỗi camp dùng bộ đã chọn. Chọn nhiều app chỉ hiện bộ tương thích với tất cả.
- Auto conversions, Duplicate, Remove tiếp tục thao tác trên các draft được tick, không chỉnh campaign thật đã chạy.
- Tab Ad groups: vẫn chỉnh creative từng group hoặc áp dụng theo phạm vi. Add ad groups cho campaign thật vẫn dùng validate và xác nhận PAUSED trước khi tạo.

## 4. Update GitHub (Windows)
Giải nén ZIP đè trực tiếp vào C:\Users\Admin\Downloads\ua-tool đang ở V1.7.3. Giữ wrangler.jsonc, D1 ID, environment variables, OAuth, secrets và .git hiện có.
Mở CMD:
```cmd
cd /d "C:\Users\Admin\Downloads\ua-tool"
git status
npm ci
npm test
npm run build
git add src worker tests docs README.md package.json package-lock.json
git diff --cached --stat
git commit -m "V1.7.4 - Creative assignment and bulk actions"
git push origin main
```
Đợi Cloudflare deployment Ready, Ctrl+F5, xem version sidebar v1.7.4 và giữ dữ liệu cũ. Không commit secrets. Revalidate mọi ticket mở từ phiên bản trước. Không cần chạy SQL.

## 5. Test đề xuất
1. APP78: tạo/gán 3 creative A/B/C. Kiểm tra creative thuộc APP76 không xuất hiện trong selector APP78.
2. Bulk → Generate matrix → 2 market, 3 bid. Thử cả ba mode, xem preview. Same: 2 groups mỗi campaign → 12 nhóm; By market: A cho US, B cho Tier1, 2 nhóm/camp → 12 nhóm; Multiple: A/B/C → 18 nhóm.
3. Tạo draft rồi tick một số dòng. Apply budget, CPI/ROAS và creative, Add groups; kiểm tra dòng không tick không đổi. Kiểm tra số group và tên, conversion khi đổi chiến lược.
4. Chọn batch nhỏ để Validate on Google Ads. Kiểm tra đúng account, app, GEO, bidding, creative. Chỉ Create paused sau khi validate đạt và xác nhận; cả campaign và ad group phải PAUSED. Không Enable trong Google Ads khi chưa muốn chạy.
5. Job UNKNOWN/CREATING: đối chiếu Google Ads trước, không retry qua draft mới hay xóa claims.

Build/typecheck thành công, 54 unit tests và 2 integration suites chạy Worker/D1 local với Google Ads response giả lập. Chưa xác minh giao diện browser hoặc tạo mới trên Google Ads production trong lần cập nhật này.
