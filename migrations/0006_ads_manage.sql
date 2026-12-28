CREATE TABLE IF NOT EXISTS ads_manage_jobs (
 id TEXT PRIMARY KEY, user_id TEXT NOT NULL, email TEXT NOT NULL, customer_id TEXT NOT NULL,
 created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL, plan_hash TEXT NOT NULL,
 status TEXT NOT NULL CHECK(status IN ('VALIDATED','APPLYING','APPLIED','REJECTED','UNKNOWN')),
 summary TEXT NOT NULL, error TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS ads_manage_jobs_actor ON ads_manage_jobs(user_id,email,customer_id,created_at);
CREATE TABLE IF NOT EXISTS ads_manage_claims (
 customer_id TEXT NOT NULL, campaign_id TEXT NOT NULL, job_id TEXT NOT NULL,
 PRIMARY KEY(customer_id,campaign_id)
);
