// The contact form's storage (backend-contract.md: shipsite_contact_messages,
// rate limit 5 per hour, invalid_input / rate_limited errors). No identifier
// beyond what the visitor typed: no IP, no user agent, no session.
import { jsonReply, randomId } from "./session.mjs";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const RATE_LIMIT_PER_HOUR = 5;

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

  const recent = await db
    .prepare("SELECT COUNT(*) AS n FROM shipsite_contact_messages WHERE email = ?1 AND created_at > datetime('now', '-1 hour')")
    .bind(email)
    .first();
  if ((recent?.n ?? 0) >= RATE_LIMIT_PER_HOUR) {
    return jsonReply({ error: "rate_limited" }, 429);
  }

  await db
    .prepare("INSERT INTO shipsite_contact_messages (id, name, email, message) VALUES (?1, ?2, ?3, ?4)")
    .bind(randomId(16), name, email, message)
    .run();
  return jsonReply({ ok: true });
}
