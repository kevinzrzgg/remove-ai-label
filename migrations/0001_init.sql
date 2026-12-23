-- Remove AI Label backend tables (backend-contract.md data_stores.DB).
-- Contact messages, Google sign-in sessions/users, and (dormant while the
-- pricing contract pauses sales) orders and per-user plan records.
CREATE TABLE IF NOT EXISTS sessions (id TEXT PRIMARY KEY, user_id TEXT, expires_at TEXT);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, google_sub TEXT UNIQUE, email TEXT, plan TEXT DEFAULT 'free');
CREATE TABLE IF NOT EXISTS orders (id TEXT PRIMARY KEY, user_id TEXT, plan TEXT, period TEXT, status TEXT, provider_session TEXT);
CREATE INDEX IF NOT EXISTS idx_orders_user ON orders(user_id);
CREATE TABLE IF NOT EXISTS plans (user_id TEXT PRIMARY KEY, tier TEXT, files_used_month INTEGER DEFAULT 0, pack_files_left INTEGER DEFAULT 0, renews_at TEXT);
CREATE TABLE IF NOT EXISTS file_usage (user_id TEXT, month TEXT, files INTEGER DEFAULT 0, PRIMARY KEY (user_id, month));
CREATE TABLE IF NOT EXISTS shipsite_contact_messages (id TEXT PRIMARY KEY, name TEXT, email TEXT, message TEXT, created_at TEXT DEFAULT CURRENT_TIMESTAMP);
