CREATE TABLE IF NOT EXISTS live_ui_preferences (
 user_id TEXT NOT NULL,
 email TEXT NOT NULL,
 customer_id TEXT NOT NULL,
 data TEXT NOT NULL,
 updated_at INTEGER NOT NULL,
 PRIMARY KEY (user_id,email,customer_id)
);
