import { CleanMetadataTool } from "./CleanMetadataTool";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { FaqBlock } from "@/components/site/FaqBlock";
import { uiStringsFor } from "@/lib/ui-strings";
import { mdInline } from "@/lib/md-inline";
import type { PageContent, PageSection } from "@/lib/content";
import type { SiteConfig } from "@/lib/site-config";

export function C2paMetadataRemoverPage({
  content,
  config,
}: {
  content: PageContent;
  config: SiteConfig;
}) {
  const t = uiStringsFor(config.language);
  const cta = content.ctas[0];

  const section = (id: string): PageSection | undefined =>
    content.sections.find((x) => x.id === id);
  const credentials = section("what-are-content-credentials");
  const removes = section("what-this-tool-removes");
  const steps = section("steps");
  const ready = section("ready");

  const cardsSection = (s: PageSection) => (
    <section key={s.id} id={s.id} aria-labelledby={`${s.id}-h`}>
      <h2 id={`${s.id}-h`}>{s.title}</h2>
      {s.body ? <p className="section-body">{mdInline(s.body)}</p> : null}
      {s.items ? (
        <div className="cards">
          {s.items.map((item) => (
            <div key={item.title}>
              <h3>{item.title}</h3>
              <p>{mdInline(item.body)}</p>
            </div>
          ))}
        </div>
      ) : null}
    </section>
  );

  return (
    <>
      <SiteHeader config={config} currentPath="/c2pa-metadata-remover/" />
      <main id="main" className="wrap page">
        <header className="doc-head">
          <h1>{content.h1}</h1>
        </header>

        <CleanMetadataTool strings={t} />

        <p className="intro">{mdInline(content.heroText)}</p>

        {credentials ? cardsSection(credentials) : null}

        {removes ? cardsSection(removes) : null}

        {steps ? (
          <section id={steps.id} aria-labelledby={`${steps.id}-h`}>
            <h2 id={`${steps.id}-h`}>{steps.title}</h2>
            {steps.body ? <p className="section-body">{mdInline(steps.body)}</p> : null}
            {steps.items ? (
              <ol className="steps">
                {steps.items.map((step, i) => (
                  <li key={step.title}>
                    <b className="stepnum" aria-hidden="true">
                      {i + 1}
                    </b>
                    <h3>{step.title}</h3>
                    <p>{mdInline(step.body)}</p>
                  </li>
                ))}
              </ol>
            ) : null}
          </section>
        ) : null}

        {content.sections
          .filter(
            (s) =>
              s.id !== credentials?.id &&
              s.id !== removes?.id &&
              s.id !== steps?.id &&
              s.id !== ready?.id,
          )
          .map((s) => (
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

        <FaqBlock faq={content.faq} title={t.faqTitle} />

        {ready ? (
          <section id={ready.id} aria-labelledby={`${ready.id}-h`}>
            <h2 id={`${ready.id}-h`}>{ready.title}</h2>
            <p className="section-body">{mdInline(ready.body)}</p>
            {cta ? (
              <div className="actions">
                <a className="btn pri cta-end" href={cta.href}>
                  {cta.label}
                </a>
              </div>
            ) : null}
          </section>
        ) : null}
      </main>
      <SiteFooter config={config} />
    </>
  );
}
