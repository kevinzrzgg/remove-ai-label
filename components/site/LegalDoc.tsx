import type { ReactNode } from "react";

import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { uiStringsFor } from "@/lib/ui-strings";
import { mdInline } from "@/lib/md-inline";
import type { PageContent } from "@/lib/content";
import type { SiteConfig } from "@/lib/site-config";

/** The legal document shell the four policy pages share: one centred reading
 * column, the page's approved hero and call to action, then its sections in
 * the copy's order. Each policy page is its own component file; this is only
 * their common typography, because a legal document reads the same way
 * whichever policy it states. */
export function LegalDoc({
  path,
  content,
  config,
}: {
  path: string;
  content: PageContent;
  config: SiteConfig;
}) {
  const t = uiStringsFor(config.language);
  const cta = content.ctas[0];
  const sections: ReactNode[] = content.sections.map((s) => (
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
  ));

  return (
    <>
      <SiteHeader config={config} currentPath={path} />
      <main id="main" className="wrap page doc">
        <header className="doc-head">
          <h1>{content.h1}</h1>
          <p className="intro">{mdInline(content.heroText)}</p>
          {cta ? (
            <div className="actions">
              <a className={cta.primary === false ? "link" : "btn pri"} href={cta.href}>
                {cta.label}
              </a>
            </div>
          ) : null}
        </header>
        {sections}
      </main>
      <SiteFooter config={config} />
    </>
  );
}
