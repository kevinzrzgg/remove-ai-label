// The layout kit's event posts (components/SiteEvents.tsx → POST
// /api/_site/events). Page analytics on this site are aggregate events: the
// route accepts the kit's payload — the single {name, path, props, sid} shape
// or an {events: [...]} batch, sid allowed to be empty — and stores each
// event in the D1 bound as DB, table shipsite_events. The site measures in
// aggregate mode (runtimePrivacy.analytics), so sid is never stored: the
// column is kept for a session-measuring site and written empty here.
// Aggregate mode keeps no identifier beyond what the kit's props already
// carry (probe, utm_source and friends); the 90-day cleanup is a separate,
// owner-consented step, not part of this route.
import { jsonReply } from "./session.mjs";

const MAX_BYTES = 64 * 1024;
const MAX_EVENTS = 100;
const NAME = /^[a-z][a-z0-9_]{1,39}$/;
// Worker-only writes (the payment fulfillment paths write these straight
// into shipsite_events); the browser route refuses them with a 400 and
// stores nothing.
const SERVER_ONLY = new Set([
  "purchase", "refund", "paid_task", "checkout_started",
  "checkout_completed", "checkout_expired", "payment_failed",
]);
const MAX_PROPS = 20;
// Per-visitor rate limit (a QA visit announces itself with
// x-shipsite-qa-visit): 600 events a minute is far above any real page's
// traffic and still bounds a runaway script.
const RATE_LIMIT = 600;
const RATE_WINDOW_MS = 60_000;
const rateWindows = new Map();

function cleanProps(props) {
  if (!props || typeof props !== "object" || Array.isArray(props)) return {};
  const out = {};
  for (const [key, value] of Object.entries(props)) {
    if (Object.keys(out).length >= MAX_PROPS) break;
    if (typeof key !== "string" || key.length > 80) continue;
    if (typeof value === "string" && value.length <= 200) out[key] = value;
    else if (typeof value === "number" && Number.isFinite(value)) out[key] = value;
    else if (typeof value === "boolean") out[key] = value;
  }
  return out;
}

function rateLimited(request) {
  const visitor = request.headers.get("x-shipsite-qa-visit")
    || request.headers.get("cf-connecting-ip")
    || request.headers.get("x-forwarded-for")
    || "unknown";
  const now = Date.now();
  const kept = rateWindows.get(visitor);
  if (!kept || now - kept.at >= RATE_WINDOW_MS) {
    rateWindows.set(visitor, { at: now, count: 1 });
    // The map only holds one entry per visitor of this isolate; prune it so
    // a flood of forged addresses cannot grow it without bound.
    if (rateWindows.size > 10_000) rateWindows.clear();
    return false;
  }
  kept.count += 1;
  return kept.count > RATE_LIMIT;
}

function eventId() {
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `evt_${hex}`;
}

export async function handleEventsRoute(request, env, url) {
  if (request.method !== "POST") return jsonReply({ error: "method_not_allowed" }, 405);
  if (!env?.DB) return jsonReply({ error: "storage_unavailable" }, 503);
  if (rateLimited(request)) return jsonReply({ error: "rate_limited" }, 429);
  let body;
  try {
    const raw = await request.text();
    if (raw.length > MAX_BYTES) return jsonReply({ error: "too_large" }, 413);
    body = JSON.parse(raw);
  } catch {
    return jsonReply({ error: "invalid_input" }, 400);
  }
  const list = Array.isArray(body?.events) ? body.events.slice(0, MAX_EVENTS)
    : [{ name: body?.name, path: body?.path, props: body?.props, sid: body?.sid }];
  const occurredAt = new Date().toISOString();
  const rows = [];
  for (const event of list) {
    const name = event?.name;
    if (typeof name !== "string") continue;
    if (SERVER_ONLY.has(name)) return jsonReply({ error: "server_only_event", name }, 400);
    if (!NAME.test(name)) continue; // the kit never sends another shape; acknowledge the rest
    const props = cleanProps(event?.props);
    // Aggregate mode: sid and any linking identifier are dropped.
    const path = typeof event?.path === "string" && event.path.length <= 200
      ? event.path : (url?.pathname ?? "");
    rows.push([eventId(), name, path, JSON.stringify(props), occurredAt, ""]);
  }
  if (!rows.length) return jsonReply({ ok: true, stored: 0 });
  try {
    await env.DB.batch(rows.map((row) => env.DB.prepare(
      "INSERT INTO shipsite_events (id, name, path, props, occurred_at, sid) VALUES (?, ?, ?, ?, ?, ?)"
    ).bind(...row)));
  } catch (error) {
    console.error("events_store_error", error?.message ?? error);
    return jsonReply({ ok: false, error: "storage_failed" }, 200);
  }
  return jsonReply({ ok: true, stored: rows.length });
}
