# UA Tool V1.7.1 — Sửa validate ảnh/video

Bản vá dành cho source V1.7 đang chạy. ZIP chỉ chứa các file thay đổi, không phải project độc lập. Giữ nguyên wrangler.jsonc, secrets, D1, OAuth, quyền tài khoản và các chức năng hiện tại.

- Bổ sung tên và loại rõ ràng cho image asset và YouTube asset.
- Đặt các operation tạo asset trước operation tham chiếu, giữ đúng operation labels.
- Validate vẫn dùng validateOnly, creation vẫn buộc PAUSED. Không bật quyền ghi.
- Không cần migration D1 mới nếu đã chạy migration V1.7.
- Build, 43 unit tests và 2 kiểm thử tích hợp Worker/D1 đã pass. Google Ads upstream giả lập trong test. Chưa xác nhận trên tài khoản thật.

## Update Windows CMD

Tải UA-Tool-V1.7.1-Update.zip vào Downloads, kiểm tra git status và sao lưu trước nếu có thay đổi chưa commit. Giải nén đè vào repo V1.7 hiện tại:

```cmd
cd /d "C:\Users\Admin\Downloads\ua-tool"
git status
powershell -NoProfile -Command "Expand-Archive -LiteralPath '%USERPROFILE%\Downloads\UA-Tool-V1.7.1-Update.zip' -DestinationPath '%USERPROFILE%\Downloads\ua-tool' -Force"
npm ci
npm test
npm run build
git add src/main.tsx worker/publish-plan.ts tests/publish-plan.test.ts docs/UPDATE-V1.7.1-VI.md package.json package-lock.json README.md
git diff --cached --stat
git commit -m "V1.7.1 - Fix Google Ads asset validation"
git push origin main
```

Đợi Cloudflare deploy từ GitHub thành công, tải lại tool (Ctrl+F5). Giữ GOOGLE_ADS_WRITE_ENABLED=false. Mở lại draft CPI cũ, giữ ảnh và YouTube URLs; nếu browser thiếu ảnh gốc, chọn lại file. Validate on Google Ads. Nếu còn RESOURCE_NOT_FOUND, gửi lỗi và Request ID; chưa bật ghi. Nếu cần khoanh vùng, thử trên bản draft khác chỉ có text, sau đó lần lượt ảnh và video. Không tạo tài nguyên thật trong các bước validate này.
