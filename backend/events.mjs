// The layout kit's event posts (components/SiteEvents.tsx → POST
// /api/_site/events). Page analytics on this site are aggregate events: the
// route accepts the kit's payload — the single {name, path, props, sid} shape
// or an {events: [...]} batch, sid allowed to be empty — and acknowledges it.
// Aggregate mode stores nothing and keeps no identifier (no sid, no
// attempt_id, no checkout reference); the contract builds no table for it.
import { jsonReply } from "./session.mjs";

const MAX_BYTES = 64 * 1024;

function cleanProps(props) {
  if (!props || typeof props !== "object" || Array.isArray(props)) return {};
  const out = {};
  for (const [key, value] of Object.entries(props)) {
    if (typeof key !== "string" || key.length > 80) continue;
    if (typeof value === "string" && value.length <= 200) out[key] = value;
    else if (typeof value === "number" && Number.isFinite(value)) out[key] = value;
    else if (typeof value === "boolean") out[key] = value;
  }
  return out;
}

export async function handleEventsRoute(request) {
  if (request.method !== "POST") return jsonReply({ error: "method_not_allowed" }, 405);
  let body;
  try {
    const raw = await request.text();
    if (raw.length > MAX_BYTES) return jsonReply({ error: "too_large" }, 413);
    body = JSON.parse(raw);
  } catch {
    return jsonReply({ error: "invalid_input" }, 400);
  }
  const events = Array.isArray(body?.events)
    ? body.events
    : [{ name: body?.name, path: body?.path, props: body?.props, sid: body?.sid }];
  for (const event of events) {
    if (typeof event?.name !== "string" || event.name.length < 1 || event.name.length > 120) continue;
    // Aggregate mode: the event is acknowledged and dropped. Nothing here
    // reads sid beyond ignoring it, so no identifier is retained anywhere.
    void cleanProps(event.props);
  }
  return jsonReply({ ok: true });
}
