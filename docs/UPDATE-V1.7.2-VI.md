# V1.7.2 — kiểm tra kích thước ảnh App Campaign

Bản cập nhật cho V1.7.1. Không cần SQL, D1, OAuth hoặc Wrangler mới.
- Kiểm tra JPG/PNG, giới hạn 5 MB/file, tỷ lệ 1:1 (tối thiểu 200x200), 1.91:1 (600x314), 4:5 (320x400); dung sai tỷ lệ 1%.
- Upload folder nhận ảnh hợp lệ, hiện tên và lý do cho ảnh bị từ chối; ảnh đã lưu trước đây có lỗi được đánh dấu, không tự xoá.
- Validate hiển thị bộ creative và tên ảnh sai; server kiểm tra kích thước từ header file gốc, không tin metadata. Google Ads vẫn là kiểm tra cuối cùng. Không tự crop/resize, không thay đổi YouTube.
- Giữ validateOnly và trạng thái PAUSED; giữ quyền ghi hiện tại.
- Với ảnh JPEG có EXIF rotation, nên export lại ảnh đúng chiều và tỷ lệ pixel gốc nếu bị từ chối.

## Cập nhật

Giải nén ZIP đè vào repo V1.7.1, giữ config riêng. Windows CMD:

```cmd
cd /d "C:\Users\Admin\Downloads\ua-tool"
npm ci
npm test
npm run build
git add src worker tests docs README.md package.json package-lock.json
git commit -m "V1.7.2 - Validate App image dimensions"
git push origin main
```

Cloudflare deploy thành công, Ctrl+F5. Mở Creative Library, sửa hoặc tạo bộ creative riêng: thay ảnh không đúng tỷ lệ bằng ảnh hợp lệ. Mở lại draft, kiểm tra lựa chọn creative, Validate on Google Ads. Giữ GOOGLE_ADS_WRITE_ENABLED=false cho đến khi validate đầy đủ thành công.

Google Ads reference: https://support.google.com/google-ads/answer/9948381
