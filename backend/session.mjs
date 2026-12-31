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

export async function readSession(db, request) {
  const header = request.headers.get("Cookie") ?? "";
  const match = header.match(new RegExp(`(?:^|;\\s*)${SESSION_COOKIE}=([A-Za-z0-9_-]+)`));
  if (!match) return null;
  const row = await db
    .prepare(
      "SELECT s.id AS session_id, s.expires_at, u.id AS user_id, u.email, u.plan FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.id = ?1",
    )
    .bind(match[1])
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
}

/** SHA-256 hex of a cookie token — the shipsite_sessions.token_hash form the
 *  platform auth module (lib/shipsite-auth.mjs) writes. */
export async function sha256Hex(value) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * A session written by the platform auth module: the shipsite_session cookie
 * holds an opaque token whose SHA-256 hex is shipsite_sessions.token_hash.
 * Returns null when the cookie is absent, the row is missing or the session
 * has expired. Never throws: when the table does not exist yet (the platform
 * module creates it the first time it runs) the legacy layer answers instead.
 */
export async function readPlatformSession(db, request) {
  const header = request.headers.get("Cookie") ?? "";
  const match = header.match(new RegExp(`(?:^|;\\s*)${SESSION_COOKIE}=([A-Za-z0-9_-]+)`));
  if (!match) return null;
  try {
    const tokenHash = await sha256Hex(match[1]);
    const row = await db
      .prepare("SELECT user_sub, user_email, expires_at FROM shipsite_sessions WHERE token_hash = ?1")
      .bind(tokenHash)
      .first();
    if (!row) return null;
    const rawExpires = row.expires_at;
    let expiresMs = typeof rawExpires === "number" ? rawExpires : Date.parse(String(rawExpires ?? ""));
    if (typeof rawExpires === "number" && expiresMs < 1e12) expiresMs *= 1000;
    if (!Number.isFinite(expiresMs) || expiresMs <= Date.now()) return null;
    return { userSub: String(row.user_sub ?? ""), userEmail: String(row.user_email ?? "") };
  } catch {
    return null;
  }
}

/** Sign-out for the platform session layer: deletes the shipsite_sessions row
 *  this cookie's token hashes to. Best effort, like destroySession. */
export async function destroyPlatformSession(db, request) {
  const header = request.headers.get("Cookie") ?? "";
  const match = header.match(new RegExp(`(?:^|;\\s*)${SESSION_COOKIE}=([A-Za-z0-9_-]+)`));
  if (!match) return;
  try {
    const tokenHash = await sha256Hex(match[1]);
    await db.prepare("DELETE FROM shipsite_sessions WHERE token_hash = ?1").bind(tokenHash).run();
  } catch { /* a lost session row is not a sign-out failure */ }
}

/**
 * The session behind a request, whichever layer signed it in. A platform
 * broker session (shipsite_sessions) is mapped to this site's own user row,
 * so the account view, the tool's plan reads and checkout all agree with
 * each other; when no platform session is bound, the site's legacy session
 * answers exactly as before.
 */
export async function currentSession(db, request) {
  if (!db) return null;
  const platform = await readPlatformSession(db, request);
  if (platform) {
    const sub = platform.userSub || null;
    const email = platform.userEmail || null;
    if (!sub && !email) return null;
    let row = null;
    if (sub) {
      row = await db.prepare("SELECT id AS user_id, email, plan FROM users WHERE google_sub = ?1").bind(sub).first();
    }
    if (!row && email) {
      row = await db.prepare("SELECT id AS user_id, email, plan FROM users WHERE email = ?1").bind(email).first();
    }
    if (!row) {
      // First visit from the platform session: create the site's own user row
      // so a later paid grant (orders/plans) keys to this visitor.
      const id = randomId();
      await db.prepare("INSERT INTO users (id, google_sub, email, plan) VALUES (?1, ?2, ?3, 'free')").bind(id, sub, email).run();
      row = { user_id: id, email: email ?? "", plan: "free" };
    }
    return { user_id: row.user_id, email: row.email ?? email ?? "", plan: row.plan ?? "free" };
  }
  return readSession(db, request);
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
  appendExtraHeaders(headers, extraHeaders);
  return new Response(JSON.stringify(body), { status, headers });
}

export function redirectTo(location, status = 303, extraHeaders = []) {
  const headers = new Headers({
    location,
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
    "strict-transport-security": "max-age=31536000; includeSubDomains",
  });
  appendExtraHeaders(headers, extraHeaders);
  return new Response(null, { status, headers });
}

function appendExtraHeaders(headers, extraHeaders) {
  if (!extraHeaders) return;
  for (const entry of extraHeaders) {
    if (typeof entry === "string") headers.append("set-cookie", entry);
    else headers.append(entry[0], entry[1]);
  }
}
