"use client";

import { useState } from "react";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { FaqBlock } from "@/components/site/FaqBlock";
import { uiStringsFor } from "@/lib/ui-strings";
import { mdInline } from "@/lib/md-inline";
import type { PageContent, PageSection } from "@/lib/content";
import type { SiteConfig } from "@/lib/site-config";

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

/** "2026-12-23" → "23 December 2026", with no Date API so the server and the
 * client render the same string. */
function formatDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
}

/** Pricing. Sales are paused this launch (publicSalesAllowed false in the
 * site's config), so the page shows the plans and prices as information and
 * renders no checkout control at all; the one action is the free tool. */
export function PricingPage({
  content,
  config,
}: {
  content: PageContent;
  config: SiteConfig;
}) {
  const t = uiStringsFor(config.language);
  // The strategy commits show_last_updated: state when the prices were last
  // reviewed, the same date the sitemap carries for this route.
  const updated = config.routes.find((route) => route.path === "/pricing/")?.lastModified;
  const [yearly, setYearly] = useState(false);
  const plans = content.sections.find((s) => s.id === "plans");
  const compare = content.sections.find((s) => s.id === "comparison");
  const faqSection = content.sections.find((s) => s.id === "faq");
  const cta = content.ctas[0];

  const pro = plans?.items?.find((p) => p.title.startsWith("Pro"));
  const studio = plans?.items?.find((p) => p.title === "Studio");
  const pack = plans?.items?.find((p) => p.title === "100 Files");

  return (
    <>
      <SiteHeader config={config} currentPath="/pricing/" />
      <main id="main" className="wrap page">
        <header className="doc-head">
          <h1>{content.h1}</h1>
          <p className="intro">{mdInline(content.heroText)}</p>
          {updated ? (
            <p className="doc-updated">
              Last updated <time dateTime={updated}>{formatDate(updated)}</time>
            </p>
          ) : null}
        </header>

        <section id="plans" aria-labelledby="plans-h">
          <h2 id="plans-h">{plans?.title}</h2>
          {plans?.body ? <p className="section-body">{mdInline(plans.body)}</p> : null}
          <p className="plan-soon">{t.planSoon}</p>

          <div
            className="toggle-row"
            role="group"
            aria-label={t.planBillingToggle}
          >
            <button
              type="button"
              className="toggle-btn"
              aria-pressed={!yearly}
              onClick={() => setYearly(false)}
            >
              {t.pricingMonthly}
            </button>
            <button
              type="button"
              className="toggle-btn"
              aria-pressed={yearly}
              onClick={() => setYearly(true)}
            >
              {t.pricingYearly}
            </button>
          </div>

          <div className="plans-grid">
            <article className="plan">
              <h3>Free</h3>
              <div className="plan-price">
                <span className="price-big">$0</span>
              </div>
              <div className="plan-body">
                {plans?.items?.find((p) => p.title === "Free")
                  ? mdInline(plans.items.find((p) => p.title === "Free")!.body)
                  : null}
              </div>
              <div className="plan-cta">
                <a className="btn pri" href="/">
                  {t.planFreeCta}
                </a>
              </div>
            </article>

            <article className="plan recommended">
              <span className="plan-badge">{t.planRecommended}</span>
              <h3>Pro</h3>
              {yearly ? (
                <div className="plan-price">
                  <span className="price-big">$5.83</span>
                  <span className="price-unit">{t.planPerMonth}</span>
                </div>
              ) : (
                <div className="plan-price">
                  <span className="price-big">$7</span>
                  <span className="price-unit">{t.planPerMonth}</span>
                </div>
              )}
              <div className="plan-terms">
                {yearly ? (
                  <>
                    {t.planProYearly}
                    {" · "}
                    {t.planProYearlyTerms}
                  </>
                ) : (
                  t.planIntroPro
                )}
              </div>
              <div className="plan-body">{pro ? mdInline(pro.body) : null}</div>
            </article>

            <article className="plan">
              <h3>Studio</h3>
              {yearly ? (
                <div className="plan-price">
                  <span className="price-big">$11.67</span>
                  <span className="price-unit">{t.planPerMonth}</span>
                </div>
              ) : (
                <div className="plan-price">
                  <span className="price-big">$14</span>
                  <span className="price-unit">{t.planPerMonth}</span>
                </div>
              )}
              <div className="plan-terms">
                {yearly ? (
                  <>
                    {t.planStudioYearly}
                    {" · "}
                    {t.planStudioYearlyTerms}
                  </>
                ) : null}
              </div>
              <div className="plan-body">
                {studio ? mdInline(studio.body) : null}
              </div>
            </article>
          </div>

          {pack ? (
            <article className="plan plan-pack">
              <h3>{pack.title}</h3>
              <div className="plan-price">
                <span className="price-big">$5</span>
                <span className="price-unit">{t.planOnce}</span>
              </div>
              <div className="plan-body">{mdInline(pack.body)}</div>
            </article>
          ) : null}
        </section>

        {compare?.table ? (
          <section id="comparison" aria-labelledby="comparison-h">
            <h2 id="comparison-h">{compare.title}</h2>
            {compare.body ? (
              <p className="section-body">{mdInline(compare.body)}</p>
            ) : null}
            <div className="ss-scroll table-card">
              <table>
                <caption>{compare.table.caption}</caption>
                <thead>
                  <tr>
                    {compare.table.columns.map((c) => (
                      <th key={c} scope="col">
                        {c}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {compare.table.rows.map((row, i) => (
                    <tr key={i}>
                      {row.cells.map((cell, j) => (
                        <td key={j} data-label={compare.table!.columns[j]}>
                          {cell}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        ) : null}

        <section id="faq" aria-labelledby="faq-h">
          <h2 id="faq-h">{faqSection?.title}</h2>
          {faqSection?.body ? (
            <p className="section-body">{mdInline(faqSection.body)}</p>
          ) : null}
          <FaqBlock faq={content.faq} />
        </section>

        {cta ? (
          <div className="actions">
            <a className={cta.primary === false ? "link" : "btn pri"} href={cta.href}>
              {cta.label}
            </a>
          </div>
        ) : null}
      </main>
      <SiteFooter config={config} />
    </>
  );
}
