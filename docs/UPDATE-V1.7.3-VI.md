# UA Tool V1.7.3 — Quick Campaign và vòng đời bản nháp

Bản cập nhật cho source V1.7.2. Chỉ giải nén đè lên repo hiện có. Không thay wrangler.jsonc, secrets, migration hoặc dữ liệu cũ. Không cần chạy SQL mới.

## Luồng nhanh
- Setup: tài khoản/app thật đã xác minh, CPI hoặc ROAS, bid và conversion tự chọn. Conversion hợp lệ hiển thị tóm tắt và có thể mở để sửa. Conversion thiếu hiển thị phần cấu hình.
- Quick campaign: chọn market (có thể tạo custom), budget, language, creative (có thể tạo mới), số ad group. Tên tự động preview. Chỉ chọn đúng market/creative; không tự chọn bừa khi có nhiều option. Quick settings hợp lệ được nhớ riêng theo email/account trong D1 preference JSON; budget hiển thị lại để UA kiểm tra. Đổi app thủ công sẽ reset quick market/creative/budget/groups.
- Review & validate đi thẳng vào dialog với duy nhất draft mới được chọn. Draft được lưu trước khi gọi Google validateOnly. Phải xác nhận no EU political advertising, validate pass, kiểm tra cấu hình, xác nhận riêng và bấm Create paused. Không tự tạo campaign thật.
- Edit full draft mở wizard cũ, có thể đổi GEO, dates, creative riêng cho từng ad group, custom name, v.v. Bulk matrix có Add & validate khi tối đa 15 campaign và 50 groups; batch lớn vẫn thêm draft rồi chia batch để validate.
- Setup đổi CPI/ROAS đồng bộ với một draft cùng account/app, gồm conversion/bid. Khi có nhiều draft, không tự thay chiến lược của tất cả; dùng Apply to drafts có xác nhận hoặc sửa từng dòng. Mở lại một draft đơn sẽ hiện strategy của draft đó.
- Loading/status cho sync, refresh, upload, validate, create và job history. Validate đợi autosave đang chạy thay vì bắt UA bấm lại, tối đa 30 giây trước khi báo chưa lưu được. 
- Sau CREATED: job lưu cấu hình draft (không sao chép file ảnh gốc), server archive chỉ các draft trong batch khi revision vẫn đúng. Nếu có tab khác sửa plan thì giữ bản nháp để tránh mất dữ liệu. History có Duplicate as new campaign cho job CREATED được tạo từ V1.7.3 trở đi; ID mới và ngày hôm nay, kiểm tra lại tên mới trước khi tạo. Job cũ vẫn hiển thị receipt nhưng không có snapshot đầy đủ.
- Lỗi draft cũ đã publish nhưng đổi tên: thông báo rõ, nếu chọn duy nhất một draft trong dialog, Use new draft ID & revalidate thay ID bản nháp, giữ cấu hình và các khóa D1. Không áp dụng nếu trùng tên đã publish hoặc job UNKNOWN/CREATING. Với job UNKNOWN/CREATING không retry, phải đối chiếu tài khoản Google Ads. Không xóa claims trong D1.
- Giữ các chức năng cũ, quyền email, audit, bắt buộc PAUSED trên server. Không bật ads, không thêm dịch vụ trả phí. Phiên validate đã mở trước deploy cần validate lại.

## Update GitHub trên Windows
Tải ZIP vào Downloads, giải nén đè vào C:\Users\Admin\Downloads\ua-tool (source V1.7.2). Giữ config riêng. CMD:
```cmd
cd /d "C:\Users\Admin\Downloads\ua-tool"
git status
npm ci
npm test
npm run build
git add src worker tests docs README.md package.json package-lock.json
git diff --cached --stat
git commit -m "V1.7.3 - Quick Campaign UX and publish lifecycle"
git push origin main
```

Đợi Cloudflare deployment Ready, Ctrl+F5, kiểm tra sidebar V1.7.3.
Nên giữ GOOGLE_ADS_WRITE_ENABLED=false trong lần validate đầu, bật lại chỉ cho email pilot sau khi đúng cấu hình. Không cần thay đổi D1, OAuth, secret hay billing.
Test draft ROAS cũ: validate, nếu báo draft đã publish thì dùng Use new draft ID & revalidate. Cần kiểm tra trên Ads trước. Nếu báo UNKNOWN/CREATING, không dùng draft mới để lách khóa.
Test Quick ROAS: chọn account/app, ROAS, 70%, GEO, $5 budget (nếu USD và phù hợp quy trình), đúng creative, 1 group, Review & validate. Kiểm tra conversion ad_impression, tên có Roas_70, campaign/group PAUSED. Tạo thật sau xác nhận. Kiểm tra receipt, draft được archive, duplicate tạo bản nháp mới. Test matrix với 2 market trước, không chạy batch lớn ngay.
