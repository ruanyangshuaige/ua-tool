const date = (n) =>
  Number(
    new Date(Date.now() - 86400000 * n)
      .toISOString()
      .slice(0, 10)
      .replaceAll("-", ""),
  );
const term = process.argv[2] || "ReelShort";
for (const [name, url, token, body] of [
  ["Google web only", "https://adstransparency.google.com/?region=DE"],
  [
    "Meta",
    "https://graph.facebook.com/v27.0/ads_archive?" +
      new URLSearchParams({
        search_terms: term,
        ad_type: "ALL",
        ad_reached_countries: '["DE"]',
        fields: "id,page_name,ad_delivery_start_time",
        limit: "10",
      }),
    process.env.META_TOKEN,
  ],
  [
    "TikTok",
    "https://open.tiktokapis.com/v2/research/adlib/ad/query/?fields=ad.id,ad.first_shown_date,ad.last_shown_date",
    process.env.TIKTOK_TOKEN,
    {
      search_term: term,
      filters: {
        country_code_list: ["DE"],
        ad_published_date_range: { min: date(30), max: date(1) },
      },
      max_count: 10,
    },
  ],
])
  try {
    const res = await fetch(url, {
      method: body ? "POST" : "GET",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: "Bearer " + token } : {}),
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15000),
    });
    const j = await res.json().catch(() => null);
    const rows = Array.isArray(j?.data) ? j.data : j?.data?.ads;
    console.log(
      name,
      res.status,
      j?.error?.code,
      rows?.length ?? "no records verified",
      rows?.[0]?.ad?.id ?? rows?.[0]?.id ?? "",
    );
  } catch (e) {
    console.log(name, e.message);
  }
