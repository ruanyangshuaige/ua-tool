import { queryGoogle } from "./spy-bigquery.ts";
import { clean, type Item } from "../src/spy/core.ts";
export type FeedKeys = {
  SPY_BQ_SA?: string;
  SPY_BQ_MAX_BYTES?: string;
  SPY_META_TOKEN?: string;
  SPY_TIKTOK_KEY?: string;
  SPY_TIKTOK_SECRET?: string;
};
export type Query = {
  platform: string;
  term: string;
  geo: string;
  cursor: number;
};
export const names = ["Google", "TikTok", "Meta"];
export function ready(e: FeedKeys, p: string) {
  return (
    p === "Google" ||
    (p === "Meta"
      ? !!e.SPY_META_TOKEN
      : !!(e.SPY_TIKTOK_KEY && e.SPY_TIKTOK_SECRET))
  );
}
export class FeedError extends Error {}
const day = (n = 0) =>
  new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);
const date = (v: any) =>
  String(v ?? "")
    .slice(0, 10)
    .replace(/^(\d{4})(\d\d)(\d\d)$/, "$1-$2-$3");
async function request(url: string, opts: RequestInit = {}) {
  const r = await fetch(url, {
    ...opts,
    signal: AbortSignal.timeout(12000),
    redirect: "error",
  });
  if (!r.ok)
    throw new FeedError(
      "HTTP " +
        r.status +
        ([400, 401, 403].includes(r.status)
          ? " · kiểm tra quyền, tham số và token"
          : r.status === 429
            ? " · giới hạn lượt gọi"
            : ""),
    );
  return r;
}
async function json(url: string, opts: RequestInit) {
  const text = await (await request(url, opts)).text();
  const j = JSON.parse(text.replace(/("id"\s*:\s*)(\d{16,})\b/g, '$1"$2"'));
  if (j.error?.code && j.error.code !== "ok")
    throw new FeedError("API từ chối truy vấn");
  return j;
}
function normalize(q: Query, fields: Partial<Item>) {
  return clean({
    platform: q.platform,
    geo: q.geo,
    vertical: "Khác",
    lang: "und",
    format: "Other",
    copy: "",
    app: "",
    ...fields,
  } as Item);
}
export async function google(q: Query) {
  // Rotate bounded public export ranges. First range contains the verified DE VPN sample in the December export.
  const shard = (2150 + q.cursor * 97) % 2151;
  const start = (171200000 + q.cursor * 15841033) % 174000000;
  const path =
    "https://storage.googleapis.com/ads-transparency-center/api-data/creative-stats/data-" +
    String(shard).padStart(12, "0") +
    ".json";
  const r = await request(path, {
    headers: { Range: "bytes=" + start + "-" + (start + 524287) },
  });
  if (r.status !== 206) {
    await r.body?.cancel();
    throw new FeedError("Google không hỗ trợ đọc theo đoạn");
  }
  const lines = (await r.text()).split("\n").slice(1, -1);
  const items: Item[] = [];
  for (const line of lines) {
    if (!line.toLowerCase().includes(q.term.toLowerCase())) continue;
    const a = JSON.parse(line);
    const advertiser = a.advertiser_disclosed_name || a.advertiser_legal_name;
    if (
      !advertiser ||
      ![advertiser, a.advertiser_id, a.advertiser_legal_name].some((v) =>
        v?.toLowerCase().includes(q.term.toLowerCase()),
      )
    )
      continue;
    const g = a.region_stats?.find((v: any) => v.region_code === q.geo);
    if (
      !g?.first_shown ||
      !g.last_shown ||
      !a.creative_page_url?.startsWith("https://adstransparency.google.com/")
    )
      continue;
    const format =
      (
        { VIDEO: "Video", IMAGE: "Image", TEXT: "Text" } as Record<
          string,
          string
        >
      )[a.ad_format_type] || "Other";
    items.push(
      normalize(q, {
        advertiser,
        format,
        first: g.first_shown,
        last: g.last_shown,
        url: a.creative_page_url,
      }),
    );
    if (items.length === 10) break;
  }
  return {
    items,
    scope: "Mẫu Google · " + lines.length + " dòng · tệp " + shard,
  };
}
export async function pull(q: Query, e: FeedKeys) {
  if (!ready(e, q.platform)) throw new FeedError("Thiếu khóa API");
  if (q.platform === "Google")
    return e.SPY_BQ_SA
      ? queryGoogle(q, e.SPY_BQ_SA, e.SPY_BQ_MAX_BYTES)
      : google(q);
  if (q.platform === "Meta") {
    const params = new URLSearchParams({
      ad_type: "ALL",
      ad_active_status: "ACTIVE",
      ad_reached_countries: JSON.stringify([q.geo]),
      search_terms: q.term,
      fields:
        "id,page_name,ad_delivery_start_time,ad_creative_bodies,languages",
      limit: "10",
    });
    const j = await json(
      "https://graph.facebook.com/v27.0/ads_archive?" + params,
      { headers: { Authorization: "Bearer " + e.SPY_META_TOKEN } },
    );
    if (!Array.isArray(j.data))
      throw new FeedError("Meta · phản hồi không hợp lệ");
    const items: Item[] = j.data
      .filter(
        (a: any) =>
          /^\d+$/.test(a.id) && a.page_name && a.ad_delivery_start_time,
      )
      .map((a: any) =>
        normalize(q, {
          advertiser: a.page_name,
          url: "https://www.facebook.com/ads/library/?id=" + a.id,
          first: date(a.ad_delivery_start_time),
          last: day(),
          copy: (a.ad_creative_bodies || []).join("\n").slice(0, 4000),
          lang: a.languages?.[0] || "und",
        }),
      );
    return {
      items,
      scope: "Meta · ACTIVE · trang 1 · ngày cuối là ngày kiểm tra",
    };
  }
  const t = await json("https://open.tiktokapis.com/v2/oauth/token/", {
    method: "POST",
    body: new URLSearchParams({
      client_key: e.SPY_TIKTOK_KEY!,
      client_secret: e.SPY_TIKTOK_SECRET!,
      grant_type: "client_credentials",
    }),
  });
  if (!t.access_token)
    throw new FeedError("TikTok · kiểm tra Client key và secret");
  const j = await json(
    "https://open.tiktokapis.com/v2/research/adlib/ad/query/?fields=ad.id,ad.first_shown_date,ad.last_shown_date,ad.videos,ad.image_urls,advertiser.business_name",
    {
      method: "POST",
      headers: {
        Authorization: "Bearer " + t.access_token,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        search_term: q.term,
        max_count: 10,
        filters: {
          country_code_list: [q.geo],
          ad_published_date_range: {
            min: day(30).replaceAll("-", ""),
            max: day(1).replaceAll("-", ""),
          },
        },
      }),
    },
  );
  if (!Array.isArray(j.data?.ads))
    throw new FeedError("TikTok · phản hồi không hợp lệ");
  const items: Item[] = j.data.ads
    .filter(
      (x: any) =>
        x.advertiser?.business_name &&
        /^\d+$/.test(x.ad?.id) &&
        x.ad.first_shown_date &&
        x.ad.last_shown_date,
    )
    .map(({ advertiser, ad }: any) =>
      normalize(q, {
        advertiser: advertiser.business_name,
        url: "https://library.tiktok.com/ads/detail/?ad_id=" + ad.id,
        first: date(ad.first_shown_date),
        last: date(ad.last_shown_date),
        format: ad.videos?.length
          ? "Video"
          : ad.image_urls?.length
            ? "Image"
            : "Other",
      }),
    );
  return { items, scope: "TikTok · 30 ngày · trang 1" };
}
