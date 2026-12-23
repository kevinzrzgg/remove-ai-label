// The contact form's storage (backend-contract.md: table
// shipsite_contact_messages — id "msg_" + 16 lowercase hex, path = the page
// the message was sent from, payload = a JSON object with the form's fields,
// created_at = an ISO time; rate limit 5 per hour, invalid_input /
// rate_limited errors). No identifier beyond what the visitor typed: no IP,
// no user agent, no session.
import { jsonReply, randomId } from "./session.mjs";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const RATE_LIMIT_PER_HOUR = 5;

function pagePath(request) {
  const referer = request.headers.get("referer");
  if (!referer) return "/contact/";
  try {
    const path = new URL(referer).pathname;
    return path.startsWith("/") ? path.slice(0, 200) : "/contact/";
  } catch {
    return "/contact/";
  }
}

export async function handleContactRoute(request, env) {
  if (request.method !== "POST") return jsonReply({ error: "method_not_allowed" }, 405);
  const db = env.DB;
  if (!db) return jsonReply({ error: "storage_unavailable" }, 503);

  let body;
  try {
    body = await request.json();
  } catch {
    return jsonReply({ error: "invalid_input" }, 400);
  }
  const name = typeof body?.name === "string" ? body.name.trim().slice(0, 200) : "";
  const email = typeof body?.email === "string" ? body.email.trim().slice(0, 254) : "";
  const message = typeof body?.message === "string" ? body.message.trim().slice(0, 5000) : "";
  if (!EMAIL_RE.test(email) || message.length < 1 || message.length > 5000) {
    return jsonReply({ error: "invalid_input" }, 400);
  }

  // created_at is an ISO time, so the hour window compares as strings.
  const cutoff = new Date(Date.now() - 3_600_000).toISOString();
  const recent = await db
    .prepare(
      "SELECT COUNT(*) AS n FROM shipsite_contact_messages WHERE json_extract(payload, '$.email') = ?1 AND created_at > ?2",
    )
    .bind(email, cutoff)
    .first();
  if ((recent?.n ?? 0) >= RATE_LIMIT_PER_HOUR) {
    return jsonReply({ error: "rate_limited" }, 429);
  }

  const payload = JSON.stringify({ name, email, message });
  await db
    .prepare("INSERT INTO shipsite_contact_messages (id, path, payload, created_at) VALUES (?1, ?2, ?3, ?4)")
    .bind(`msg_${randomId(8)}`, pagePath(request), payload, new Date().toISOString())
    .run();
  return jsonReply({ ok: true });
}
