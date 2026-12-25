import { Fragment } from "react";
import { CleanMetadataTool } from "./CleanMetadataTool";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { FaqBlock } from "@/components/site/FaqBlock";
import { uiStringsFor } from "@/lib/ui-strings";
import { mdInline } from "@/lib/md-inline";
import type { PageContent, PageSection } from "@/lib/content";
import type { SiteConfig } from "@/lib/site-config";

/** /remove-ai-label-from-facebook-post/ — the Facebook variant of the guide
 * family. Same header, footer, type and section components as the C2PA and
 * Instagram guides; the copy is the approved one, rendered in its own order.
 * The remover sits directly under the h1 (the intro says "the remover on this
 * page" and the cleaning section's body points to "the tool above"), so the
 * visitor reaches it before the walkthrough. */
export function RemoveAiLabelFromFacebookPostPage({
  content,
  config,
}: {
  content: PageContent;
  config: SiteConfig;
}) {
  const t = uiStringsFor(config.language);
  const ready = content.sections.find((s) => s.id === "ready");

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
      <SiteHeader config={config} currentPath="/remove-ai-label-from-facebook-post/" />
      <main id="main" className="wrap page">
        <header className="doc-head">
          <h1>{content.h1}</h1>
        </header>

        <CleanMetadataTool strings={t} />

        <p className="intro">{mdInline(content.heroText)}</p>

        {content.sections
          .filter((s) => s.id !== "ready" && s.id !== "fix-a-posted-photo")
          .map((s) => (
            <Fragment key={s.id}>{section(s)}</Fragment>
          ))}

        {(() => {
          const steps = content.sections.find((s) => s.id === "fix-a-posted-photo");
          return steps ? (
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
          ) : null;
        })()}

        <FaqBlock faq={content.faq} title={t.faqTitle} />

        {ready ? (
          <section id={ready.id} aria-labelledby={`${ready.id}-h`}>
            <h2 id={`${ready.id}-h`}>{ready.title}</h2>
            <p className="section-body">{mdInline(ready.body)}</p>
          </section>
        ) : null}
        <p className="section-body">
          Reading for a different platform?{" "}
          <a href="/remove-ai-label-from-instagram/">
            Remove the AI info label from an Instagram post
          </a>{" "}
          and{" "}
          <a href="/c2pa-metadata-remover/">what a C2PA metadata remover strips</a>{" "}
          cover the same cleaning job on this site's other guides.
        </p>
      </main>
      <SiteFooter config={config} />
    </>
  );
}
