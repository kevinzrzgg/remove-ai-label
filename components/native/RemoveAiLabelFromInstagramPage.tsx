import type { Route, SiteConfig } from "@/lib/site-config";
import type { PageContent, PageSection } from "@/lib/content";
import type { UiStrings } from "@/lib/ui-strings";
import { uiStringsFor } from "@/lib/ui-strings";
import { mdInline } from "@/lib/md-inline";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { FaqBlock } from "@/components/site/FaqBlock";
import { DataTable } from "@/components/site/DataTable";

type Props = { route: Route; content: PageContent; config: SiteConfig };

/** Guide page. The tool itself stays on the home page — this page links into
 * it by name and never carries it again. Approved composition: nav, hero
 * (h1 + lead + the two ways into the tool), the why-labeled prose with the
 * code-drawn report diagram beside it and the evidence table under it, the
 * numbered steps with the posting photo, the after-posting prose, FAQ. */

function ReportDiagram({ strings: t }: { strings: UiStrings }) {
  return (
    <figure className="receipt report-diagram" data-shipsite-sample>
      <div className="diagram-title">{t.diagramTitle}</div>
      <p>
        <s>{t.diagramRemovedC2pa}</s>
      </p>
      <p>
        <s>{t.diagramRemovedXmp}</s>
      </p>
      <p>
        <s>{t.diagramRemovedExif}</s>
      </p>
      <p className="kept">{t.diagramKept}</p>
      <p className="kept">{t.diagramKept2}</p>
      <figcaption>{t.diagramCaption}</figcaption>
    </figure>
  );
}

function DocItems({ section }: { section: PageSection }) {
  if (!section.items?.length) return null;
  return (
    <ul className="doc-items">
      {section.items.map((it) => (
        <li key={it.title}>
          <h3>{it.title}</h3>
          <p>{mdInline(it.body)}</p>
        </li>
      ))}
    </ul>
  );
}

export function RemoveAiLabelFromInstagramPage({
  route,
  content,
  config,
}: Props) {
  const t = uiStringsFor(config.language);
  const byId = (id: string): PageSection | undefined =>
    content.sections.find((s) => s.id === id);
  const why = byId("why-labeled");
  const steps = byId("steps");
  const after = byId("after-posting");
  const faqSection = byId("faq");
  const primary = content.ctas[0];
  const secondary = content.ctas[1];

  return (
    <>
      <SiteHeader config={config} currentPath={route.path} />
      <main id="main" className="wrap page">
        <header className="doc-head">
          <h1>{content.h1}</h1>
          <p className="intro">{mdInline(content.heroText)}</p>
          <div className="actions">
            {primary ? (
              <a className="btn pri" href={primary.href}>
                {primary.label}
              </a>
            ) : null}
            {secondary ? (
              <a className="link" href={secondary.href}>
                {secondary.label}
              </a>
            ) : null}
          </div>
        </header>

        {why ? (
          <section id={why.id} aria-labelledby={`${why.id}-h`}>
            <h2 id={`${why.id}-h`}>{why.title}</h2>
            <div className="page-row">
              <div>
                <p className="section-body">{mdInline(why.body ?? "")}</p>
                <DocItems section={why} />
              </div>
              <ReportDiagram strings={t} />
            </div>
            {why.table ? <DataTable table={why.table} strings={t} /> : null}
          </section>
        ) : null}

        {steps ? (
          <section id={steps.id} aria-labelledby={`${steps.id}-h`}>
            <h2 id={`${steps.id}-h`}>{steps.title}</h2>
            <p className="section-body">{mdInline(steps.body ?? "")}</p>
            <div className="steps-and-photo">
              <ol className="steps">
                {steps.steps?.map((st, i) => (
                  <li key={st.title}>
                    <b className="stepnum" aria-hidden="true">
                      {i + 1}
                    </b>
                    <div>
                      <h3>{st.title}</h3>
                      <p>{mdInline(st.body)}</p>
                    </div>
                  </li>
                ))}
              </ol>
              {steps.image ? (
                <figure className="photo">
                  <img
                    src={steps.image.src}
                    alt={steps.image.alt}
                    loading="lazy"
                  />
                  <figcaption>
                    <a href={steps.image.sourceUrl}>{steps.image.credit}</a>
                  </figcaption>
                </figure>
              ) : null}
            </div>
          </section>
        ) : null}

        {after ? (
          <section id={after.id} aria-labelledby={`${after.id}-h`}>
            <h2 id={`${after.id}-h`}>{after.title}</h2>
            <p className="section-body">{mdInline(after.body ?? "")}</p>
            <DocItems section={after} />
          </section>
        ) : null}

        <FaqBlock faq={content.faq} title={faqSection?.title} />
      </main>
      <SiteFooter config={config} />
    </>
  );
}
