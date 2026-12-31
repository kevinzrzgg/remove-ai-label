// Remove AI Label's Waffo payments. Waffo only: no other provider's host,
// price ids or keys appear here.
//
// Tiers are resolved directly by id (pro-annual is its own tier). Checkout
// links: /api/pay/checkout?plan=<tier id>. A signed-out browser navigation is
// sent to Google sign-in and returns to that exact URL before anything else.
// Selling stays off for the public (free-first launch): production answers
// not-connected until the owner goes live; the isolated preview lets only an
// explicitly allowlisted tester (PAYMENT_TEST_ALLOWED emails) reach Waffo's
// hosted test checkout, enforced here on the server.
//
// An opaque order is persisted (buyer, project, store, mode, tier, period,
// approved amount, currency, unique merchant reference) BEFORE the redirect,
// and the returned provider session is bound to that row. Nothing is granted
// on a success URL: the return, a plan refresh and a signed webhook all
// retrieve the original checkout server-side, verify the settled payment and
// every binding, then run the same atomic grant (pending -> granted, keyed by
// store, mode and order).

import { jsonReply, readSession, randomToken } from "./session.mjs";
import { payCredentials, withKey, createCheckoutSession, portalUrlFor, findOrderByReference, verifyWebhook } from "./waffo.mjs";

// Entitlements from the pricing contract (content/pricing.json). The free
// numbers are what the tool itself enforces in the browser.
const TIERS = {
  free: { monthly_files: 10, batch_size: 1, max_file_mb: 50 },
  pro: { monthly_files: 300, batch_size: 50, max_file_mb: 100, max_video_mb: 1024 },
  "pro-annual": { monthly_files: 300, batch_size: 50, max_file_mb: 100, max_video_mb: 1024 },
  studio: { monthly_files: 1000, batch_size: 200, max_file_mb: 100, max_video_mb: 2048 },
  "studio-annual": { monthly_files: 1000, batch_size: 200, max_file_mb: 100, max_video_mb: 2048 },
  "pack-100": { monthly_files: 100, batch_size: 50, max_file_mb: 100, max_video_mb: 1024 },
};

// The only paid checkout tiers, exactly as the pricing page states them.
export const CHECKOUT_TIERS = {
  pro: { var: "WAFFO_PRODUCT_PRO", period: "monthly", amount_usd: 7, currency: "USD", kind: "subscription" },
  "pro-annual": { var: "WAFFO_PRODUCT_PRO_ANNUAL", period: "annual", amount_usd: 70, currency: "USD", kind: "subscription" },
  studio: { var: "WAFFO_PRODUCT_STUDIO", period: "monthly", amount_usd: 14, currency: "USD", kind: "subscription" },
  "studio-annual": { var: "WAFFO_PRODUCT_STUDIO_ANNUAL", period: "annual", amount_usd: 140, currency: "USD", kind: "subscription" },
  "pack-100": { var: "WAFFO_PRODUCT_PACK_100", period: "one-time", amount_usd: 5, currency: "USD", kind: "onetime" },
};

const SIGN_IN = "/api/auth/google/start";

function payMode(env) {
  return env.PAYMENT_MODE === "live" ? "live" : "test";
}
function payReady(env) {
  return Boolean(env.WAFFO_STORE_ID && payCredentials(env));
}
function salesOpen(env) {
  return String(env.PUBLIC_SALES_ALLOWED ?? "") === "true";
}
function productIdFor(env, tier) {
  const spec = CHECKOUT_TIERS[tier];
  const id = spec ? env[spec.var] : null;
  return typeof id === "string" && id ? id : null;
}
function productList(env) {
  // Checkout product ids by tier id (QA reads "products" as the ids charged).
  const out = {};
  for (const tier of Object.keys(CHECKOUT_TIERS)) {
    const id = productIdFor(env, tier);
    if (id) out[tier] = id;
  }
  return out;
}
function wantsHtml(request) {
  return (request.headers.get("accept") ?? "").includes("text/html") && request.headers.get("x-requested-with") !== "fetch";
}

// Who may reach checkout. Live: only with public selling on and the live keys.
// Test: only the isolated preview and only an explicitly allowlisted, signed-in
// tester; never production, never a guest, never anyone else.
function checkoutAllowed(env, session) {
  const mode = payMode(env);
  if (mode === "live") return salesOpen(env) && payReady(env);
  if (env.SHIPSITE_ENVIRONMENT === "production" || env.PAYMENT_MODE === "live") return false;
  if (!payReady(env) || String(env.PAYMENT_MODE ?? "") !== "test") return false;
  const allowed = String(env.PAYMENT_TEST_ALLOWED ?? "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
  const email = String(session?.email ?? "").toLowerCase();
  return Boolean(email && allowed.includes(email));
}

function unavailable(request, origin, code) {
  if (wantsHtml(request)) {
    return new Response(null, { status: 302, headers: { location: `${origin}/pricing/?payment=${code}`, "cache-control": "no-store" } });
  }
  return jsonReply({ error: "payment_not_connected", reason: code }, 503);
}

function notConnected(env) {
  const missing = [];
  if (!env.WAFFO_STORE_ID) missing.push("WAFFO_STORE_ID");
  if (!payCredentials(env)) missing.push(payMode(env) === "live" ? "PAYMENT_MERCHANT_ID+PAYMENT_PRIVATE_KEY" : "PAYMENT_TEST_MERCHANT_ID+PAYMENT_TEST_PRIVATE_KEY");
  for (const tier of Object.keys(CHECKOUT_TIERS)) if (!productIdFor(env, tier)) missing.push(CHECKOUT_TIERS[tier].var);
  return missing;
}

// --- orders -----------------------------------------------------------------
function loadOrder(db, orderId) {
  return db.prepare("SELECT * FROM orders WHERE id = ?1").bind(orderId).first();
}
function sameBuyer(order, session) {
  if (order.user_id) return Boolean(session) && session.user_id === order.user_id;
  return !session;
}

// The same atomic idempotent grant for the webhook, the return and the plan
// refresh: the pending -> granted move on the orders row is the lock, keyed
// by the row that holds this store, mode and provider order.
async function grantOrder(db, order) {
  const moved = await db
    .prepare("UPDATE orders SET status = 'granted', granted_at = ?2 WHERE id = ?1 AND status = 'pending'")
    .bind(order.id, new Date().toISOString())
    .run();
  if (!moved.meta.changes || !order.user_id) return moved.meta.changes === 1;
  const renews = order.plan === "pack-100" ? null : new Date(Date.now() + (order.period === "annual" ? 366 : 31) * 86400000).toISOString();
  await db
    .prepare(
      `INSERT INTO plans (user_id, tier, files_used_month, pack_files_left, renews_at)
       VALUES (?1, ?2, 0, ?3, ?4)
       ON CONFLICT(user_id) DO UPDATE SET tier = excluded.tier, pack_files_left = excluded.pack_files_left, renews_at = excluded.renews_at`,
    )
    .bind(order.user_id, order.plan, order.plan === "pack-100" ? 100 : 0, renews)
    .run();
  return true;
}

async function refundOrder(db, order) {
  const moved = await db
    .prepare("UPDATE orders SET status = 'refunded' WHERE id = ?1 AND status IN ('granted', 'pending')")
    .bind(order.id)
    .run();
  if (moved.meta.changes && order.user_id) {
    await db.prepare("UPDATE plans SET tier = 'free', pack_files_left = 0, renews_at = NULL WHERE user_id = ?1").bind(order.user_id).run();
  }
}

// Settled payment as Waffo reports it for the original order, retrieved
// server-side: a payment that is succeeded (or an active/complete
// subscription) whose non-refunded payments total is the charged amount.
function settledAmount(order) {
  const c = order || {};
  const status = String(c.status ?? "").toLowerCase();
  const payments = Array.isArray(c.payments) ? c.payments : [];
  const paidPayments = payments.filter((p) => ["succeeded", "paid", "settled", "completed"].includes(String(p?.status ?? "").toLowerCase()) && !String(p?.refundStatus ?? "").toLowerCase().startsWith("refund"));
  const total = paidPayments.reduce((sum, p) => sum + Number(p?.amount?.total ?? NaN), 0);
  const amount = paidPayments.length ? total : Number(c.priceSnapshot?.total ?? NaN);
  const currency = String(paidPayments[0]?.amount?.currency ?? c.priceSnapshot?.currency ?? "").toUpperCase();
  const paid = ["paid", "completed", "succeeded", "active", "complete", "success"].includes(status) || paidPayments.length > 0;
  return { paid, amount, currency, orderId: String(c.id ?? "") };
}

// Retrieve the exact original checkout server-side and verify every binding.
// Anything missing or mismatched leaves the order ungranted.
async function verifyOrder(env, order) {
  if (!order?.provider_session || order.status !== "pending") return { ok: false, reason: "not_pending" };
  const mode = payMode(env);
  const db = env.DB;
  if (order.mode !== mode || order.store_id !== env.WAFFO_STORE_ID || order.project_id !== env.SHIPSITE_PROJECT_ID) return { ok: false, reason: "binding_mismatch" };
  const spec = CHECKOUT_TIERS[order.plan];
  if (!spec || productIdFor(env, order.plan) !== order.product_id) return { ok: false, reason: "binding_mismatch" };
  let checkout;
  try {
    // Retrieve the exact original checkout server-side, by the unique
    // merchant reference persisted before the redirect (never by the last
    // pending row). The signed-in buyer's own pending order is the only one
    // looked at: its row carries the reference.
    const rows = await withKey(env, (creds) =>
      findOrderByReference(creds, env.WAFFO_STORE_ID, spec.kind, order.merchant_reference),
    );
    checkout = rows.find((r) => String(r?.orderMerchantExternalId ?? "") === order.merchant_reference) ?? null;
  } catch (error) {
    console.error("checkout_lookup_error", error?.message ?? error);
    return { ok: false, reason: "lookup_failed" };
  }
  if (!checkout || String(checkout.id ?? "") === "") return { ok: false, reason: "not_found" };
  if (order.provider_order && String(checkout.id) !== String(order.provider_order)) return { ok: false, reason: "order_mismatch" };
  const s = settledAmount(checkout);
  const buyer = order.user_id ? await db.prepare("SELECT email FROM users WHERE id = ?1").bind(order.user_id).first() : null;
  if (buyer?.email && String(checkout.buyerEmail ?? "").toLowerCase() !== String(buyer.email).toLowerCase()) return { ok: false, reason: "buyer_mismatch" };
  const reference = String(checkout.orderMerchantExternalId ?? "");
  if (reference !== order.merchant_reference) return { ok: false, reason: "reference_mismatch" };
  if (!s.paid) return { ok: false, reason: "unpaid" };
  if (s.currency && s.currency !== order.currency) return { ok: false, reason: "currency_mismatch" };
  // The settled payment must equal the amount this site approved (the intro's
  // first-period price or the full price); a lookup that reports no total
  // verifies nothing.
  if (!Number.isFinite(s.amount) || Math.abs(s.amount - order.amount_usd) > 0.005) return { ok: false, reason: "amount_mismatch" };
  await db.prepare("UPDATE orders SET provider_order = ?2 WHERE id = ?1 AND (provider_order IS NULL OR provider_order = ?2)").bind(order.id, String(checkout.id)).run();
  return { ok: true, orderId: s.orderId };
}

// --- Stripe fulfillment (shared with the platform relay) ---------------------
// The relay receiver (lib/shipsite-relay.mjs) verifies OWNER_RELAY_SECRET and
// hands us an ALREADY VERIFIED Stripe event; the direct webhook stays Waffo.
// This function never checks a secret itself. It matches the event to this
// site's saved checkout (project metadata + order reference), checks tier,
// period, currency and amount, and runs the same atomic grant/refund as the
// Waffo webhook. Dedupe is by Stripe event id (pay_events) and by business
// effect (the pending -> granted / granted -> refunded row moves). Unrelated
// or mismatched notifications are acknowledged without side effects; a real
// failure throws or returns false, never a receipt.

function stripeReceipt(extra) {
  return { received: true, ...extra };
}

function stripeMoney(data) {
  const amount = Number(data?.amount_total ?? NaN);
  return {
    currency: String(data?.currency ?? "").toUpperCase(),
    amountUsd: Number.isFinite(amount) ? amount / 100 : NaN,
  };
}

async function recordStripeEvent(db, event, kind, providerOrder) {
  try {
    await db
      .prepare("INSERT OR IGNORE INTO pay_events (id, store_id, mode, provider_order, kind) VALUES (?1, ?2, ?3, ?4, ?5)")
      .bind(`stripe:${event.id}`, "stripe-relay", "relay", providerOrder ?? "", kind)
      .run();
  } catch { /* business-effect dedupe below still holds */ }
}

async function grantStripeCheckout(db, env, event, session) {
  const meta = session?.metadata ?? {};
  const projectId = String(meta.shipsite_project_id ?? "");
  if (projectId !== String(env.SHIPSITE_PROJECT_ID ?? "")) return stripeReceipt({ reason: "project_mismatch" });
  const reference = String(session.client_reference_id ?? meta.order_id ?? "");
  if (!reference) return stripeReceipt({ reason: "missing_order_reference" });
  const tier = String(meta.shipsite_tier_id ?? "");
  const spec = CHECKOUT_TIERS[tier];
  if (!spec) return stripeReceipt({ reason: "unknown_plan" });
  const order = await db.prepare("SELECT * FROM orders WHERE merchant_reference = ?1").bind(reference).first();
  if (!order) return stripeReceipt({ reason: "unknown_order" });
  if (order.project_id && String(order.project_id) !== projectId) return stripeReceipt({ reason: "project_mismatch" });
  if (order.plan !== tier) return stripeReceipt({ reason: "plan_mismatch" });
  if (order.status !== "pending") return stripeReceipt({ duplicate: true });
  // Wrong periods and missing prices never grant.
  const period = String(meta.period ?? meta.shipsite_period ?? "");
  if (period && period !== spec.period) return stripeReceipt({ reason: "period_mismatch" });
  const money = stripeMoney(session);
  if (!money.currency || money.currency !== String(order.currency ?? "").toUpperCase()) return stripeReceipt({ reason: "currency_mismatch" });
  if (!Number.isFinite(money.amountUsd) || Math.abs(money.amountUsd - order.amount_usd) > 0.005) return stripeReceipt({ reason: "amount_mismatch" });
  if (spec.kind === "subscription" && !session.subscription) return stripeReceipt({ reason: "missing_subscription" });
  const providerOrder = String(session.id ?? "");
  await db.prepare("UPDATE orders SET provider_order = ?2 WHERE id = ?1 AND (provider_order IS NULL OR provider_order = ?2)")
    .bind(order.id, providerOrder).run();
  const granted = await grantOrder(db, order);
  if (!granted) return false;
  await recordStripeEvent(db, event, "purchase", providerOrder);
  return stripeReceipt({ granted: true, order_id: order.id });
}

function stripeRefundInfo(type, data) {
  if (String(type).startsWith("charge.")) {
    const refunds = Array.isArray(data?.refunds?.data) ? data.refunds.data : [];
    const r = refunds[0] ?? {};
    return {
      id: String(r.id ?? ""),
      charge: String(data?.id ?? ""),
      metadata: r.metadata ?? data?.metadata ?? {},
    };
  }
  return { id: String(data?.id ?? ""), charge: String(data?.charge ?? ""), metadata: data?.metadata ?? {} };
}

async function refundStripeCharge(db, env, event, data) {
  const info = stripeRefundInfo(event?.type, data);
  const meta = info.metadata ?? {};
  const projectId = String(meta.shipsite_project_id ?? "");
  if (projectId && projectId !== String(env.SHIPSITE_PROJECT_ID ?? "")) return stripeReceipt({ reason: "project_mismatch" });
  let order = null;
  if (info.charge) order = await db.prepare("SELECT * FROM orders WHERE provider_order = ?1").bind(info.charge).first();
  if (!order) {
    const reference = String(meta.order_id ?? meta.client_reference_id ?? "");
    if (reference) order = await db.prepare("SELECT * FROM orders WHERE merchant_reference = ?1").bind(reference).first();
  }
  if (!order) return stripeReceipt({ reason: "unknown_order" });
  if (order.status !== "granted" && order.status !== "pending") return stripeReceipt({ duplicate: true });
  await refundOrder(db, order);
  if (info.id) {
    try {
      await db.prepare("INSERT OR IGNORE INTO pay_events (id, store_id, mode, provider_order, kind) VALUES (?1, ?2, ?3, ?4, ?5)")
        .bind(`stripe:refund:${info.id}`, "stripe-relay", "relay", info.charge, "refund").run();
    } catch { /* business-effect dedupe above still holds */ }
  }
  await recordStripeEvent(db, event, "refund", info.charge);
  return stripeReceipt({ refunded: true, order_id: order.id });
}

export async function fulfillStripeEvent(event, env) {
  const db = env.DB;
  if (!db) return false;
  const type = String(event?.type ?? "");
  const data = event?.data?.object ?? {};
  if (type === "checkout.session.completed" || type === "checkout.session.async_payment_succeeded") {
    // An unpaid session stays pending until async payment succeeds.
    if (String(data?.payment_status ?? "unpaid") !== "paid") return stripeReceipt({ pending: true });
    return grantStripeCheckout(db, env, event, data);
  }
  if (type === "charge.refunded" || type === "refund.created" || type === "refund.updated") {
    return refundStripeCharge(db, env, event, data);
  }
  // Unrelated notification: acknowledge it, touch nothing.
  return stripeReceipt({ unhandled: type || "unknown" });
}

export async function handlePayRoute(request, env, url) {
  const db = env.DB;
  const path = url.pathname;

  if (path === "/api/pay/status") {
    if (request.method !== "GET") return jsonReply({ error: "method_not_allowed" }, 405);
    const mode = payMode(env);
    const ready = payReady(env);
    return jsonReply({
      ready,
      keysBound: ready,
      mode,
      project: env.SHIPSITE_PROJECT_ID ?? null,
      store: env.WAFFO_STORE_ID ?? null,
      products: productList(env),
      productId: productList(env)[url.searchParams.get("plan")] ?? null,
      salesOpen: salesOpen(env),
      missing: notConnected(env),
    });
  }

  if (path === "/api/pay/plan") {
    if (request.method !== "GET") return jsonReply({ error: "method_not_allowed" }, 405);
    const session = db ? await readSession(db, request) : null;
    if (!session) return jsonReply({ paid: false, plan: "free", ...TIERS.free, limits: TIERS.free, used: { files: 0 }, plans: Object.fromEntries(Object.entries(TIERS).map(([id, t]) => [id, { ...t }])), subscription: false });
    // Bounded authenticated plan refresh: an order of this buyer that came
    // back pending is re-verified here (at most the 3 newest).
    const pending = await db.prepare("SELECT * FROM orders WHERE user_id = ?1 AND status = 'pending' ORDER BY created_at DESC LIMIT 3").bind(session.user_id).all();
    for (const order of pending.results ?? []) {
      const v = await verifyOrder(env, order);
      if (v.ok) await grantOrder(db, order);
    }
    const planRow = await db.prepare("SELECT tier, pack_files_left, renews_at FROM plans WHERE user_id = ?1").bind(session.user_id).first();
    const tier = planRow?.tier || session.plan || "free";
    const limits = TIERS[tier] ?? TIERS.free;
    const month = new Date().toISOString().slice(0, 7);
    const usage = await db.prepare("SELECT files FROM file_usage WHERE user_id = ?1 AND month = ?2").bind(session.user_id, month).first();
    return jsonReply({
      paid: tier !== "free" && Boolean(planRow),
      plan: tier,
      ...limits,
      limits,
      used: { files: usage ? usage.files : 0, pack_files: planRow?.plan_pack_used ?? 0 },
      pack_files_left: planRow?.pack_files_left ?? 0,
      plans: Object.fromEntries(Object.entries(TIERS).map(([id, t]) => [id, { ...t }])),
      subscription: planRow?.renews_at != null,
    });
  }

  if (path === "/api/pay/checkout") {
    if (request.method !== "GET" && request.method !== "POST") return jsonReply({ error: "method_not_allowed" }, 405);
    const tier = String(url.searchParams.get("plan") ?? "");
    const spec = CHECKOUT_TIERS[tier];
    if (!spec) return jsonReply({ error: "unknown_plan", message: "Unknown checkout plan." }, 400);
    const origin = url.origin;
    const session = db ? await readSession(db, request) : null;
    // A signed-out browser link goes to sign-in and comes back to this exact
    // URL, before prices or product config are looked at.
    if (!session && wantsHtml(request)) {
      return new Response(null, { status: 302, headers: { location: `${SIGN_IN}?returnTo=${encodeURIComponent(`${origin}${url.pathname}${url.search}`)}`, "cache-control": "no-store" } });
    }
    if (!session) return jsonReply({ error: "sign_in_required" }, 401);
    const productId = productIdFor(env, tier);
    if (!checkoutAllowed(env, session) || !productId || !db) {
      if (checkoutAllowed(env, session)) console.error("checkout_not_connected", notConnected(env).join(","));
      return unavailable(request, origin, "unavailable");
    }
    const mode = payMode(env);
    // The pro intro offer ($2 first month) is the platform's own trial price on
    // the live pro product, for a first-time buyer only: a visitor who has an
    // order that was ever paid or refunded does not get it again.
    let intro = false;
    if (tier === "pro") {
      const before = await db.prepare("SELECT id FROM orders WHERE user_id = ?1 AND status IN ('granted', 'refunded') LIMIT 1").bind(session.user_id).first();
      intro = !before;
    }
    const orderId = randomToken(16);
    const reference = `ssl-${orderId}`;
    // Persist the opaque order before any redirect.
    await db
      .prepare("INSERT INTO orders (id, user_id, project_id, store_id, mode, plan, period, product_id, amount_usd, currency, merchant_reference, status, provider_session) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, 'pending', NULL)")
      .bind(orderId, session.user_id, env.SHIPSITE_PROJECT_ID ?? "", env.WAFFO_STORE_ID, mode, tier, spec.period, productId, intro ? 2 : spec.amount_usd, spec.currency, reference)
      .run();
    try {
      const data = await withKey(env, (creds) =>
        createCheckoutSession(creds, {
          storeId: env.WAFFO_STORE_ID,
          productId,
          successUrl: `${origin}/api/pay/return?order=${orderId}`,
          cancelUrl: `${origin}/pricing/?payment=cancelled`,
          merchantReference: reference,
          withTrial: intro,
          buyerEmail: session.email ?? undefined,
          metadata: { shipsite_project_id: env.SHIPSITE_PROJECT_ID ?? "", shipsite_tier_id: tier, shipsite_order_id: orderId },
        }),
      );
      const providerSession = String(data?.id ?? data?.sessionId ?? data?.session?.id ?? "");
      const checkoutUrl = data?.url ?? data?.checkoutUrl ?? data?.session?.url;
      if (!providerSession || typeof checkoutUrl !== "string" || !checkoutUrl) throw new Error("no_checkout_url");
      // Bind the returned session to this order by its merchant reference.
      const bound = await db.prepare("UPDATE orders SET provider_session = ?2 WHERE id = ?1 AND merchant_reference = ?3 AND provider_session IS NULL").bind(orderId, providerSession, reference).run();
      if (!bound.meta.changes) throw new Error("order_not_bound");
      return new Response(null, { status: 302, headers: { location: checkoutUrl, "cache-control": "no-store" } });
    } catch (error) {
      console.error("checkout_error", error?.message ?? error);
      await db.prepare("UPDATE orders SET status = 'failed' WHERE id = ?1 AND status = 'pending' AND provider_session IS NULL").bind(orderId).run();
      return unavailable(request, origin, "unavailable");
    }
  }

  if (path === "/api/pay/return") {
    if (request.method !== "GET") return jsonReply({ error: "method_not_allowed" }, 405);
    const origin = url.origin;
    const orderId = String(url.searchParams.get("order") ?? "");
    const session = db ? await readSession(db, request) : null;
    const order = orderId && db ? await loadOrder(db, orderId) : null;
    let outcome = "unverified";
    if (order && sameBuyer(order, session)) {
      if (order.status === "granted") outcome = "success";
      else if (order.status === "pending") {
        const v = await verifyOrder(env, order);
        if (v.ok && (await grantOrder(db, order))) outcome = "success";
        else if (v.reason !== "unpaid") outcome = "unverified";
        else outcome = "pending";
      }
    }
    return new Response(null, { status: 302, headers: { location: `${origin}/pricing/?payment=${outcome}`, "cache-control": "no-store" } });
  }

  if (path === "/api/pay/portal") {
    if (request.method !== "GET") return jsonReply({ error: "method_not_allowed" }, 405);
    const session = db ? await readSession(db, request) : null;
    if (!session) {
      if (wantsHtml(request)) return new Response(null, { status: 302, headers: { location: `${SIGN_IN}?returnTo=${encodeURIComponent(url.origin + "/pricing/")}`, "cache-control": "no-store" } });
      return jsonReply({ error: "sign_in_required" }, 401);
    }
    if (!payReady(env)) return unavailable(request, url.origin, "unavailable");
    try {
      const portalUrl = await withKey(env, (creds) => portalUrlFor(creds, env.WAFFO_STORE_ID, session.email));
      return new Response(null, { status: 302, headers: { location: portalUrl, "cache-control": "no-store" } });
    } catch (error) {
      console.error("portal_error", error?.message ?? error);
      return unavailable(request, url.origin, "unavailable");
    }
  }

  if (path === "/api/pay/webhook") {
    if (request.method !== "POST") return jsonReply({ error: "method_not_allowed" }, 405);
    const raw = await request.text();
    const mode = payMode(env);
    // Verified with Waffo's own key for this environment: test on preview,
    // production on live. A wrong signature is refused, never processed.
    const verified = await verifyWebhook(mode, raw, request.headers.get("X-Waffo-Signature") ?? "", env.WAFFO_WEBHOOK_PUBLIC_KEY_OVERRIDE ?? null);
    if (!verified) return jsonReply({ error: "invalid_signature" }, 400);
    let event;
    try {
      event = JSON.parse(raw);
    } catch {
      return jsonReply({ error: "invalid_payload" }, 400);
    }
    const storeId = String(event?.store?.id ?? event?.storeId ?? event?.data?.storeId ?? "");
    if (!env.WAFFO_STORE_ID || storeId !== String(env.WAFFO_STORE_ID)) {
      // A verified notification for another store: acknowledge, no side effects.
      return jsonReply({ ok: true, ignored: true });
    }
    // Waffo's delivery names the event in eventType and the X-Waffo-Event header.
    const kind = String(event?.eventType ?? event?.type ?? event?.event ?? event?.name ?? request.headers.get("X-Waffo-Event") ?? "");
    if (!db) return jsonReply({ ok: true });
    // The event names a session or an order; the session is joined to this
    // site's saved order by the binding made at checkout, never inferred.
    const sessionId = String(event?.session?.id ?? event?.sessionId ?? event?.data?.session?.id ?? "");
    const providerOrder = String(event?.order?.id ?? event?.orderId ?? event?.data?.order?.id ?? "");
    // Waffo's signed delivery carries the merchant reference as orderMerchantExternalId.
    const reference = String(event?.merchantReference ?? event?.orderMerchantExternalId ?? event?.order?.merchantReference ?? event?.order?.orderMerchantExternalId ?? event?.data?.merchantReference ?? event?.data?.orderMerchantExternalId ?? event?.data?.order?.orderMerchantExternalId ?? "");
    const data = event?.data?.object ?? event?.data ?? event;
    const email = String(data?.customer?.email ?? data?.buyer?.email ?? data?.buyerEmail ?? data?.customerEmail ?? event?.customerEmail ?? "");
    const projectMeta = String(data?.orderMetadata?.shipsite_project_id ?? data?.metadata?.shipsite_project_id ?? event?.metadata?.shipsite_project_id ?? "");
    // A refund names its own ticket: retries of one refund are one event.
    const refundId = String(data?.refundTicketId ?? data?.refundId ?? event?.refundTicketId ?? "");
    if (!sessionId && !providerOrder && !reference) return jsonReply({ ok: true, unhandled: kind });
    let order = null;
    if (sessionId) order = await db.prepare("SELECT * FROM orders WHERE provider_session = ?1 AND store_id = ?2 AND mode = ?3").bind(sessionId, env.WAFFO_STORE_ID, mode).first();
    if (!order && providerOrder && !sessionId) {
      // No session in the event: require the verified server-side lookup that
      // joins this exact session to this order, then compare the order id.
      const candidates = await db.prepare("SELECT * FROM orders WHERE status = 'pending' AND store_id = ?1 AND mode = ?2 ORDER BY created_at DESC LIMIT 20").bind(env.WAFFO_STORE_ID, mode).all();
      for (const row of candidates.results ?? []) {
        const v = await verifyOrder(env, row);
        if (v.ok && v.orderId === providerOrder) { order = row; break; }
      }
      if (!order) return jsonReply({ ok: true, unknown_order: true });
    }
    if (!order) return jsonReply({ ok: true, unknown_order: true });
    if (reference && reference !== order.merchant_reference) return jsonReply({ ok: true, ignored: "reference_mismatch" });
    if (projectMeta && projectMeta !== String(env.SHIPSITE_PROJECT_ID ?? "")) return jsonReply({ ok: true, ignored: "project_mismatch" });
    if (email) {
      const buyer = order.user_id ? await db.prepare("SELECT email FROM users WHERE id = ?1").bind(order.user_id).first() : null;
      if (buyer && String(buyer.email).toLowerCase() !== email.toLowerCase()) return jsonReply({ ok: true, ignored: "buyer_mismatch" });
    }
    const refunded = /refund/i.test(kind);
    if (refunded) {
      // A refund names its own ticket: retries of one refund are one event.
      const seen = await db.prepare("INSERT INTO pay_events (id, store_id, mode, provider_order, kind) VALUES (?1, ?2, ?3, ?4, ?5) ON CONFLICT(id) DO NOTHING").bind(`ev-${order.id}-refund-${refundId || "refund"}`, env.WAFFO_STORE_ID, mode, providerOrder || order.provider_session, "refund").run();
      if (!seen.meta.changes) return jsonReply({ ok: true, duplicate: true });
      await refundOrder(db, order);
      return jsonReply({ ok: true, refunded: true });
    }
    // Settle the payment first: a delivery that fails verification consumes no
    // dedupe slot, so Waffo's retry of the same purchase is processed when the
    // order does verify. The pending -> granted move stays the idempotence lock.
    const v = await verifyOrder(env, order);
    if (!v.ok) return jsonReply({ ok: true, unverified: v.reason });
    // Dedupe retries by provider order and event kind.
    const seen = await db.prepare("INSERT INTO pay_events (id, store_id, mode, provider_order, kind) VALUES (?1, ?2, ?3, ?4, ?5) ON CONFLICT(id) DO NOTHING").bind(`ev-${order.id}-purchase`, env.WAFFO_STORE_ID, mode, providerOrder || order.provider_session, "purchase").run();
    if (!seen.meta.changes) return jsonReply({ ok: true, duplicate: true });
    await grantOrder(db, order);
    return jsonReply({ ok: true, granted: true });
  }

  return jsonReply({ error: "not_found" }, 404);
}
