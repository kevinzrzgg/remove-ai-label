-- Shared session store: written by the platform's auth module when the
-- unified broker serves sign-in, and by this site's own Google OAuth fallback
-- (backend/session.mjs), so a session created by either flow stays valid
-- through whichever handler serves /api/auth/me — including after the broker
-- bindings are removed and the site's own handlers take over again.
CREATE TABLE IF NOT EXISTS shipsite_sessions (
  id TEXT PRIMARY KEY,
  token_hash TEXT NOT NULL,
  user_sub TEXT NOT NULL,
  user_email TEXT,
  expires_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS shipsite_sessions_token ON shipsite_sessions(token_hash);
CREATE INDEX IF NOT EXISTS shipsite_sessions_expires ON shipsite_sessions(expires_at);
