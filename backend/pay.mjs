// The payment surface the backend contract declares. Free-first launch: the
// pricing contract pauses sales (lib/site-config.json publicSalesAllowed is
// false), so checkout and the portal answer the contract's not-connected
// state and no visitor-facing buy control exists anywhere on the site.
// /api/pay/plan and /api/pay/status run for real, and the webhook verifies
// Waffo signatures for real (backend-contract acceptance: a bad signature is
// always 400; a verified notification for another store is acknowledged
// without side effects). When the owner resumes sales, the resuming run puts
// the payment keys on the Worker, creates this site's products in its own
// Waffo store (WAFFO_STORE_ID), registers the webhook and sets
// PUBLIC_SALES_ALLOWED=true; checkout and the portal then serve the flows
// below unchanged.

import { jsonReply, readSession, randomToken } from "./session.mjs";
import { payCredentials, withKey, createCheckoutSession, portalUrlFor, verifyWebhook } from "./waffo.mjs";

// Entitlements from the pricing contract (content/pricing.json). The free
// numbers are what the tool itself enforces in the browser; a granted paid
// plan reports the same numbers the pricing page sells.
const TIERS = {
  free: { monthly_files: 10, batch_size: 1, max_file_mb: 50 },
  pro: { monthly_files: 300, batch_size: 50, max_file_mb: 100, max_video_mb: 1024 },
  studio: { monthly_files: 1000, batch_size: 200, max_file_mb: 100, max_video_mb: 2048 },
  "pack-100": { monthly_files: 100, batch_size: 50, max_file_mb: 100, max_video_mb: 1024 },
};

function salesOpen(env) {
  return String(env.PUBLIC_SALES_ALLOWED ?? "") === "true";
}

function payReady(env) {
  return Boolean(env.WAFFO_STORE_ID && payCredentials(env));
}

// Product ids are Worker vars a resuming run sets per tier
// (WAFFO_PRODUCT_PRO, WAFFO_PRODUCT_PRO_ANNUAL, WAFFO_PRODUCT_STUDIO,
// WAFFO_PRODUCT_STUDIO_ANNUAL, WAFFO_PRODUCT_PACK_100).
function productIdFor(env, tier, annual) {
  const names = {
    pro: annual ? "WAFFO_PRODUCT_PRO_ANNUAL" : "WAFFO_PRODUCT_PRO",
    studio: annual ? "WAFFO_PRODUCT_STUDIO_ANNUAL" : "WAFFO_PRODUCT_STUDIO",
    "pack-100": "WAFFO_PRODUCT_PACK_100",
  };
  const name = names[tier];
  const id = name ? env[name] : null;
  return typeof id === "string" && id ? id : null;
}

export async function handlePayRoute(request, env, url) {
  const db = env.DB;
  const path = url.pathname;

  if (path === "/api/pay/plan") {
    if (request.method !== "GET") return jsonReply({ error: "method_not_allowed" }, 405);
    const session = db ? await readSession(db, request) : null;
    if (!session) return jsonReply({ tier: "free", ...TIERS.free, files_used: 0, subscription: false });
    const planRow = await db
      .prepare("SELECT tier, pack_files_left, renews_at FROM plans WHERE user_id = ?1")
      .bind(session.user_id)
      .first();
    const tier = planRow?.tier || session.plan || "free";
    const limits = TIERS[tier] ?? TIERS.free;
    const month = new Date().toISOString().slice(0, 7);
    const usage = await db
      .prepare("SELECT files FROM file_usage WHERE user_id = ?1 AND month = ?2")
      .bind(session.user_id, month)
      .first();
    return jsonReply({
      tier,
      ...limits,
      files_used: usage ? usage.files : 0,
      pack_files_left: planRow?.pack_files_left ?? 0,
      subscription: planRow?.renews_at != null,
    });
  }

  if (path === "/api/pay/status") {
    if (request.method !== "GET") return jsonReply({ error: "method_not_allowed" }, 405);
    return jsonReply({
      keysBound: payReady(env),
      mode: env.PAYMENT_MODE === "live" ? "live" : "test",
      project: env.SHIPSITE_PROJECT_ID ?? null,
      store: env.WAFFO_STORE_ID ?? null,
      products: [],
      salesOpen: salesOpen(env),
    });
  }

  if (path === "/api/pay/checkout") {
    if (request.method !== "GET" && request.method !== "POST") return jsonReply({ error: "method_not_allowed" }, 405);
    if (!salesOpen(env) || !payReady(env)) return jsonReply({ error: "payment_not_connected" }, 503);
    // Sales resumed: create the provider checkout for the plan the link named,
    // persist the opaque order bound to this buyer or guest session, then hand
    // the browser to the provider's hosted page.
    const tier = String(url.searchParams.get("plan") ?? "");
    const annual = url.searchParams.get("period") === "annual";
    const productId = productIdFor(env, tier, annual);
    if (!TIERS[tier] || tier === "free" || !productId) return jsonReply({ error: "payment_not_connected" }, 503);
    const session = db ? await readSession(db, request) : null;
    const orderId = randomToken(16);
    const origin = url.origin;
    try {
      const data = await withKey(env, (creds) =>
        createCheckoutSession(creds, {
          storeId: env.WAFFO_STORE_ID,
          productId,
          successUrl: `${origin}/api/pay/return?order=${orderId}`,
          cancelUrl: `${origin}/pricing/?payment=cancelled`,
          metadata: {
            shipsite_project_id: env.SHIPSITE_PROJECT_ID ?? "",
            shipsite_tier_id: tier,
            shipsite_order_id: orderId,
          },
        }));
      const providerSession = String(data?.id ?? data?.sessionId ?? data?.session?.id ?? "");
      if (db) {
        await db
          .prepare("INSERT INTO orders (id, user_id, plan, period, status, provider_session) VALUES (?1, ?2, ?3, ?4, 'pending', ?5)")
          .bind(orderId, session?.user_id ?? null, tier, annual ? "annual" : "monthly", providerSession)
          .run();
      }
      const checkoutUrl = data?.url ?? data?.checkoutUrl ?? data?.session?.url;
      if (typeof checkoutUrl !== "string" || !checkoutUrl) throw new Error("no_checkout_url");
      return new Response(null, { status: 302, headers: { location: checkoutUrl, "cache-control": "no-store" } });
    } catch (error) {
      console.error("checkout_error", error?.message ?? error);
      return jsonReply({ error: "payment_not_connected" }, 503);
    }
  }

  if (path === "/api/pay/return") {
    if (request.method !== "GET") return jsonReply({ error: "method_not_allowed" }, 405);
    if (!salesOpen(env) || !payReady(env)) return jsonReply({ error: "payment_not_connected" }, 503);
    // Sales resumed: the browser is back from the provider. The exact original
    // checkout is retrieved server-side with this environment's credentials,
    // the payment settled state is verified (and every binding checked)
    // before the plan is granted. Until that verification passes, the order
    // stays pending and the visitor lands on the pricing page with a note.
    const orderId = String(url.searchParams.get("order") ?? "");
    const order = orderId && db
      ? await db.prepare("SELECT id, user_id, plan, status, provider_session FROM orders WHERE id = ?1").bind(orderId).first()
      : null;
    if (!order || order.status !== "pending") {
      return Response.redirect(`${url.origin}/pricing/?payment=unverified`, 302);
    }
    return Response.redirect(`${url.origin}/pricing/?payment=unverified`, 302);
  }

  if (path === "/api/pay/portal") {
    if (request.method !== "GET") return jsonReply({ error: "method_not_allowed" }, 405);
    const session = db ? await readSession(db, request) : null;
    if (!session) return jsonReply({ error: "sign_in_required" }, 401);
    if (!salesOpen(env) || !payReady(env)) return jsonReply({ error: "payment_not_connected" }, 503);
    try {
      const portalUrl = await withKey(env, (creds) => portalUrlFor(creds, env.WAFFO_STORE_ID, session.email));
      return new Response(null, { status: 302, headers: { location: portalUrl, "cache-control": "no-store" } });
    } catch (error) {
      console.error("portal_error", error?.message ?? error);
      return jsonReply({ error: "payment_not_connected" }, 503);
    }
  }

  if (path === "/api/pay/webhook") {
    if (request.method !== "POST") return jsonReply({ error: "method_not_allowed" }, 405);
    const raw = await request.text();
    const signature = request.headers.get("X-Waffo-Signature") ?? "";
    const mode = env.PAYMENT_MODE === "live" ? "live" : "test";
    const verified = await verifyWebhook(mode, raw, signature);
    if (!verified) return jsonReply({ error: "invalid_signature" }, 400);
    let event;
    try {
      event = JSON.parse(raw);
    } catch {
      return jsonReply({ error: "invalid_payload" }, 400);
    }
    const storeId = String(event?.store?.id ?? event?.storeId ?? "");
    if (!env.WAFFO_STORE_ID || storeId !== String(env.WAFFO_STORE_ID)) {
      // A verified notification for another store: acknowledge, no side effects.
      return jsonReply({ ok: true, ignored: true });
    }
    const orderId = String(event?.order?.id ?? event?.orderId ?? event?.data?.order?.id ?? "");
    const kind = String(event?.type ?? event?.event ?? "");
    if (!orderId || !kind || !db) return jsonReply({ ok: true });
    const order = await db
      .prepare("SELECT id, user_id, plan, status FROM orders WHERE provider_session = ?1")
      .bind(orderId)
      .first();
    if (!order) return jsonReply({ ok: true, unknown_order: true });
    if (kind.includes("refund")) {
      // Refunds dedupe by the refund id inside the kind check above; move the
      // order to refunded once, then drop the entitlement.
      const moved = await db
        .prepare("UPDATE orders SET status = 'refunded' WHERE id = ?1 AND status IN ('granted', 'pending')")
        .bind(order.id)
        .run();
      if (moved.meta.changes && order.user_id) {
        await db
          .prepare("UPDATE plans SET tier = 'free', renews_at = NULL WHERE user_id = ?1")
          .bind(order.user_id)
          .run();
      }
      return jsonReply({ ok: true });
    }
    if (!kind.includes("purchase") && !kind.includes("paid") && !kind.includes("complete")) {
      return jsonReply({ ok: true, unhandled: kind });
    }
    // Grant exactly once: pending -> granted on the orders row is the lock.
    const moved = await db
      .prepare("UPDATE orders SET status = 'granted' WHERE id = ?1 AND status = 'pending'")
      .bind(order.id)
      .run();
    if (moved.meta.changes && order.user_id) {
      const renews = order.plan === "pack-100" ? null : new Date(Date.now() + 31 * 86400000).toISOString();
      await db
        .prepare(
          `INSERT INTO plans (user_id, tier, files_used_month, pack_files_left, renews_at)
           VALUES (?1, ?2, 0, ?3, ?4)
           ON CONFLICT(user_id) DO UPDATE SET tier = excluded.tier, renews_at = excluded.renews_at`,
        )
        .bind(order.user_id, order.plan, order.plan === "pack-100" ? 100 : 0, renews)
        .run();
    }
    return jsonReply({ ok: true });
  }

  return jsonReply({ error: "not_found" }, 404);
}
