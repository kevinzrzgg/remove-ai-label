"use client";

import { useEffect } from "react";
import { siteConfig } from "@/lib/site-config";

type AnalyticsTags = {
  ga4?: string;
  gtm?: string;
  clarity?: string;
  cloudflare?: string;
  plausible?: { src?: string; domain?: string };
};

type DataLayer = unknown[];
type GtagFn = (...args: unknown[]) => void;
type ClarityFn = ((...args: unknown[]) => void) & { q?: unknown[] };

declare global {
  interface Window {
    dataLayer?: DataLayer;
    gtag?: GtagFn;
    clarity?: ClarityFn;
  }
}

/**
 * Loads the owner's analytics tags (lib/site-config.json `analyticsTags`,
 * kept current by Shipsite) on the production build only. Renders nothing:
 * the tags are appended to document.head in an effect, so a preview build
 * (NEXT_PUBLIC_BUILD_ENV != "production") ships and runs no tag at all.
 *
 * Each vendor's bootstrap is written as ordinary code here, never as script
 * text, so it runs from this module alone. Every address in this file is one
 * of the sanctioned measurement hosts the site's CSP allowlist (worker.mjs,
 * scripts/csp-script-hosts.mjs) already carries.
 */
export default function AnalyticsTags() {
  const isProduction = process.env.NEXT_PUBLIC_BUILD_ENV === "production";

  useEffect(() => {
    if (!isProduction) return;
    const tags = siteConfig.analyticsTags as AnalyticsTags | undefined;
    if (!tags) return;

    const added: HTMLScriptElement[] = [];
    const loadScript = (src: string, attributes?: Record<string, string>) => {
      // Working tags stay; never load the same tag twice.
      if (document.querySelector(`script[src="${src}"]`)) return;
      const script = document.createElement("script");
      script.src = src;
      script.async = true;
      for (const [name, value] of Object.entries(attributes ?? {})) {
        script.setAttribute(name, value);
      }
      document.head.appendChild(script);
      added.push(script);
    };

    // GA4: gtag.js bootstrap, then the loader for this measurement id.
    if (tags.ga4) {
      window.dataLayer = window.dataLayer || [];
      window.gtag = function gtag() {
        window.dataLayer!.push(arguments);
      };
      window.gtag("js", new Date());
      window.gtag("config", tags.ga4);
      loadScript(`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(tags.ga4)}`);
    }

    // Google Tag Manager: one container, data-layer initialised first.
    if (tags.gtm) {
      window.dataLayer = window.dataLayer || [];
      window.dataLayer.push({ "gtm.start": Date.now(), event: "gtm.js" });
      loadScript(`https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(tags.gtm)}`);
    }

    // Microsoft Clarity: the queue stub, then the tag loader.
    if (tags.clarity) {
      window.clarity =
        window.clarity ||
        function clarity() {
          window.clarity!.q = window.clarity!.q || [];
          window.clarity!.q.push(arguments);
        };
      window.clarity.q = window.clarity.q || [];
      loadScript(`https://www.clarity.ms/tag/${encodeURIComponent(tags.clarity)}`);
    }

    // Cloudflare Web Analytics: the beacon with its token attribute.
    if (tags.cloudflare) {
      loadScript("https://static.cloudflareinsights.com/beacon.min.js", {
        "data-cf-beacon": JSON.stringify({ token: tags.cloudflare }),
      });
    }

    // Plausible: the src comes from the config, never written here.
    if (tags.plausible?.src) {
      try {
        if (new URL(tags.plausible.src).protocol === "https:") {
          loadScript(
            tags.plausible.src,
            tags.plausible.domain ? { "data-domain": tags.plausible.domain } : undefined,
          );
        }
      } catch {
        // An invalid src is skipped, never guessed at.
      }
    }

    return () => {
      for (const script of added) script.remove();
    };
  }, [isProduction]);

  return null;
}
