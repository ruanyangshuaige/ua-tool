-- Private simulation workspace, keyed by authenticated UA and verified Ads account.
CREATE TABLE IF NOT EXISTS live_builder (
 user_id TEXT NOT NULL,
 email TEXT NOT NULL,
 customer_id TEXT NOT NULL,
 revision INTEGER NOT NULL CHECK(revision>=0),
 checked_at INTEGER NOT NULL,
 data TEXT NOT NULL,
 PRIMARY KEY (user_id, email, customer_id)
);
