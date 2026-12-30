import { Sources, type Source } from "./Sources";
import { useEffect, useState } from "react";
import {
  Compass,
  Bookmark,
  Radio,
  History,
  ArrowUpRight,
  Plus,
  Search,
  Layers,
  Upload,
  ArrowRight,
} from "lucide-react";
import { Button } from "../components/ui/button";
import {
  platforms,
  formats,
  verticals,
  match,
  score,
  days,
  identity,
  type Item,
} from "./core";
import "./style.css";
const links = [
  "https://adstransparency.google.com/",
  "https://ads.tiktok.com/business/creativecenter/inspiration/topads/pc/en",
  "https://www.facebook.com/ads/library/",
  "https://helpcenter.mintegral.com/en/docs/get-creative-info-api",
];
const pages = ["Explorer", "Library", "Tracking", "Activity"];
const icons = [Compass, Bookmark, Radio, History];
type State = {
  feeds: Source[];
  items: Item[];
  role: string;
  email: string;
  watches: string[];
  logs: { actor: string; action: string; at: string }[];
  ai: boolean;
  archive: boolean;
  telegram: boolean;
};
export function CreativeSpy({ codes }: { codes: string[] }) {
  const [db, set] = useState<State>(),
    [page, go] = useState(0),
    [f, filter] = useState<Record<string, string>>({}),
    [modal, open] = useState(""),
    [msg, say] = useState(""),
    [out, answer] = useState(""),
    [busy, wait] = useState(false);
  async function api(op?: string, data?: unknown) {
    wait(true);
    say("");
    try {
      if (op) {
        const r = await fetch("/api/spy", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ op, data }),
        });
        if (!r.ok) throw Error(await r.text());
        const result = (await r.json()) as { output: string; message: string };
        if (op === "ai") {
          answer(result.output);
          return;
        }
        say(result.message || "Đã cập nhật");
        open("");
      }
      const r = await fetch("/api/spy");
      if (!r.ok)
        throw Error(
          "Không tải được Creative Spy. Kiểm tra đăng nhập UA Auto và migration 0008_spy.sql.",
        );
      set(await r.json());
    } catch (e) {
      say(String(e));
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    void api();
  }, []);
  if (!db)
    return (
      <main>
        <h2>VIAPP</h2>
        {msg || "Đang tải…"}{" "}
        <Button onClick={() => location.reload()}>Thử lại</Button>
      </main>
    );
  const edit = db.role !== "viewer",
    items = db.items,
    rows = items
      .filter((a) => (page !== 1 || a.app) && match(a, f))
      .sort((a, b) => score(b) - score(a));
  const unique = (key: keyof Item) => [
    ...new Set(items.map((a) => a[key]).filter(Boolean)),
  ];
  function select(k: string, title: string, options: string[], form = false) {
    return (
      <select
        aria-label={title}
        key={k}
        name={k}
        required={form}
        value={form ? undefined : f[k] || ""}
        onChange={
          form ? undefined : (e) => filter({ ...f, [k]: e.target.value })
        }
      >
        <option value="">{title}</option>
        {options.map((v) => (
          <option key={v}>{v}</option>
        ))}
      </select>
    );
  }
  const item = items.find((a) => identity(a) === modal);
  return (
    <div className="viapp-spy">
      <datalist id="spy-apps">
        {[...new Set(codes)].map((c) => (
          <option key={c} value={c} />
        ))}
      </datalist>
      <header>
        <strong>
          <b>V</b> VIAPP
        </strong>
        <nav>
          {pages.map((p, i) => {
            const Icon = icons[i];
            return i === 3 && db.role !== "admin" ? null : (
              <button
                key={p}
                className={page === i ? "active" : ""}
                onClick={() => {
                  go(i);
                  filter({});
                  say("");
                }}
              >
                <Icon />
                {p}
              </button>
            );
          })}
        </nav>
        <small title={db.email}>{db.role}</small>
      </header>
      <main>
        <div className="flex flex-wrap items-center gap-3 mb-6">
          <div className="mr-auto">
            <small>UA WORKSPACE　 /　 ANDROID</small>
            <h1>
              {
                [
                  "Creative Explorer",
                  "Creative Library",
                  "Competitor Tracking",
                  "Activity Log",
                ][page]
              }
            </h1>
          </div>
          {edit && page < 2 && (
            <>
              <Button variant="outline" onClick={() => open("bulk")}>
                <Upload />
                Nhập JSON
              </Button>
              <Button onClick={() => open("add")}>
                <Plus />
                Thêm creative
              </Button>
            </>
          )}
          {page === 3 && db.archive && (
            <Button onClick={() => api("archive")}>Lưu snapshot R2</Button>
          )}
        </div>
        {page === 0 && (
          <section className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
            {platforms.map((p, i) => (
              <a
                className="spy-panel flex items-center gap-3"
                href={links[i]}
                target="_blank"
                rel="noreferrer"
                key={p}
              >
                <b
                  style={{
                    background: ["#3074e8", "#101621", "#1253cc", "#ee6834"][i],
                  }}
                >
                  {p[0]}
                </b>
                <div className="mr-auto">
                  <strong>{p}</strong>
                  <p>
                    {
                      [
                        "Transparency Center",
                        "Creative Center",
                        "Ads Library",
                        "Tài liệu API",
                      ][i]
                    }
                  </p>
                </div>
                <ArrowUpRight />
              </a>
            ))}
          </section>
        )}
        {msg && <p role="status">{msg}</p>}
        {page < 2 ? (
          <>
            <section className="spy-panel flex flex-wrap gap-2 items-center">
              <Search />
              <input
                className="grow"
                placeholder="Từ khóa, nội dung, mã app…"
                value={f.q || ""}
                onChange={(e) => filter({ ...f, q: e.target.value })}
              />
              {select("platform", "Nền tảng", platforms)}
              {select("geo", "GEO", [
                ...new Set(["US", "JP", "KR", "GCC", "EU", ...unique("geo")]),
              ])}
              {select("vertical", "Vertical", verticals)}
              {select("format", "Định dạng", formats)}
              {select("advertiser", "Advertiser", unique("advertiser"))}
              {select("lang", "Ngôn ngữ", unique("lang"))}
              {select("app", "Mã app", unique("app"))}
              <input
                className="w-32"
                type="number"
                min="1"
                title="Lọc theo số ngày creative được quan sát chạy."
                  aria-label="Số ngày chạy tối thiểu"
                  placeholder="Ngày tối thiểu"
                value={f.days || ""}
                onChange={(e) => filter({ ...f, days: e.target.value })}
              />
              <button onClick={() => filter({})}>Xóa lọc</button>
            </section>
            <div className="flex justify-between my-5">
              <strong>{rows.length} creative</strong>
              <small>Điểm giảm dần · 70% thời gian quan sát + 30% độ mới</small>
            </div>
            {!rows.length ? (
              <section className="spy-panel text-center py-14">
                <Layers className="mx-auto text-indigo-500" size={38} />
                <h2>
                  {items.length
                    ? "Không có kết quả"
                    : "Kho creative đang trống"}
                </h2>
                <p>
                  {items.length
                    ? "Kiểm tra bộ lọc hoặc mã app."
                    : "Mở thư viện quảng cáo ở trên và thêm liên kết bạn được phép lưu."}
                </p>
                {edit && (
                  <Button className="mt-5" onClick={() => open("add")}>
                    Thêm creative <ArrowRight />
                  </Button>
                )}
              </section>
            ) : (
              <section className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
                {rows.map((a) => (
                  <article key={identity(a)} className="spy-panel">
                    <strong className="float-right text-indigo-500">
                      {score(a)} / 100
                    </strong>
                    <small>
                      {a.platform} · {a.geo} · {a.lang}
                    </small>
                    <h2>{a.advertiser}</h2>
                    <p>
                      {a.vertical} · {a.format} · {days(a)} ngày
                    </p>
                    <p>
                      {a.first} → {a.last}
                    </p>
                    <div className="my-4 line-clamp-3">{a.copy}</div>
                    <div className="flex gap-2 flex-wrap">
                      <Button variant="outline" asChild>
                        <a href={a.url} target="_blank" rel="noreferrer">
                          Nguồn <ArrowUpRight />
                        </a>
                      </Button>
                      <Button
                        onClick={() => {
                          answer("");
                          open(identity(a));
                        }}
                      >
                        <Bookmark />
                        {a.app || "Chi tiết"} · AI
                      </Button>
                    </div>
                  </article>
                ))}
              </section>
            )}
          </>
        ) : page === 2 ? (
          <>
            {" "}
            <Sources
              rows={db.feeds}
              busy={busy}
              admin={db.role === "admin"}
              submit={(data) => api("source", data)}
            />
            <section className="spy-panel">
              <p>
                Telegram {db.telegram ? "đã cấu hình" : "chưa cấu hình"} · Tổng
                hợp mỗi 6 giờ cho creative mới nhập có tên advertiser khớp.
              </p>
              {edit && (
                <form
                  className="my-5 flex gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    api("watch", new FormData(e.currentTarget).get("name"));
                    e.currentTarget.reset();
                  }}
                >
                  <input name="name" required title="Nhập tên advertiser đúng như trên bản ghi nguồn để đối chiếu cảnh báo."
                  placeholder="Tên advertiser" />
                  <Button>Theo dõi</Button>
                </form>
              )}
              {db.watches.map((w) => (
                <div
                  key={w}
                  className="flex items-center justify-between py-2 border-t"
                >
                  {w} ·{" "}
                  {items.filter((a) => a.advertiser.toLowerCase() === w).length}{" "}
                  creative{" "}
                  {edit && (
                    <button onClick={() => api("unwatch", w)}>
                      Bỏ theo dõi
                    </button>
                  )}
                </div>
              ))}
            </section>
          </>
        ) : (
          db.logs.map((l, i) => (
            <div className="spy-panel" key={i}>
              {l.at} UTC　{l.actor}　{l.action}
            </div>
          ))
        )}
      </main>
      {modal && (
        <div className="fixed z-[1000] inset-0 bg-black/50 grid place-items-center p-4">
          <section className="spy-panel w-full max-w-xl max-h-[90vh] overflow-auto">
            <button className="float-right" onClick={() => open("")}>
              Đóng ×
            </button>
            <h2>
              {item?.advertiser ||
                (modal === "bulk" ? "Nhập tối đa 40 bản ghi" : "Thêm creative")}
            </h2>
            {item ? (
              <>
                <p className="whitespace-pre-wrap">{item.copy}</p>
                {edit && (
                  <>
                    <form
                      className="flex gap-2 my-4"
                      onSubmit={(e) => {
                        e.preventDefault();
                        api("save", {
                          ...item,
                          app: new FormData(e.currentTarget).get("app"),
                        });
                      }}
                    >
                      <input
                        list="spy-apps"
                        name="app"
                        defaultValue={item.app}
                        placeholder="Mã app · xóa để bỏ lưu"
                      />
                      <Button>Lưu</Button>
                    </form>
                    <Button
                      variant="outline"
                      onClick={() => api("watch", item.advertiser)}
                    >
                      Theo dõi advertiser
                    </Button>
                    <form
                      className="flex gap-2 my-4"
                      onSubmit={(e) => {
                        e.preventDefault();
                        api("ai", {
                          item,
                          locale: new FormData(e.currentTarget).get("locale"),
                        });
                      }}
                    >
                      <input name="locale" defaultValue="vi-VN" required />
                      <Button disabled={!db.ai || busy || !item.copy}>
                        Phân tích & viết
                      </Button>
                    </form>
                    <p>
                      {!db.ai
                        ? "Chưa bật Workers AI"
                        : !item.copy
                          ? "Thiếu transcript"
                          : "Gửi nội dung chữ tới Workers AI"}
                    </p>
                    <div className="whitespace-pre-wrap">{out}</div>
                  </>
                )}
              </>
            ) : (
              <form
                className="grid grid-cols-2 gap-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  const data = Object.fromEntries(
                    new FormData(e.currentTarget),
                  );
                  try {
                    api(
                      "import",
                      modal === "bulk" ? JSON.parse(String(data.json)) : [data],
                    );
                  } catch {
                    say("JSON không hợp lệ");
                  }
                }}
              >
                {modal === "bulk" ? (
                  <textarea
                    required
                    className="col-span-2"
                    name="json"
                    rows={10}
                    placeholder="Dán mảng JSON theo docs/creative-spy.md"
                  />
                ) : (
                  <>
                    {select("platform", "Nền tảng", platforms, true)}
                    {select("vertical", "Vertical", verticals, true)}
                    {select("format", "Định dạng", formats, true)}
                    {Object.entries({
                      advertiser: "Advertiser",
                      geo: "GEO (US, JP…)",
                      lang: "Ngôn ngữ (en…)",
                      url: "URL nguồn HTTPS",
                      app: "Mã app (tùy chọn)",
                    }).map(([k, v]) => (
                      <input
                        key={k}
                        list={k === "app" ? "spy-apps" : undefined}
                        name={k}
                        placeholder={v}
                        required={k !== "app"}
                      />
                    ))}
                    <label>
                      Thấy lần đầu
                      <input type="date" name="first" required />
                    </label>
                    <label>
                      Thấy lần cuối
                      <input type="date" name="last" required />
                    </label>
                    <textarea
                      className="col-span-2"
                      rows={5}
                      name="copy"
                      placeholder="Ad copy, transcript hoặc mô tả từng cảnh"
                    />
                  </>
                )}
                <Button disabled={busy}>Nhập dữ liệu</Button>
              </form>
            )}
            <p>{msg}</p>
          </section>
        </div>
      )}
    </div>
  );
}
