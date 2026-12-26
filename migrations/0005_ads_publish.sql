-- Validations and real creation receipts; no raw images or OAuth tokens.
CREATE TABLE IF NOT EXISTS ads_publish_jobs (
 id TEXT PRIMARY KEY,
 user_id TEXT NOT NULL,
 email TEXT NOT NULL,
 customer_id TEXT NOT NULL,
 created_at INTEGER NOT NULL,
 expires_at INTEGER NOT NULL,
 plan_hash TEXT NOT NULL,
 status TEXT NOT NULL CHECK(status IN ('VALIDATED','CREATING','CREATED','REJECTED','UNKNOWN')),
 summary TEXT NOT NULL,
 receipt TEXT NOT NULL DEFAULT '[]',
 error TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS ads_publish_jobs_actor ON ads_publish_jobs(user_id,email,customer_id,created_at);
-- Keep claims after success or uncertain result; no automatic retry.
CREATE TABLE IF NOT EXISTS ads_publish_claims (
 customer_id TEXT NOT NULL,
 claim_key TEXT NOT NULL,
 job_id TEXT NOT NULL,
 PRIMARY KEY(customer_id,claim_key)
);
