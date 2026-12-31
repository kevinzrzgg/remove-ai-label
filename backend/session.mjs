// The site's own session layer on D1 (binding DB, migrations/0001_init.sql):
// an opaque session id in an HttpOnly cookie, plus a readable hint cookie so a
// signed-out visit never logs a 401 (components/AccountArea.tsx reads the
// hint before asking /api/auth/me). Every word a visitor never sees; the
// route handlers in backend/*.mjs share these helpers.

export const SESSION_COOKIE = "shipsite_session";
export const HINT_COOKIE = "shipsite_session_hint";
const SESSION_DAYS = 30;

export function randomId(bytes = 24) {
  const buf = new Uint8Array(bytes);
  crypto.getRandomValues(buf);
  let out = "";
  for (const b of buf) out += b.toString(16).padStart(2, "0");
  return out;
}

function base64Url(bytes) {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function randomToken(bytes = 32) {
  const buf = new Uint8Array(bytes);
  crypto.getRandomValues(buf);
  return base64Url(buf);
}

export async function createSession(db, userId) {
  const id = randomId(24);
  const expires = new Date(Date.now() + SESSION_DAYS * 86400000).toISOString();
  await db
    .prepare("INSERT INTO sessions (id, user_id, expires_at) VALUES (?1, ?2, ?3)")
    .bind(id, userId, expires)
    .run();
  // Housekeeping never blocks the sign-in itself.
  try {
    await db.prepare("DELETE FROM sessions WHERE expires_at < ?1").bind(new Date().toISOString()).run();
  } catch { /* best effort */ }
  return { id, expires };
}

function cookieFor(name, value, maxAgeSeconds) {
  const life = maxAgeSeconds === undefined
    ? `Expires=${new Date(Date.now() + SESSION_DAYS * 86400000).toUTCString()}`
    : `Max-Age=${maxAgeSeconds}`;
  return `${name}=${value}; Path=/; ${name === HINT_COOKIE ? "" : "HttpOnly; "}Secure; SameSite=Lax; ${life}`;
}

export function sessionCookies(session) {
  return [
    cookieFor(SESSION_COOKIE, session.id),
    cookieFor(HINT_COOKIE, "1"),
  ];
}

export function clearedCookies() {
  return [cookieFor(SESSION_COOKIE, "", 0), cookieFor(HINT_COOKIE, "", 0)];
}

// SHA-256 hex of the cookie token — the key the platform's auth module writes
// into shipsite_sessions (migrations/0007_shipsite_sessions.sql).
async function tokenHashHex(token) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  let hex = "";
  for (const b of new Uint8Array(digest)) hex += b.toString(16).padStart(2, "0");
  return hex;
}

async function readBrokerSession(db, token) {
  let row;
  try {
    row = await db
      .prepare("SELECT id, user_sub, user_email, expires_at FROM shipsite_sessions WHERE token_hash = ?1")
      .bind(await tokenHashHex(token))
      .first();
  } catch {
    return null; // table absent: legacy sessions are the only store
  }
  if (!row) return null;
  const expires = String(row.expires_at ?? "");
  if (!expires || expires < new Date().toISOString()) return null;
  // The platform module keys its rows by the Google subject; resolve the site's
  // own user (plan comes from the site's users/plans tables) when it exists.
  let user = null;
  try {
    user = await db
      .prepare("SELECT id, email, plan FROM users WHERE google_sub = ?1 OR email = ?2 LIMIT 1")
      .bind(row.user_sub, row.user_email)
      .first();
  } catch { /* users table optional: a plain broker session still signs in */ }
  return {
    session_id: row.id,
    expires_at: row.expires_at,
    user_id: user?.id ?? ("usr_" + String(row.user_sub ?? "")),
    email: user?.email ?? row.user_email ?? "",
    plan: user?.plan ?? "free",
  };
}

export async function readSession(db, request) {
  const header = request.headers.get("Cookie") ?? "";
  const match = header.match(new RegExp(`(?:^|;\\s*)${SESSION_COOKIE}=([A-Za-z0-9_-]+)`));
  if (!match) return null;
  const token = match[1];
  // Platform broker sessions first (keep them valid even if the broker pair is
  // later unbound), then the site's own legacy sessions table.
  const broker = await readBrokerSession(db, token);
  if (broker) return broker;
  const row = await db
    .prepare(
      "SELECT s.id AS session_id, s.expires_at, u.id AS user_id, u.email, u.plan FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.id = ?1",
    )
    .bind(token)
    .first();
  if (!row || row.expires_at < new Date().toISOString()) return null;
  return row;
}

export async function destroySession(db, request) {
  const header = request.headers.get("Cookie") ?? "";
  const match = header.match(new RegExp(`(?:^|;\\s*)${SESSION_COOKIE}=([A-Za-z0-9_-]+)`));
  if (!match) return;
  try {
    await db.prepare("DELETE FROM sessions WHERE id = ?1").bind(match[1]).run();
  } catch { /* a lost session row is not a sign-out failure */ }
  try {
    await db
      .prepare("DELETE FROM shipsite_sessions WHERE token_hash = ?1")
      .bind(await tokenHashHex(match[1]))
      .run();
  } catch { /* broker rows or the table itself may be absent */ }
}

/** True when the request is a browser navigation (form post or link) rather than a page fetch. */
export function wantsBrowserNavigation(request) {
  if ((request.headers.get("X-Requested-With") ?? "").toLowerCase() === "fetch") return false;
  return (request.headers.get("Accept") ?? "").includes("text/html");
}

export function jsonReply(body, status = 200, extraHeaders = []) {
  const headers = new Headers({
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    // API answers leave through this helper before the page-side security
    // header pass, so they carry the transport headers themselves.
    "x-content-type-options": "nosniff",
    "strict-transport-security": "max-age=31536000; includeSubDomains",
  });
  for (const [key, value] of extraHeaders) headers.append(key, value);
  return new Response(JSON.stringify(body), { status, headers });
}

export function redirectTo(location, status = 303, extraHeaders = []) {
  const headers = new Headers({
    location,
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
    "strict-transport-security": "max-age=31536000; includeSubDomains",
  });
  for (const [key, value] of extraHeaders) headers.append(key, value);
  return new Response(null, { status, headers });
}
