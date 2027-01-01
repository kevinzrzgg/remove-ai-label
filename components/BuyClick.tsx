"use client";

// First-party "clicked buy" only. Registered at module load, before the
// selling funnel's capture listener (imported later by SiteEvents) can
// preventDefault and leave the page. Plan id, billing period and label.

type ClickedBuyProps = {
  plan_id: string;
  label: string;
  billing_period?: string;
};

const PLAN = /^[a-z][a-z0-9_]{1,39}$/;
const PERIOD = /^[\x20-\x7e]{1,40}$/;

function recordClickedBuy(props: ClickedBuyProps): void {
  const body = JSON.stringify({
    name: "clicked_buy",
    path: location.pathname,
    props,
  });
  try {
    if (
      navigator.sendBeacon &&
      navigator.sendBeacon(
        "/api/_site/events",
        new Blob([body], { type: "application/json" }),
      )
    ) {
      return;
    }
  } catch {
    /* fall through */
  }
  try {
    void fetch("/api/_site/events", {
      method: "POST",
      body,
      keepalive: true,
      headers: { "content-type": "application/json" },
    });
  } catch {
    /* measurement must not block the buy */
  }
}

if (typeof document !== "undefined") {
  const w = window as Window & { __clickedBuy?: boolean };
  if (!w.__clickedBuy) {
    w.__clickedBuy = true;
    document.addEventListener(
      "click",
      (event) => {
        const target = event.target;
        if (!(target instanceof Element)) return;
        const control = target.closest("[data-shipsite-checkout]");
        if (!(control instanceof HTMLElement)) return;
        if (control.closest("[disabled], [aria-disabled='true']")) return;
        if (control.hidden) return;
        const plan = (control.getAttribute("data-product") || "").trim();
        if (!PLAN.test(plan)) return;
        const period = (control.getAttribute("data-billing-period") || "").trim();
        let label = (
          control.getAttribute("aria-label") ||
          control.textContent ||
          ""
        )
          .replace(/\s+/g, " ")
          .trim();
        if (label.length > 120) label = label.slice(0, 120);
        const props: ClickedBuyProps = { plan_id: plan, label: label || plan };
        if (PERIOD.test(period)) props.billing_period = period;
        recordClickedBuy(props);
      },
      true,
    );
  }
}

export function BuyClick(): null {
  return null;
}
