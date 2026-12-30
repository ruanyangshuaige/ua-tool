import { identity, regions } from "../src/spy/core.ts";
import {
  names,
  ready,
  pull,
  FeedError,
  type Query,
  type FeedKeys,
} from "./spy-feeds.ts";
type Env = FeedKeys & { DB: D1Database };
type Row = Query & { enabled: number; checked: number; status: string };
export async function sources(e: Env) {
  const rows = (
    await e.DB.prepare(
      "SELECT platform,term,geo,enabled,checked,status FROM spy_sources",
    ).all<Row>()
  ).results;
  return names.map((platform) => ({
    platform,
    geo: "DE",
    term: "",
    enabled: 0,
    checked: 0,
    status: "",
    ...rows.find((x) => x.platform === platform),
    bq: platform === "Google" && !!e.SPY_BQ_SA,
    ready: ready(e, platform),
  }));
}
export async function sync(e: Env, platform: string, manual = false) {
  const now = Date.now(),
    s = (q: string) => e.DB.prepare(q);
  const q = await s(
    "UPDATE spy_sources SET lease=? WHERE platform=? AND lease<? AND (enabled=1 AND due<=? OR ?=1) RETURNING platform,term,geo,cursor",
  )
    .bind(now + 90000, platform, now, now, +manual)
    .first<Query>();
  if (!q) return "Đang chạy hoặc chưa cấu hình";
  let status = "",
    ok = false;
  try {
    const { items, scope } = await pull(q, e);
    const actions = items.map((a) =>
      s(`INSERT INTO spy_items(id,body,sent) VALUES(?,?,CASE WHEN EXISTS(SELECT 1 FROM spy_watches WHERE name=lower(?)) THEN 0 ELSE 1 END)
ON CONFLICT(id) DO UPDATE SET body=json_set(spy_items.body,'$.last',max(json_extract(spy_items.body,'$.last'),json_extract(excluded.body,'$.last')),'$.first',min(json_extract(spy_items.body,'$.first'),json_extract(excluded.body,'$.first'))) WHERE json_extract(spy_items.body,'$.last')<json_extract(excluded.body,'$.last') OR json_extract(spy_items.body,'$.first')>json_extract(excluded.body,'$.first')`).bind(
        identity(a),
        JSON.stringify(a),
        a.advertiser,
      ),
    );
    const changes = actions.length
      ? (await e.DB.batch(actions)).reduce((n, x) => n + x.meta.changes, 0)
      : 0;
    status =
      scope + " · " + items.length + " khớp · " + changes + " thêm/cập nhật";
    ok = true;
  } catch (err) {
    status =
      err instanceof FeedError
        ? err.message
        : "Không đọc được dữ liệu hoặc định dạng đã thay đổi";
  }
  await s(
    "UPDATE spy_sources SET checked=?,due=?,status=?,lease=0,cursor=cursor+1 WHERE platform=? AND lease=?",
  )
    .bind(
      now,
      now +
        (platform === "Google" && e.SPY_BQ_SA
          ? 86400000
          : ok && platform === "Google"
            ? 1800000
            : 21600000),
      status,
      platform,
      now + 90000,
    )
    .run();
  return status;
}
export async function scheduledSources(e: Env) {
  const rows = await e.DB.prepare(
    "SELECT platform FROM spy_sources WHERE enabled=1 AND due<=?",
  )
    .bind(Date.now())
    .all<{ platform: string }>();
  await Promise.allSettled(rows.results.map((x) => sync(e, x.platform)));
}
export async function configure(e: Env, data: any, email: string) {
  const { platform, geo, action } = data;
  const term = String(data.term || "").trim();
  if (
    !names.includes(platform) ||
    !regions.EU.includes(geo) ||
    !term ||
    term.length > 50 ||
    !["once", "auto", "stop"].includes(action)
  )
    return new Response("Kiểm tra từ khóa và quốc gia EU", { status: 400 });
  if (action !== "stop" && !ready(e, platform))
    return new Response("Thiếu khóa API", { status: 400 });
  const db = e.DB;
  const res = await db
    .prepare(
      `INSERT INTO spy_sources(platform,term,geo,enabled) VALUES(?,?,?,?)
ON CONFLICT(platform) DO UPDATE SET cursor=CASE WHEN term=excluded.term AND geo=excluded.geo THEN cursor ELSE 0 END,
term=excluded.term,geo=excluded.geo,enabled=excluded.enabled,status='',checked=0,due=0 WHERE lease<?`,
    )
    .bind(platform, term, geo, +(action === "auto"), Date.now())
    .run();
  if (!res.meta.changes)
    return new Response("Nguồn đang đồng bộ", { status: 409 });
  await db
    .prepare("INSERT INTO spy_logs(actor,action) VALUES(?,?)")
    .bind(email, "Sync " + platform + " " + geo + " " + action + " " + term)
    .run();
  return Response.json({
    message: action === "stop" ? "Đã tắt lịch" : await sync(e, platform, true),
  });
}
