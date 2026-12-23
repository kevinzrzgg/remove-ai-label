import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { ContactForm } from "@/components/site/ContactForm";
import { uiStringsFor } from "@/lib/ui-strings";
import { mdInline } from "@/lib/md-inline";
import type { PageContent } from "@/lib/content";
import type { SiteConfig } from "@/lib/site-config";

export function ContactPage({
  content,
  config,
}: {
  content: PageContent;
  config: SiteConfig;
}) {
  const t = uiStringsFor(config.language);
  const cta = content.ctas[0];
  return (
    <>
      <SiteHeader config={config} currentPath="/contact/" />
      <main id="main" className="wrap page">
        <header className="doc-head">
          <h1>{content.h1}</h1>
          <p className="intro">{mdInline(content.heroText)}</p>
        </header>

        <section id="write-to-us" aria-labelledby="write-to-us-h" className="contact-block">
          <h2 id="write-to-us-h">{t.contactEmailLabel}</h2>
          <ContactForm strings={t} />
          <p className="contact-email">
            {t.emailPrefer}{" "}
            <a href={`mailto:${t.contactEmailValue}`}>{t.contactEmailValue}</a>
          </p>
        </section>

        {content.sections.map((s) => (
          <section key={s.id} id={s.id} aria-labelledby={`${s.id}-h`}>
            <h2 id={`${s.id}-h`}>{s.title}</h2>
            {s.body ? <p className="section-body">{mdInline(s.body)}</p> : null}
            {s.items ? (
              <ul className="doc-items">
                {s.items.map((it) => (
                  <li key={it.title}>
                    <h3>{it.title}</h3>
                    <p>{mdInline(it.body)}</p>
                  </li>
                ))}
              </ul>
            ) : null}
          </section>
        ))}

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
