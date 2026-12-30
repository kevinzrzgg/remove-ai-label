"use client";

import { useEffect, useState } from "react";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { FaqBlock } from "@/components/site/FaqBlock";
import { uiStringsFor } from "@/lib/ui-strings";
import { mdInline } from "@/lib/md-inline";
import type { PageContent, PageSection } from "@/lib/content";
import type { SiteConfig } from "@/lib/site-config";

/** Pricing. This first release launches free-first: the four plans display
 * their real prices (monthly and yearly both, Plus's $1 first month) with a
 * "Coming soon" mark where a buy button would sit — no checkout control,
 * because no payment products are registered yet. */
export function PricingPage({
  content,
  config,
}: {
  content: PageContent;
  config: SiteConfig;
}) {
  const t = uiStringsFor(config.language);
  const [yearly, setYearly] = useState(false);
  const [payNote, setPayNote] = useState<string | null>(null);
  // checkout unbundling lands back here as /pricing/?payment=<code>
  useEffect(() => {
    const code = new URLSearchParams(window.location.search).get("payment");
    if (!code) return;
    setPayNote(code === "cancelled" ? t.planPayCancelled : t.planPayUnavailable);
  }, [t]);
  const plans = content.sections.find((s) => s.id === "plans");
  const compare = content.sections.find((s) => s.id === "comparison");
  const faqSection = content.sections.find((s) => s.id === "faq");
  const ctas = content.ctas;

  const plus = plans?.items?.find((p) => p.title.startsWith("Plus"));
  const pro = plans?.items?.find((p) => p.title.startsWith("Pro"));

  return (
    <>
      <SiteHeader config={config} currentPath="/pricing/" />
      <main id="main" className="wrap page">
        <header className="doc-head">
          <h1>{content.h1}</h1>
          <p className="intro">{mdInline(content.heroText)}</p>
        </header>
        {payNote ? (
          <p className="form-status" role="status">
            {payNote}
          </p>
        ) : null}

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
              <div className="plan-head">
                <h3>Free</h3>
                <div className="plan-price">
                  <span className="price-big">$0</span>
                </div>
              </div>
              <div className="plan-body">
                {plans?.items?.find((p) => p.title.startsWith("Free"))
                  ? mdInline(plans.items.find((p) => p.title.startsWith("Free"))!.body)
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
              <div className="plan-head">
                <h3>Plus</h3>
                {yearly ? (
                <div className="plan-price">
                  <span className="price-big">$3.25</span>
                  <span className="price-unit">{t.planPerMonth}</span>
                </div>
              ) : (
                <div className="plan-price">
                  <span className="price-big">$1</span>
                  <s className="price-was">$4</s>
                </div>
              )}
              </div>
              <div className="plan-terms">
                {yearly ? (
                  <>
                    {t.planPlusYearly}
                    {" · "}
                    {t.planPlusYearlyTerms}
                  </>
                ) : (
                  t.planIntroPlus
                )}
              </div>
              <div className="plan-body">
                {plus ? mdInline(plus.body) : null}
              </div>
              {/* Plans are not buyable in this first release: the mark says so
                  where the button would sit; monthly and yearly prices both
                  still display through the toggle. */}
              <div className="plan-cta">
                <span className="plan-soon-mark">{t.planComingSoon}</span>
              </div>
            </article>

            <article className="plan">
              <div className="plan-head">
                <h3>Pro</h3>
                {yearly ? (
                <div className="plan-price">
                  <span className="price-big">$7.42</span>
                  <span className="price-unit">{t.planPerMonth}</span>
                </div>
              ) : (
                <div className="plan-price">
                  <span className="price-big">$9</span>
                  <span className="price-unit">{t.planPerMonth}</span>
                </div>
              )}
              </div>
              <div className="plan-terms">
                {yearly ? (
                  <>
                    {t.planProYearly}
                    {" · "}
                    {t.planProYearlyTerms}
                  </>
                ) : null}
              </div>
              <div className="plan-body">
                {pro ? mdInline(pro.body) : null}
              </div>
              <div className="plan-cta">
                <span className="plan-soon-mark">{t.planComingSoon}</span>
              </div>
            </article>
          </div>

          <p className="plan-soon">{t.planSoon}</p>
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
            {(compare.table as { lastCheckedAt?: string }).lastCheckedAt ? (
              <p className="updated">
                Checked{" "}
                <time
                  dateTime={(compare.table as { lastCheckedAt?: string }).lastCheckedAt}
                >
                  {(compare.table as { lastCheckedAt?: string }).lastCheckedAt}
                </time>
                .
              </p>
            ) : null}
          </section>
        ) : null}

        <section id="faq" aria-labelledby="faq-h">
          <h2 id="faq-h">{faqSection?.title}</h2>
          {faqSection?.body ? (
            <p className="section-body">{mdInline(faqSection.body)}</p>
          ) : null}
          <FaqBlock faq={content.faq} />
        </section>

        {ctas.length ? (
          <div className="actions">
            {ctas.map((cta) => (
              <a
                key={cta.label}
                className={cta.primary === false ? "link" : "btn pri"}
                href={cta.href}
                data-shipsite-checkout={cta.action === "checkout" ? "true" : undefined}
                data-product={cta.action === "checkout" ? cta.product : undefined}
                data-shipsite-cta={cta.action === "checkout" ? "true" : undefined}
                data-shipsite-moment={cta.action === "checkout" ? "page" : undefined}
                data-shipsite-offer={cta.action === "checkout" ? cta.product : undefined}
                rel={cta.action === "checkout" ? "nofollow" : undefined}
              >
                {cta.label}
              </a>
            ))}
          </div>
        ) : null}
      </main>
      <SiteFooter config={config} />
    </>
  );
}
