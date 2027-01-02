import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { FaqBlock } from "@/components/site/FaqBlock";
import { uiStringsFor } from "@/lib/ui-strings";
import { mdInline } from "@/lib/md-inline";
import type { PageContent, PageSection } from "@/lib/content";
import type { SiteConfig } from "@/lib/site-config";

// The approved copy for this guide stores its ordered how-to lists in each
// section's `steps` array — the sister guide's component reads the same shape
// from `items`. The shared PageSection type is read structurally here, so the
// JSON's steps render whatever the content carries and the component compiles
// under strict TypeScript either way.
type StepItem = { title: string; body: string };
type SectionWithSteps = PageSection & { steps?: StepItem[] };

const stepsOf = (s: PageSection): StepItem[] => {
  const withSteps = s as SectionWithSteps;
  return Array.isArray(withSteps.steps) ? withSteps.steps : [];
};

/** /remove-ai-label-from-instagram-post/ — the guide for the "how to remove
 * AI content label from Instagram post" wording, sibling of the
 * /remove-ai-label-from-instagram/ guide. Same header, footer, doc layout,
 * steps, cards and FAQ blocks as the sister page; the approved copy renders
 * in its own order. No embedded tool here: the page hands the visitor to the
 * home cleaner with the approved CTA — prominently under the intro, and again
 * in the closing section. */
export function RemoveAiLabelFromInstagramPostPage({
  content,
  config,
}: {
  content: PageContent;
  config: SiteConfig;
}) {
  const t = uiStringsFor(config.language);
  const cta = content.ctas[0];
  const ready = content.sections.find((s) => s.id === "ready");
  const updated = config.routes?.find(
    (r) => r.path === "/remove-ai-label-from-instagram-post/",
  )?.lastModified;

  const stepsSection = (s: PageSection) => {
    const steps = stepsOf(s);
    return (
      <section key={s.id} id={s.id} aria-labelledby={`${s.id}-h`}>
        <h2 id={`${s.id}-h`}>{s.title}</h2>
        {s.body ? <p className="section-body">{mdInline(s.body)}</p> : null}
        {steps.length ? (
          <ol className="steps">
            {steps.map((step, i) => (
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
    );
  };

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

  const genericSection = (s: PageSection) => (
    <section key={s.id} id={s.id} aria-labelledby={`${s.id}-h`}>
      <h2 id={`${s.id}-h`}>{s.title}</h2>
      {s.body ? <p className="section-body">{mdInline(s.body)}</p> : null}
      {s.items ? (
        <ul className="doc-items">
          {s.items.map((item) => (
            <li key={item.title}>
              <h3>{item.title}</h3>
              <p>{mdInline(item.body)}</p>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );

  const renderSection = (s: PageSection) => {
    if (stepsOf(s).length) return stepsSection(s);
    if (s.items?.length) return cardsSection(s);
    return genericSection(s);
  };

  return (
    <>
      <SiteHeader
        config={config}
        currentPath="/remove-ai-label-from-instagram-post/"
      />
      <main id="main" className="wrap page">
        <header className="doc-head">
          <h1>{content.h1}</h1>
          {updated ? (
            <p className="doc-updated">Last updated {updated}</p>
          ) : null}
        </header>

        <p className="intro">{mdInline(content.heroText)}</p>

        {cta ? (
          <div className="actions">
            <a className="btn pri cta-end" href={cta.href}>
              {cta.label}
            </a>
          </div>
        ) : null}

        {content.sections
          .filter((s) => s.id !== "ready")
          .map(renderSection)}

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
