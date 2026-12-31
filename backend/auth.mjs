// Remove AI Label's own sign-in: Google OAuth 2.0 (code flow + One Tap),
// sessions on D1. The owner has not added GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET
// yet (the site's freeFirstLaunch defers google_sign_in), so every route
// answers its not-connected state today and turns itself on with no code
// change once the keys are put on the Worker (wrangler secret put).
import {
  createSession,
  clearedCookies,
  currentSession,
  destroySession,
  destroyPlatformSession,
  jsonReply,
  randomId,
  randomToken,
  readSession,
  redirectTo,
  sessionCookies,
  wantsBrowserNavigation,
} from "./session.mjs";

const GOOGLE_AUTH = "https://accounts.google.com/o/oauth2/v2/auth";
const GOOGLE_TOKEN = "https://oauth2.googleapis.com/token";
// Token checks run on Google's tokeninfo endpoint: the contract allows only
// accounts.google.com and oauth2.googleapis.com for Google OAuth, so the
// www.googleapis.com JWKS host is not called and the signature is verified
// server-side by Google instead.

function googleReady(env) {
  return typeof env.GOOGLE_CLIENT_ID === "string" && env.GOOGLE_CLIENT_ID.length > 0 &&
    typeof env.GOOGLE_CLIENT_SECRET === "string" && env.GOOGLE_CLIENT_SECRET.length > 0;
}

function safeReturnTo(value, origin) {
  if (typeof value !== "string" || !value.startsWith("/") || value.startsWith("//")) return "/";
  try {
    const resolved = new URL(value, origin);
    return `${resolved.pathname}${resolved.search}`;
  } catch {
    return "/";
  }
}

function base64UrlPart(part) {
  const pad = part.replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(pad + "=".repeat((4 - (pad.length % 4)) % 4));
  return JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0))));
}

const GOOGLE_TOKENINFO = "https://oauth2.googleapis.com/tokeninfo";

/** Full verification of a Google ID token that arrived from the browser (One Tap credential):
 *  Google's tokeninfo endpoint validates the signature (its answer only comes
 *  back 200 for a token Google itself signed) and returns the claims; the
 *  checks here then mirror a local verification. */
async function verifyGoogleJwt(jwt, env, expectedNonce) {
  const parts = String(jwt).split(".");
  if (parts.length !== 3) throw new Error("malformed");
  const response = await fetch(`${GOOGLE_TOKENINFO}?id_token=${encodeURIComponent(String(jwt))}`, { cache: "no-store" });
  if (!response.ok) throw new Error(`tokeninfo_status_${response.status}`);
  const claims = await response.json();
  const now = Math.floor(Date.now() / 1000);
  const exp = Number(claims.exp);
  if (!Number.isFinite(exp) || exp < now - 60) throw new Error("expired");
  if (String(claims.aud ?? "") !== env.GOOGLE_CLIENT_ID) throw new Error("audience");
  if (!["https://accounts.google.com", "accounts.google.com"].includes(String(claims.iss ?? ""))) throw new Error("issuer");
  if (expectedNonce !== undefined && claims.nonce !== expectedNonce) throw new Error("nonce");
  return claims;
}

async function upsertGoogleUser(db, claims) {
  const sub = String(claims.sub ?? "");
  if (!sub) throw new Error("no_subject");
  const email = String(claims.email ?? "");
  const existing = await db.prepare("SELECT id FROM users WHERE google_sub = ?1").bind(sub).first();
  if (existing?.id) {
    if (email) await db.prepare("UPDATE users SET email = ?2 WHERE id = ?1").bind(existing.id, email).run();
    return { id: existing.id, email };
  }
  const id = randomId();
  await db.prepare("INSERT INTO users (id, google_sub, email, plan) VALUES (?1, ?2, ?3, 'free')").bind(id, sub, email).run();
  return { id, email };
}

function notConnected(request, origin) {
  if (wantsBrowserNavigation(request)) return redirectTo(`${origin}/?sign_in=google_auth_not_configured`, 302);
  return jsonReply({ error: "google_auth_not_configured" }, 409);
}

export async function handleAuthRoute(request, env, url) {
  const db = env.DB;
  const path = url.pathname;
  const origin = url.origin;

  if (path === "/api/auth/config" && request.method === "GET") {
    return jsonReply({ sign_in_ready: googleReady(env), email_link_ready: false });
  }

  if (path === "/api/auth/google/start" && request.method === "GET") {
    if (!googleReady(env)) return notConnected(request, origin);
    const returnTo = safeReturnTo(url.searchParams.get("returnTo"), origin);
    const state = randomToken(24);
    const params = new URLSearchParams({
      client_id: env.GOOGLE_CLIENT_ID,
      redirect_uri: `${origin}/api/auth/google/callback`,
      response_type: "code",
      scope: "openid email profile",
      state,
      prompt: "select_account",
    });
    const headers = new Headers({ location: `${GOOGLE_AUTH}?${params}`, "cache-control": "no-store" });
    headers.append("set-cookie", `shipsite_oauth_state=${state}.${encodeURIComponent(returnTo)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=600`);
    return new Response(null, { status: 302, headers });
  }

  if (path === "/api/auth/google/callback" && request.method === "GET") {
    if (!googleReady(env)) return notConnected(request, origin);
    const code = url.searchParams.get("code");
    const state = url.searchParams.get("state") ?? "";
    const stateMatch = (request.headers.get("Cookie") ?? "").match(/shipsite_oauth_state=([A-Za-z0-9_-]+)\.([^;]+)/);
    if (!code || !stateMatch || stateMatch[1] !== state) {
      if (wantsBrowserNavigation(request)) return redirectTo(`${origin}/?sign_in=google_auth_failed`, 302);
      return jsonReply({ error: "invalid_state" }, 400);
    }
    const returnTo = safeReturnTo(decodeURIComponent(stateMatch[2]), origin);
    const tokenResponse = await fetch(GOOGLE_TOKEN, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: env.GOOGLE_CLIENT_ID,
        client_secret: env.GOOGLE_CLIENT_SECRET,
        redirect_uri: `${origin}/api/auth/google/callback`,
        grant_type: "authorization_code",
      }),
    });
    if (!tokenResponse.ok) {
      return redirectTo(`${origin}/?sign_in=google_auth_failed`, 302);
    }
    const token = await tokenResponse.json();
    let claims;
    try {
      claims = base64UrlPart(String(token.id_token ?? "").split(".")[1]);
    } catch {
      return redirectTo(`${origin}/?sign_in=google_auth_failed`, 302);
    }
    // The id_token came straight from Google's token endpoint over TLS in
    // exchange for this site's own code + secret; the audience check pins it.
    if (claims.aud !== env.GOOGLE_CLIENT_ID) {
      return redirectTo(`${origin}/?sign_in=google_auth_failed`, 302);
    }
    const user = await upsertGoogleUser(db, claims);
    const session = await createSession(db, user.id);
    return redirectTo(`${origin}${returnTo}`, 303, sessionCookies(session));
  }

  if (path === "/api/auth/me" && request.method === "GET") {
    // The platform broker session (shipsite_sessions) and the site's own
    // legacy session both resolve here, so the account view never disagrees
    // with the tool's plan reads.
    const session = db ? await currentSession(db, request) : null;
    if (!session) {
      // 401 without a session; the body still says the signed-out state for
      // any probe that reads it (backend-contract.md).
      return jsonReply({ signed_in: false, signedIn: false, email: null, plan: "free" }, 401);
    }
    const planRow = await db.prepare("SELECT tier, renews_at FROM plans WHERE user_id = ?1").bind(session.user_id).first();
    const tier = planRow?.tier ?? session.plan ?? "free";
    return jsonReply({
      signed_in: true,
      signedIn: true,
      user: { email: session.email ?? "", name: null, picture: null },
      plan: tier,
      subscription: planRow?.renews_at != null,
    });
  }

  if (path === "/api/auth/logout" && request.method === "POST") {
    // Both session layers end: the platform broker row (shipsite_sessions)
    // when one is bound, and always the site's own legacy session.
    if (db) await destroyPlatformSession(db, request);
    if (db) await destroySession(db, request);
    if (wantsBrowserNavigation(request)) return redirectTo(`${origin}/`, 303, clearedCookies());
    return jsonReply({ ok: true }, 200, clearedCookies());
  }

  if (path === "/api/auth/one-tap/nonce" && request.method === "POST") {
    if (!googleReady(env)) return jsonReply({ error: "google_auth_not_configured" }, 409);
    const nonce = randomToken(32);
    const headers = new Headers({ "cache-control": "no-store" });
    headers.append("set-cookie", `shipsite_ot_nonce=${nonce}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=300`);
    return new Response(JSON.stringify({ nonce }), { status: 200, headers });
  }

  if (path === "/api/auth/one-tap" && request.method === "POST") {
    if (!googleReady(env)) return jsonReply({ error: "google_auth_not_configured" }, 409);
    let body;
    try {
      body = await request.json();
    } catch {
      return jsonReply({ error: "invalid_input" }, 400);
    }
    const nonceMatch = (request.headers.get("Cookie") ?? "").match(/shipsite_ot_nonce=([A-Za-z0-9_-]{24,256})/);
    try {
      const claims = await verifyGoogleJwt(body?.credential, env, nonceMatch?.[1]);
      const user = await upsertGoogleUser(db, claims);
      const session = await createSession(db, user.id);
      return jsonReply({ ok: true }, 200, sessionCookies(session));
    } catch {
      return jsonReply({ error: "invalid_credential" }, 401);
    }
  }

  if (path === "/api/auth/email/start" && request.method === "POST") {
    // No mail-sending service is wired for this site yet (owner principle:
    // never pretend to send). The header hides this option until
    // config.email_link_ready turns true; the route stays honest meanwhile.
    return jsonReply({ error: "email_not_connected" }, 503);
  }

  return jsonReply({ error: "not_found" }, 404);
}
