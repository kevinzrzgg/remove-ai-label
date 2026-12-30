import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { VideoCleanerTool } from "./VideoCleanerTool";
import { FaqBlock } from "@/components/site/FaqBlock";
import { uiStringsFor } from "@/lib/ui-strings";
import { mdInline } from "@/lib/md-inline";
import type { PageContent } from "@/lib/content";
import type { SiteConfig } from "@/lib/site-config";

/** /remove-ai-label-from-video/ — the video tool first, then the page's
 * sections in the approved order, ending on one link back to the tool. */
export function RemoveAiLabelFromVideoPage({
  content,
  config,
}: {
  content: PageContent;
  config: SiteConfig;
}) {
  const t = uiStringsFor(config.language);
  const cta = content.ctas.find((c) => c.primary !== false) ?? content.ctas[0];
  const start = content.sections.find((s) => s.id === "start");

  return (
    <>
      <SiteHeader config={config} currentPath="/remove-ai-label-from-video/" />
      <main id="main" className="wrap page">
        <div className="hero-tool">
          <h1 className="tool-title">{content.h1}</h1>
          <VideoCleanerTool strings={t} />
          <p className="intro">{mdInline(content.heroText)}</p>
        </div>

        {content.sections
          .filter((s) => s.id !== "start")
          .map((s) => {
            if (s.steps?.length) {
              return (
                <section key={s.id} aria-labelledby={s.id}>
                  <h2 id={s.id}>{s.title}</h2>
                  {s.body ? <p className="section-body">{mdInline(s.body)}</p> : null}
                  <ol className="steps plain">
                    {s.steps.map((st, i) => (
                      <li key={st.title}>
                        <b className="stepnum">{i + 1}.</b>
                        <div>
                          <b>{st.title}</b>
                          <p>{mdInline(st.body)}</p>
                        </div>
                      </li>
                    ))}
                  </ol>
                </section>
              );
            }
            if (s.items?.length) {
              return (
                <section key={s.id} aria-labelledby={s.id}>
                  <h2 id={s.id}>{s.title}</h2>
                  {s.body ? <p className="section-body">{mdInline(s.body)}</p> : null}
                  <div className="cards">
                    {s.items.map((it) => (
                      <div key={it.title} className="card">
                        <h3>{it.title}</h3>
                        <p>{mdInline(it.body)}</p>
                      </div>
                    ))}
                  </div>
                </section>
              );
            }
            return (
              <section key={s.id} aria-labelledby={s.id}>
                <h2 id={s.id}>{s.title}</h2>
                {s.body ? <p className="section-body">{mdInline(s.body)}</p> : null}
              </section>
            );
          })}

        <FaqBlock faq={content.faq} title={t.faqTitle} />

        {start ? (
          <div className="actions" id={start.id}>
            <h2>{start.title}</h2>
            {start.body ? <p className="section-body">{mdInline(start.body)}</p> : null}
            {cta ? (
              <p className="actions-links">
                <a className="link" href="#tool">
                  {cta.label}
                </a>
              </p>
            ) : null}
          </div>
        ) : null}
      </main>
      <SiteFooter config={config} />
    </>
  );
}
