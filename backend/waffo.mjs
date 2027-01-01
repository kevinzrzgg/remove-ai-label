// Remove AI Label's Waffo payments client. Runs on Workers (WebCrypto only).
//
// Store API calls (create-session, issue-session-token) are signed with the
// merchant's RSA private key the way Waffo's SDK signs them:
//   signature = RSA-SHA256( "POST\n" + path + "\n" + timestamp + "\n" + base64(sha256(body)) )
// sent as headers x-merchant-id / x-timestamp / x-signature.
// Order lookups use the GraphQL endpoint with the same headers.
//
// Webhook notifications carry X-Waffo-Signature: t=<ms-epoch>,v1=<sig>, where the
// signature covers `${t}.${payload}` and is verified against Waffo's own published
// RSA public keys (backend/waffo-keys.mjs): the test key in test mode, the prod
// key in live mode.
//
// The Worker picks its key set by the environment it runs in (the PAYMENT_MODE
// var in wrangler.toml), never by which key it happens to find.

import { WAFFO_TEST_PUBLIC_KEY, WAFFO_PROD_PUBLIC_KEY } from "./waffo-keys.mjs";

const API = "https://api.waffo.ai";
const enc = new TextEncoder();
const SIGN_ALG = { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" };

const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const b64Bytes = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/").trim()), (c) => c.charCodeAt(0));

function derFromPem(pem) {
  const text = String(pem).trim();
  const raw = text.includes("-----")
    ? text.replace(/-----(BEGIN|END)[^-]+-----/g, "").replace(/\s+/g, "")
    : text.replace(/\s+/g, "");
  return b64Bytes(raw);
}
function lenBytes(n) {
  if (n < 0x80) return [n];
  const out = [];
  let v = n;
  while (v > 0) { out.unshift(v & 0xff); v >>= 8; }
  return [0x80 | out.length, ...out];
}
const tlv = (tag, body) => new Uint8Array([tag, ...lenBytes(body.length), ...body]);
const RSA_OID = [0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 0x01, 0x01, 0x01];
function isPkcs1PrivateKey(der) {
  if (der[0] !== 0x30) return true;
  let i = 1;
  const l0 = der[i++];
  if (l0 & 0x80) i += l0 & 0x7f;
  if (der[i] !== 0x02 || der[i + 1] !== 0x01 || der[i + 2] !== 0x00) return false;
  return der[i + 3] === 0x02;
}
function pkcs1ToPkcs8(der) {
  const alg = tlv(0x30, new Uint8Array([0x06, RSA_OID.length, ...RSA_OID, 0x05, 0x00]));
  const octet = tlv(0x04, der);
  return tlv(0x30, tlv(0x30, new Uint8Array([0x02, 0x01, 0x00, ...alg, ...octet])));
}

export async function importPrivateKey(pem) {
  let der = derFromPem(pem);
  if (isPkcs1PrivateKey(der)) der = pkcs1ToPkcs8(der);
  return crypto.subtle.importKey("pkcs8", der, SIGN_ALG, false, ["sign"]);
}
async function importPublicKey(pem) {
  return crypto.subtle.importKey("spki", derFromPem(pem), SIGN_ALG, false, ["verify"]);
}

// mode comes from the env var, not from which key exists.
export function payCredentials(env) {
  const mode = env.PAYMENT_MODE === "live" ? "live" : "test";
  const merchant = mode === "live" ? (env.PAYMENT_MERCHANT_ID || "") : (env.PAYMENT_TEST_MERCHANT_ID || "");
  const pem = mode === "live" ? env.PAYMENT_PRIVATE_KEY : env.PAYMENT_TEST_PRIVATE_KEY;
  if (!merchant || !pem) return null;
  return { mode, merchant, pem, key: null };
}

// Runs fn with a ready CryptoKey, or returns null when this env's keys are absent.
export async function withKey(env, fn) {
  const creds = payCredentials(env);
  if (!creds) return null;
  creds.key = await importPrivateKey(creds.pem);
  creds.base = typeof env.WAFFO_API_BASE === "string" && env.WAFFO_API_BASE ? env.WAFFO_API_BASE : API;
  return fn(creds);
}

export async function waffo(creds, path, payload, idempotencyKey = null) {
  const body = JSON.stringify(payload ?? {});
  const timestamp = String(Math.floor(Date.now() / 1000));
  const digest = b64(await crypto.subtle.digest("SHA-256", enc.encode(body)));
  const signature = b64(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", creds.key, enc.encode(`POST\n${path}\n${timestamp}\n${digest}`)));
  const headers = {
    "content-type": "application/json",
    "x-merchant-id": creds.merchant,
    "x-timestamp": timestamp,
    "x-signature": signature,
  };
  if (idempotencyKey) headers["x-idempotency-key"] = idempotencyKey;
  const response = await fetch(`${creds.base ?? API}${path}`, { method: "POST", headers, body });
  const answer = await response.json().catch(() => ({}));
  if (!response.ok || (Array.isArray(answer.errors) && answer.errors.length)) {
    throw Object.assign(new Error(`Waffo ${response.status} on ${path}`), { status: response.status, errors: answer.errors || answer.error || answer });
  }
  return answer.data ?? answer;
}

// Hosted checkout. The unique merchant reference (persisted before the
// redirect) travels as orderMerchantExternalId, which every renewal payment
// and webhook of the order carries back. successUrl must be absolute https.
export async function createCheckoutSession(creds, params) {
  return waffo(creds, "/v1/actions/checkout/create-session", {
    productId: params.productId,
    currency: params.currency,
    successUrl: params.successUrl,
    buyerEmail: params.buyerEmail,
    orderMerchantExternalId: params.merchantReference,
    withTrial: params.withTrial ?? false,
    metadata: params.metadata ?? {},
  });
}

export function issueSessionToken(creds, params) {
  return waffo(creds, "/v1/actions/auth/issue-session-token", params);
}

export async function graphql(creds, query, variables) {
  return waffo(creds, "/v1/graphql", { query, variables });
}

// The original checkout's order, retrieved server-side by the merchant
// reference this site persisted before the redirect. Subscriptions and
// one-time orders live in separate collections.
export async function findOrderByReference(creds, storeId, kind, reference) {
  const collection = kind === "onetime" ? "onetimeOrders" : "subscriptionOrders";
  const fields = [
    "id", "buyerEmail", "status", "orderMerchantExternalId", "createdAt",
    "priceSnapshot { total currency }",
    "payments { id status amount { total currency } refundStatus }",
    kind === "onetime" ? "productId" : "billingPeriod currentPeriodNumber",
  ].join(" ");
  const data = await graphql(
    creds,
    `query($storeId: String!, $ref: String!) { ${collection}(storeId: $storeId, filter: { orderMerchantExternalId: { eq: $ref } }, limit: 5) { ${fields} } }`,
    { storeId, ref: reference },
  );
  const rows = data?.[collection] ?? data?.data?.[collection] ?? [];
  return Array.isArray(rows) ? rows : [];
}

// Customer portal: a portal-scoped session token for (storeId, buyerIdentity),
// appended to the portal URL as a fragment so it never travels in a Referer.
export async function portalUrlFor(creds, storeId, buyerIdentity) {
  const data = await issueSessionToken(creds, { storeId, buyerIdentity, purpose: "portal" });
  if (typeof data?.portalUrl !== "string" || !data?.portalUrl || !data?.token) {
    throw new Error("Waffo returned no portal link");
  }
  return data.portalUrl.includes("#") ? data.portalUrl : `${data.portalUrl}#token=${data.token}`;
}

// --- webhook verification ------------------------------------------------
let pubKeys = null;
async function webhookKeys() {
  if (!pubKeys) {
    pubKeys = {
      test: await importPublicKey(WAFFO_TEST_PUBLIC_KEY),
      live: await importPublicKey(WAFFO_PROD_PUBLIC_KEY),
    };
  }
  return pubKeys;
}

export async function verifyWebhook(mode, payloadText, signatureHeader, overridePublicKey = null) {
  if (typeof signatureHeader !== "string" || !signatureHeader.includes("v1=")) return false;
  let t = "", v1 = "";
  for (const pair of signatureHeader.split(",")) {
    const eq = pair.indexOf("=");
    if (eq < 0) continue;
    const k = pair.slice(0, eq).trim();
    const v = pair.slice(eq + 1).trim();
    if (k === "t") t = v;
    else if (k === "v1") v1 = v;
  }
  if (!t || !v1) return false;
  const timestampMs = Number(t);
  if (!Number.isFinite(timestampMs)) return false;
  const ageMs = Date.now() - timestampMs;
  // Reject replays: older than 5 minutes or more than 2 minutes in the future.
  if (ageMs > 5 * 60000 || ageMs < -2 * 60000) return false;
  // overridePublicKey is used only by the plan's offline harness, which signs
  // fixtures with its own key; the Workers never set it.
  const key = overridePublicKey ? await importPublicKey(overridePublicKey) : (await webhookKeys())[mode === "live" ? "live" : "test"];
  return crypto.subtle.verify(SIGN_ALG, key, b64Bytes(v1), enc.encode(`${t}.${payloadText}`));
}
