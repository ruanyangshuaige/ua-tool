-- Additive migration; preserves existing users, sessions, campaigns and audit history.
CREATE TABLE IF NOT EXISTS ads_credentials (
 user_id TEXT PRIMARY KEY,
 email TEXT NOT NULL,
 subject TEXT NOT NULL,
 encrypted TEXT NOT NULL
);
