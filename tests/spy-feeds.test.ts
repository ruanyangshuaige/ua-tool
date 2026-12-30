import { test } from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync } from "node:crypto";
import { pull } from "../worker/spy-feeds.ts";
const query = { term: "Example", platform: "Google", geo: "DE", cursor: 0 };
test("Connectors refuse missing credentials and do not use the UA OAuth session", async () => {
  for (const platform of ["Meta", "TikTok"])
    await assert.rejects(pull({ ...query, platform }, {}), /Thiếu khóa/);
});
test("BigQuery: dry run required, enforce cap, map response", async () => {
  const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const SPY_BQ_SA = JSON.stringify({
    private_key: privateKey.export({ type: "pkcs8", format: "pem" }),
    client_email: "fixture@example.invalid",
    project_id: "fixture-test",
  });
  const old = globalThis.fetch;
  let runs = 0;
  try {
    globalThis.fetch = async (url, opts) => {
      if (String(url) === "https://oauth2.googleapis.com/token")
        return Response.json({ access_token: "fixture" });
      assert.equal(
        String(url),
        "https://bigquery.googleapis.com/bigquery/v2/projects/fixture-test/queries",
      );
      const body = JSON.parse(String(opts?.body));
      assert.equal(body.queryParameters[0].parameterValue.value, "Example");
      if (body.dryRun)
        return Response.json({ totalBytesProcessed: "50000000" });
      runs++;
      assert.equal(body.maximumBytesBilled, "60000000");
      return Response.json({
        jobComplete: true,
        rows: [
          {
            f: [
              "Example",
              "https://adstransparency.google.com/advertiser/AR1/creative/CR1",
              "VIDEO",
              "2025-01-01",
              "2025-01-02",
            ].map((v) => ({ v })),
          },
        ],
      });
    };
    for (const cap of [undefined, "1"])
      assert.equal(
        (await pull(query, { SPY_BQ_SA, SPY_BQ_MAX_BYTES: cap })).items.length,
        0,
      );
    assert.equal(runs, 0);
    assert.equal(
      (await pull(query, { SPY_BQ_SA, SPY_BQ_MAX_BYTES: "60000000" })).items[0]
        .format,
      "Video",
    );
    assert.equal(runs, 1);
  } finally {
    globalThis.fetch = old;
  }
});
