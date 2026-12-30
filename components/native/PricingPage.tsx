"use client";

import { useState } from "react";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { FaqBlock } from "@/components/site/FaqBlock";
import { uiStringsFor } from "@/lib/ui-strings";
import { mdInline } from "@/lib/md-inline";
import type { PageContent, PageSection } from "@/lib/content";
import type { SiteConfig } from "@/lib/site-config";

/** Pricing. Each paid plan's call to action is a Waffo checkout link
 * (data-shipsite-checkout, data-product = the tier id); monthly and annual are
 * both always in the HTML. */
export function PricingPage({
  content,
  config,
}: {
  content: PageContent;
  config: SiteConfig;
}) {
  const t = uiStringsFor(config.language);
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
        </header>

        <section id="plans" aria-labelledby="plans-h">
          {/* The prose column sits centred in the container: nothing goes
              beside it on this page, so it never leaves an empty right half. */}
          <div className="plan-lede">
            <h2 id="plans-h">{plans?.title}</h2>
            {plans?.body ? <p className="section-body">{mdInline(plans.body)}</p> : null}
          </div>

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
                  <span className="price-big">$1</span>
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
              {/* Only the selected period's price and action show; the other
                  offer stays wired but hidden until the toggle selects it. */}
              <div className="plan-cta">
                <a hidden={yearly} className="btn pri" href="/api/pay/checkout?plan=pro" data-shipsite-checkout="true" data-product="pro" data-shipsite-cta={yearly ? undefined : "true"} rel="nofollow">
                  {t.planProCta}
                </a>
                <a hidden={!yearly} className="btn pri" href="/api/pay/checkout?plan=pro-annual" data-shipsite-checkout="true" data-product="pro-annual" data-shipsite-cta={yearly ? "true" : undefined} rel="nofollow">
                  {t.planProAnnualCta}
                </a>
              </div>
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
              <div className="plan-cta">
                <a hidden={yearly} className="btn pri" href="/api/pay/checkout?plan=studio" data-shipsite-checkout="true" data-product="studio" data-shipsite-cta={yearly ? undefined : "true"} rel="nofollow">
                  {t.planStudioCta}
                </a>
                <a hidden={!yearly} className="btn pri" href="/api/pay/checkout?plan=studio-annual" data-shipsite-checkout="true" data-product="studio-annual" data-shipsite-cta={yearly ? "true" : undefined} rel="nofollow">
                  {t.planStudioAnnualCta}
                </a>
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
              <div className="plan-cta">
                <a className="btn pri" href="/api/pay/checkout?plan=pack-100" data-shipsite-checkout="true" data-product="pack-100" data-shipsite-cta="true" rel="nofollow">
                  {t.planPackCta}
                </a>
              </div>
            </article>
          ) : null}
        </section>

        <p className="section-body">
          Already a subscriber? You can manage or cancel your plan from your
          account at any time:{" "}
          <a
            href="/api/pay/portal"
            data-shipsite-billing-portal="true"
            rel="nofollow"
          >
            Manage or cancel your subscription
          </a>
          . The plan keeps working until the end of the period you paid for.
        </p>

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
