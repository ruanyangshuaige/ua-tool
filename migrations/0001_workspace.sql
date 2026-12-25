CREATE TABLE IF NOT EXISTS workspace_meta (id INTEGER PRIMARY KEY CHECK(id=1), revision INTEGER NOT NULL CHECK(revision>=0));
CREATE TABLE IF NOT EXISTS workspace_items ( kind TEXT NOT NULL, id TEXT NOT NULL, data TEXT NOT NULL, PRIMARY KEY(kind,id));
CREATE TABLE IF NOT EXISTS audit_events (id TEXT PRIMARY KEY, date TEXT NOT NULL, actor TEXT NOT NULL, action TEXT NOT NULL, target TEXT NOT NULL, before_data TEXT, after_data TEXT);
CREATE INDEX IF NOT EXISTS audit_date ON audit_events(date DESC);
CREATE INDEX IF NOT EXISTS audit_actor_date ON audit_events(actor,date DESC);
CREATE TABLE IF NOT EXISTS sessions (token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL, email TEXT NOT NULL, subject TEXT NOT NULL, expires INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS sessions_expires ON sessions(expires);
CREATE TABLE IF NOT EXISTS google_identities (user_id TEXT PRIMARY KEY, email TEXT NOT NULL, subject TEXT NOT NULL UNIQUE);
