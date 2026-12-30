-- Remove AI Label: first-party event storage (POST /api/_site/events,
-- backend/events.mjs). The platform's setup creates the table; this add-only
-- migration guards it for databases that lack it and adds the occurred_at
-- index the event view reads by.
CREATE TABLE IF NOT EXISTS shipsite_events (
  id TEXT PRIMARY KEY,
  name TEXT,
  path TEXT,
  props TEXT,
  occurred_at TEXT,
  sid TEXT
);
CREATE INDEX IF NOT EXISTS shipsite_events_time ON shipsite_events(occurred_at);
