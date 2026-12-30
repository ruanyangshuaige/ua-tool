import { regions } from "./core";
import { Button } from "../components/ui/button";
export type Source = {
  bq: boolean;
  platform: string;
  geo: string;
  term: string;
  enabled: number;
  checked: number;
  ready: boolean;
  status: string;
};
export function Sources({
  rows,
  admin,
  busy,
  submit,
}: {
  rows: Source[];
  admin: boolean;
  busy: boolean;
  submit: (data: unknown) => void;
}) {
  return (
    <section className="mb-6">
      <h2>Nguồn dữ liệu tự động</h2>
      <p>
        Mỗi nguồn lưu một truy vấn chung cho team. Tối đa 10 kết quả/lượt. Chỉ
        bật khi có quyền dùng cho UA. Chạy một lần sẽ thay truy vấn và tắt lịch
        cũ.
      </p>
      {rows.map((s) => (
        <form
          key={s.platform + s.checked + s.term + s.geo}
          className="spy-panel my-3"
          onSubmit={(e) => {
            e.preventDefault();
            const button = (e.nativeEvent as SubmitEvent)
              .submitter as HTMLButtonElement;
            if (button)
              submit({
                platform: s.platform,
                ...Object.fromEntries(new FormData(e.currentTarget)),
                action: button.value,
              });
          }}
        >
          <div className="flex justify-between gap-2">
            <strong>
              {s.platform} · {s.enabled ? "Đang bật" : "Đã tắt"}
            </strong>
            <small>
              {s.ready
                ? s.bq
                  ? "BigQuery"
                  : s.platform === "Google"
                    ? "Dữ liệu công khai"
                    : "Đã cấu hình khóa"
                : "Thiếu khóa API"}
            </small>
          </div>
          <p>
            {s.bq
              ? "BigQuery · tên hoặc ID advertiser · mỗi 24 giờ · kiểm tra chi phí trước khi bật lịch"
              : s.platform === "Google"
                ? "Tên hoặc ID advertiser · Đọc mẫu 512 KiB mỗi 30 phút, không tìm toàn kho. Thử VPN tại DE."
                : s.platform === "Meta"
                  ? "Từ khóa · quảng cáo đang hoạt động · mỗi 6 giờ"
                  : "Từ khóa · xuất bản trong 30 ngày qua · mỗi 6 giờ"}
          </p>
          <div className="flex flex-wrap gap-2 my-3">
            <input
              style={{ width: "min(100%,240px)" }}
              name="term"
              required
              maxLength={50}
              defaultValue={s.term}
              disabled={!admin}
              placeholder={
                s.platform === "Google" ? "Tên advertiser" : "Từ khóa"
              }
            />
            <select
              name="geo"
              aria-label={"GEO " + s.platform}
              defaultValue={s.geo}
              disabled={!admin}
            >
              {regions.EU.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
            {admin && (
              <>
                <Button
                  disabled={busy || !s.ready}
                  value="once"
                  variant="outline"
                >
                  Chạy một lần
                </Button>
                <Button disabled={busy || !s.ready} value="auto">
                  Bật lịch & chạy
                </Button>
                {!!s.enabled && (
                  <Button
                    type="button"
                    variant="outline"
                    disabled={busy}
                    onClick={() => submit({ ...s, action: "stop" })}
                  >
                    Tắt lịch
                  </Button>
                )}
              </>
            )}
          </div>
          <p>
            {s.checked
              ? new Date(s.checked).toLocaleString("vi-VN") + " · " + s.status
              : "Chưa chạy"}
          </p>
        </form>
      ))}
      {!admin && <p>Admin quản lý truy vấn và lịch chạy.</p>}
    </section>
  );
}
