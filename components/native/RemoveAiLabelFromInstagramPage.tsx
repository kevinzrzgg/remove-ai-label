import { Fragment } from "react";
import { CleanMetadataTool } from "./CleanMetadataTool";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { FaqBlock } from "@/components/site/FaqBlock";
import { uiStringsFor } from "@/lib/ui-strings";
import { mdInline } from "@/lib/md-inline";
import type { PageContent, PageSection } from "@/lib/content";
import type { SiteConfig } from "@/lib/site-config";

/** /remove-ai-label-from-instagram/ — the Instagram variant of the guide
 * family. Same header, footer, type and section components as the C2PA guide;
 * the copy is the approved one, rendered in its own order. The cleaner sits
 * directly under the "Clean the photo before posting" section, where both the
 * intro and that section's body point ("the cleaner below"). */
export function RemoveAiLabelFromInstagramPage({
  content,
  config,
}: {
  content: PageContent;
  config: SiteConfig;
}) {
  const t = uiStringsFor(config.language);
  const cta = content.ctas[0];

  const section = (s: PageSection) => (
    <section id={s.id} aria-labelledby={`${s.id}-h`}>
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
      <SiteHeader config={config} currentPath="/remove-ai-label-from-instagram/" />
      <main id="main" className="wrap page">
        <header className="doc-head">
          <h1>{content.h1}</h1>
        </header>

        <p className="intro">{mdInline(content.heroText)}</p>

        {content.sections
          .filter((s) => s.id !== "ready")
          .map((s) => (
          <Fragment key={s.id}>
            {section(s)}
            {s.id === "clean" ? <CleanMetadataTool strings={t} /> : null}
          </Fragment>
        ))}

        <FaqBlock faq={content.faq} title={t.faqTitle} />

        {(() => {
          const ready = content.sections.find((s) => s.id === "ready");
          return ready ? (
            <section id={ready.id} aria-labelledby={`${ready.id}-h`}>
              <h2 id={`${ready.id}-h`}>{ready.title}</h2>
              <p className="section-body">{mdInline(ready.body)}</p>
              <div className="actions">
                <a className="btn pri cta-end" href={cta.href}>
                  {cta.label}
                </a>
              </div>
            </section>
          ) : cta ? (
            <div className="actions">
              <a className="btn pri cta-end" href={cta.href}>
                {cta.label}
              </a>
            </div>
          ) : null;
        })()}
      </main>
      <SiteFooter config={config} />
    </>
  );
}
