import type { Route, SiteConfig } from "@/lib/site-config";
import type { PageContent, PageSection } from "@/lib/content";
import { mdInline } from "@/lib/md-inline";
import { uiStringsFor } from "@/lib/ui-strings";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { FaqBlock } from "@/components/site/FaqBlock";
import { DataTable } from "@/components/site/DataTable";

type Props = { route: Route; content: PageContent; config: SiteConfig };

/** Guide page. The tool itself stays on the home page; the how-to-remove body
 * names it and the name links there. Approved composition: nav, hero (h1 +
 * lead + the way into the tool), the what-is-C2PA prose, the field table with
 * the struck-in-red treatment beside the where-it-lives prose, the numbered
 * how-to-remove steps, FAQ. */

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

/** Link the product name in a plain body once, the way the intro does.
 * Bodies that carry their own link markup render untouched. */
function withProductLink(body: string): React.ReactNode {
  if (body.includes("[")) return mdInline(body);
  const at = body.indexOf("Remove AI Label");
  if (at < 0) return mdInline(body);
  const rest = at + "Remove AI Label".length;
  return (
    <>
      {mdInline(body.slice(0, at))}
      <a href="/">Remove AI Label</a>
      {mdInline(body.slice(rest))}
    </>
  );
}

export function C2paMetadataRemoverPage({ route, content, config }: Props) {
  const byId = (id: string): PageSection | undefined =>
    content.sections.find((s) => s.id === id);
  const what = byId("what-is-c2pa");
  const where = byId("where-it-lives");
  const how = byId("how-to-remove");
  const faqSection = byId("faq");
  const t = uiStringsFor(config.language);
  const table = what?.table ?? where?.table;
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

        {what ? (
          <section id={what.id} aria-labelledby={`${what.id}-h`}>
            <h2 id={`${what.id}-h`}>{what.title}</h2>
            <p className="section-body">{mdInline(what.body ?? "")}</p>
            <DocItems section={what} />
          </section>
        ) : null}

        {where ? (
          <section id={where.id} aria-labelledby={`${where.id}-h`}>
            <h2 id={`${where.id}-h`}>{where.title}</h2>
            <div className="page-row">
              <div>
                <p className="section-body">{mdInline(where.body ?? "")}</p>
                <DocItems section={where} />
              </div>
            </div>
            {table ? <DataTable table={table} strings={t} /> : null}
          </section>
        ) : null}

        {how ? (
          <section id={how.id} aria-labelledby={`${how.id}-h`}>
            <h2 id={`${how.id}-h`}>{how.title}</h2>
            <p className="section-body">{withProductLink(how.body ?? "")}</p>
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

        <FaqBlock faq={content.faq} title={faqSection?.title} />
      </main>
      <SiteFooter config={config} />
    </>
  );
}
