import { clean, type Item } from "../src/spy/core.ts";
import type { Query } from "./spy-feeds.ts";
const endpoint = "https://oauth2.googleapis.com/token";
const encode = (s: string) =>
  btoa(s).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
async function token(sa: { private_key: string; client_email: string }) {
  const iat = Math.floor(Date.now() / 1000);
  const payload = {
    iss: sa.client_email,
    scope: "https://www.googleapis.com/auth/bigquery",
    aud: endpoint,
    iat,
    exp: iat + 1800,
  };
  const unsigned =
    encode(JSON.stringify({ alg: "RS256", typ: "JWT" })) +
    "." +
    encode(JSON.stringify(payload));
  const bytes = Uint8Array.from(
    atob(sa.private_key.replace(/-----[^-]+-----|\s/g, "")),
    (c) => c.charCodeAt(0),
  );
  const key = await crypto.subtle.importKey(
    "pkcs8",
    bytes,
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign(
    "RSASSA-PKCS1-v1_5",
    key,
    new TextEncoder().encode(unsigned),
  );
  const assertion =
    unsigned + "." + encode(String.fromCharCode(...new Uint8Array(sig)));
  const r = await fetch(endpoint, {
    method: "POST",
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion,
    }),
    redirect: "error",
    signal: AbortSignal.timeout(10000),
  });
  const body = (await r.json()) as { access_token?: string };
  if (!r.ok || !body.access_token) throw Error();
  return body.access_token;
}
export const sql =
  "SELECT advertiser_disclosed_name,creative_page_url,ad_format_type,CAST(r.first_shown AS STRING),CAST(r.last_shown AS STRING) FROM `bigquery-public-data.google_ads_transparency_center.creative_stats`, UNNEST(region_stats) r WHERE r.region_code=@geo AND (STRPOS(LOWER(advertiser_disclosed_name),LOWER(@term))>0 OR advertiser_id=@term OR STRPOS(LOWER(advertiser_legal_name),LOWER(@term))>0) ORDER BY r.last_shown DESC, r.first_shown DESC LIMIT 10";
export async function queryGoogle(q: Query, secret: string, cap?: string) {
  const sa = JSON.parse(secret);
  if (!/^[a-z][a-z0-9-]{4,29}$/.test(sa.project_id)) throw Error();
  const headers = {
    Authorization: "Bearer " + (await token(sa)),
    "Content-Type": "application/json",
  };
  const url =
    "https://bigquery.googleapis.com/bigquery/v2/projects/" +
    sa.project_id +
    "/queries";
  const options = {
    query: sql,
    useLegacySql: false,
    parameterMode: "NAMED",
    queryParameters: ["term", "geo"].map((name) => ({
      name,
      parameterType: { type: "STRING" },
      parameterValue: { value: name === "geo" ? q.geo : q.term },
    })),
  };
  async function post(fields: object) {
    const res = await fetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify({ ...options, ...fields }),
      redirect: "error",
      signal: AbortSignal.timeout(27000),
    });
    if (!res.ok)
      return {
        failure:
          "BigQuery HTTP " +
          res.status +
          " · kiểm tra quyền, dataset và giới hạn byte",
      };
    return (await res.json()) as any;
  }
  const estimate = await post({ dryRun: true });
  const size = Number(estimate.totalBytesProcessed);
  const items: Item[] = [];
  if (estimate.failure || !Number.isFinite(size))
    return { items, scope: estimate.failure || "Không xác định được chi phí" };
  const limit = Number(cap);
  if (!Number.isSafeInteger(limit) || limit <= 0 || limit < size)
    return {
      items,
      scope:
        "Chỉ ước tính " + size + " byte · chưa truy vấn · SPY_BQ_MAX_BYTES",
    };
  let result = await post({
    maximumBytesBilled: String(limit),
    timeoutMs: 20000,
  });
  if (result.failure) return { items, scope: result.failure };
  if (!result.jobComplete && result.jobReference) {
    const ref = result.jobReference;
    const res = await fetch(
      url +
        "/" +
        encodeURIComponent(ref.jobId) +
        "?location=" +
        encodeURIComponent(ref.location || "US") +
        "&timeoutMs=15000",
      { headers, redirect: "error", signal: AbortSignal.timeout(19000) },
    );
    if (!res.ok) throw Error();
    result = await res.json();
  }
  if (!result.jobComplete)
    return {
      items,
      scope: "BigQuery chưa xong · kiểm tra Jobs trước khi chạy lại",
    };
  for (const row of result.rows ?? []) {
    const [advertiser, url, type, first, last] = row.f.map((x: any) => x.v);
    if (
      !advertiser ||
      !url?.startsWith("https://adstransparency.google.com/") ||
      !first ||
      !last
    )
      continue;
    items.push(
      clean({
        platform: "Google",
        geo: q.geo,
        first,
        last,
        advertiser,
        url,
        lang: "und",
        vertical: "Khác",
        copy: "",
        app: "",
        format:
          (
            { VIDEO: "Video", IMAGE: "Image", TEXT: "Text" } as Record<
              string,
              string
            >
          )[type] || "Other",
      } as Item),
    );
  }
  return { items, scope: "BigQuery · 10 mới nhất" };
}
