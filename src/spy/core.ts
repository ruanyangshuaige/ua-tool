export const platforms = ["Google", "TikTok", "Meta", "Mintegral"];
export const verticals = [
  "Short Drama",
  "IPTV",
  "Android Utility Apps",
  "Khác",
];
export const formats = ["Video", "Image", "Playable", "Text", "Other"];
export const regions: Record<string, string[]> = {
  GCC: "SA AE QA KW BH OM".split(" "),
  EU: "AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE".split(
    " ",
  ),
};
export type Item = {
  platform: string;
  advertiser: string;
  url: string;
  geo: string;
  lang: string;
  format: string;
  vertical: string;
  first: string;
  last: string;
  copy: string;
  app: string;
};
export function clean(raw: Item) {
  const keys =
    "platform advertiser url geo lang format vertical first last copy app".split(
      " ",
    );
  const a = Object.fromEntries(
    keys.map((k) => [k, String(raw[k as keyof Item] ?? "").trim()]),
  ) as Item;
  a.geo = a.geo.toUpperCase();
  a.lang = a.lang.toLowerCase();
  const date = (s: string) =>
    /^\d{4}-\d\d-\d\d$/.test(s) &&
    Number.isFinite(Date.parse(s)) &&
    new Date(s).toISOString().startsWith(s) &&
    Date.parse(s) <= Date.now();
  if (
    !platforms.includes(a.platform) ||
    !formats.includes(a.format) ||
    !verticals.includes(a.vertical) ||
    !a.advertiser ||
    !/^([A-Z]{2})$/.test(a.geo) ||
    !a.lang ||
    !date(a.first) ||
    !date(a.last) ||
    a.first > a.last ||
    Object.values(a).some((v) => v.length > 4000) ||
    new URL(a.url).protocol !== "https:"
  )
    throw Error("Dữ liệu không hợp lệ. Kiểm tra URL HTTPS, GEO và ngày.");
  return a;
}
export const days = (a: Item) =>
  1 + (Date.parse(a.last) - Date.parse(a.first)) / 86400000;
export const score = (a: Item) =>
  Math.round(
    70 * Math.min(days(a) / 30, 1) +
      30 *
        Math.max(
          0,
          1 - Math.floor((Date.now() - Date.parse(a.last)) / 86400000) / 30,
        ),
  );
export const identity = (a: Item) => JSON.stringify([a.platform, a.url, a.geo]);
export function match(a: Item, f: Record<string, string>) {
  return Object.entries(f).every(
    ([k, v]) =>
      !v ||
      (k === "q"
        ? Object.values(a).join(" ").toLowerCase().includes(v.toLowerCase())
        : k === "days"
          ? days(a) >= Number(v)
          : k === "geo" && regions[v]
            ? regions[v].includes(a.geo)
            : a[k as keyof Item] === v),
  );
}
