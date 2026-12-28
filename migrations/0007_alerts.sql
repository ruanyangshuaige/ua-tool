CREATE TABLE IF NOT EXISTS alert_subscriptions (
 customer_id TEXT PRIMARY KEY, user_id TEXT NOT NULL, email TEXT NOT NULL, subject TEXT NOT NULL,
 settings TEXT NOT NULL, revision INTEGER NOT NULL, enabled INTEGER NOT NULL, destination_hash TEXT NOT NULL,
 next_due INTEGER NOT NULL, lease_until INTEGER NOT NULL DEFAULT 0, run_token TEXT NOT NULL DEFAULT '',
 last_run INTEGER, last_status TEXT NOT NULL DEFAULT '', last_error TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS alert_subscriptions_due ON alert_subscriptions(enabled,next_due,lease_until);
CREATE TABLE IF NOT EXISTS alert_incidents (
 customer_id TEXT NOT NULL, campaign_id TEXT NOT NULL, rule TEXT NOT NULL,
 last_window TEXT NOT NULL, active INTEGER NOT NULL, last_sent INTEGER NOT NULL, sent_window TEXT NOT NULL,
 PRIMARY KEY(customer_id,campaign_id,rule)
);
CREATE TABLE IF NOT EXISTS alert_events (
 id TEXT PRIMARY KEY, customer_id TEXT NOT NULL, user_id TEXT NOT NULL, email TEXT NOT NULL,
 created_at INTEGER NOT NULL, status TEXT NOT NULL CHECK(status IN ('SENDING','SENT','REJECTED','UNKNOWN')),
 count INTEGER NOT NULL, summary TEXT NOT NULL, error TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS alert_events_history ON alert_events(customer_id,created_at);
CREATE TABLE IF NOT EXISTS alert_scheduler_guard (id TEXT PRIMARY KEY, until_at INTEGER NOT NULL);
