import type { Route, SiteConfig } from "@/lib/site-config";
import type { PageContent, PageSection } from "@/lib/content";
import { mdInline } from "@/lib/md-inline";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { FaqBlock } from "@/components/site/FaqBlock";

type Props = { route: Route; content: PageContent; config: SiteConfig };

/** Guide page. The tool itself stays on the home page; the steps link into it
 * by name. Approved composition: nav, hero (h1 + lead + the way into the
 * tool), why-the-label-shows prose, the numbered how-to-remove steps, the
 * limits prose, FAQ. */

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

export function RemoveAiLabelFromFacebookPostPage({
  route,
  content,
  config,
}: Props) {
  const byId = (id: string): PageSection | undefined =>
    content.sections.find((s) => s.id === id);
  const why = byId("why-the-label-shows");
  const how = byId("how-to-remove");
  const limits = byId("limits");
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
            <p className="section-body">{mdInline(why.body ?? "")}</p>
            <DocItems section={why} />
          </section>
        ) : null}

        {how ? (
          <section id={how.id} aria-labelledby={`${how.id}-h`}>
            <h2 id={`${how.id}-h`}>{how.title}</h2>
            <p className="section-body">{mdInline(how.body ?? "")}</p>
            {how.steps?.length ? (
              <ol className="steps">
                {how.steps.map((st, i) => (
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
            ) : null}
          </section>
        ) : null}

        {limits ? (
          <section id={limits.id} aria-labelledby={`${limits.id}-h`}>
            <h2 id={`${limits.id}-h`}>{limits.title}</h2>
            <p className="section-body">{mdInline(limits.body ?? "")}</p>
            <DocItems section={limits} />
          </section>
        ) : null}

        <FaqBlock faq={content.faq} title={faqSection?.title} />
      </main>
      <SiteFooter config={config} />
    </>
  );
}
