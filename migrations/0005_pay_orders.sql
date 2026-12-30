-- Remove AI Label: order binding for Waffo checkout, fulfillment and refunds.
-- An order row is persisted before the redirect (opaque id, unique merchant
-- reference, approved amount and currency) and the provider's order id is
-- written back only after a verified server-side lookup.
ALTER TABLE orders ADD COLUMN provider_order TEXT;
ALTER TABLE orders ADD COLUMN project_id TEXT;
ALTER TABLE orders ADD COLUMN store_id TEXT;
ALTER TABLE orders ADD COLUMN mode TEXT;
ALTER TABLE orders ADD COLUMN product_id TEXT;
ALTER TABLE orders ADD COLUMN amount_usd REAL;
ALTER TABLE orders ADD COLUMN currency TEXT;
ALTER TABLE orders ADD COLUMN merchant_reference TEXT;
ALTER TABLE orders ADD COLUMN granted_at TEXT;
ALTER TABLE orders ADD COLUMN created_at TEXT DEFAULT CURRENT_TIMESTAMP;
CREATE UNIQUE INDEX IF NOT EXISTS orders_reference ON orders(merchant_reference);
CREATE INDEX IF NOT EXISTS orders_user ON orders(user_id, status);
-- Signed webhook deliveries, deduplicated by store, mode, provider order and kind.
CREATE TABLE IF NOT EXISTS pay_events (
  id TEXT PRIMARY KEY,
  store_id TEXT,
  mode TEXT,
  provider_order TEXT,
  kind TEXT,
  received_at TEXT DEFAULT CURRENT_TIMESTAMP
);
