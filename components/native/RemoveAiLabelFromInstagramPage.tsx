import { CleanMetadataTool } from "./CleanMetadataTool";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { FaqBlock } from "@/components/site/FaqBlock";
import { uiStringsFor } from "@/lib/ui-strings";
import { mdInline } from "@/lib/md-inline";
import { cleanFile, scanAIFields } from "@/lib/meta-clean";
import { buildSampleJpeg } from "@/lib/meta-samples";
import type { PageContent, PageSection } from "@/lib/content";
import type { SiteConfig } from "@/lib/site-config";

// The example below is computed by the very code the tool runs, at build time:
// the same built-in JPEG sample the cleaner's "try the sample" button feeds in,
// through the same cleanFile engine, so the panes can never drift from the
// tool's real output.
const SAMPLE_CLEAN = cleanFile(buildSampleJpeg(), "jpg");
const SAMPLE_RESCAN = SAMPLE_CLEAN.bytes
  ? scanAIFields(SAMPLE_CLEAN.bytes, "jpg")
  : [];

const lineFor = (f: { name: string; detail?: string }) =>
  f.detail ? `${f.name} — ${f.detail}` : f.name;

const SAMPLE_BEFORE_LINES: string[] = SAMPLE_CLEAN.found.map(lineFor);
const SAMPLE_AFTER_LINES: string[] =
  SAMPLE_RESCAN.length === 0
    ? ["AI label fields — none found in the re-scan"]
    : SAMPLE_RESCAN.map(lineFor);
SAMPLE_AFTER_LINES.push("Image data — byte-for-byte identical");

/** /remove-ai-label-from-instagram/ — the Instagram variant of the guide
 * family. Same header, footer, type and section components as the C2PA guide;
 * the approved copy renders in its own order. The cleaner sits directly under
 * the h1 and owns the first screen; the one-line hint renders under the tool,
 * before/after sample report, the FAQ and the closing hand-off follow below. */
export function RemoveAiLabelFromInstagramPage({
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
    (r) => r.path === "/remove-ai-label-from-instagram/",
  )?.lastModified;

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

  const stepsSection = (s: PageSection) => (
    <section key={s.id} id={s.id} aria-labelledby={`${s.id}-h`}>
      <h2 id={`${s.id}-h`}>{s.title}</h2>
      {s.body ? <p className="section-body">{mdInline(s.body)}</p> : null}
      {s.items ? (
        <ol className="steps">
          {s.items.map((step, i) => (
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

  const scanSection = (s: PageSection) => (
    <section key={s.id} id={s.id} aria-labelledby={`${s.id}-h`}>
      <h2 id={`${s.id}-h`}>{s.title}</h2>
      {s.body ? <p className="section-body">{mdInline(s.body)}</p> : null}
      {s.items ? (
        <figure className="cards scan-pair">
          {s.items.map((item, i) => (
            <div
              key={item.title}
              className={i === 0 ? "scan-pane before" : "scan-pane after"}
            >
              <h3>{item.title}</h3>
              <p>{mdInline(item.body)}</p>
              <ul className="scan-lines" aria-label="Scan report lines">
                {(i === 0 ? SAMPLE_BEFORE_LINES : SAMPLE_AFTER_LINES).map(
                  (line) => (
                    <li key={line}>{line}</li>
                  ),
                )}
              </ul>
            </div>
          ))}
          <figcaption>
            The cleaner's own scan report for the built-in JPEG sample, before
            and after Remove — {mdInline("[run it in the tool above](#tool)")}.
          </figcaption>
        </figure>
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
    switch (s.id) {
      case "clean":
        return stepsSection(s);
      case "before-after-scan":
        return scanSection(s);
      case "why-instagram-adds-the-label":
      case "phone-formats":
        return cardsSection(s);
      default:
        return genericSection(s);
    }
  };

  return (
    <>
      <SiteHeader config={config} currentPath="/remove-ai-label-from-instagram/" />
      <main id="main" className="wrap page">
        <header className="doc-head">
          <h1>{content.h1}</h1>
          {updated ? (
            <p className="doc-updated">Last updated {updated}</p>
          ) : null}
        </header>

        <CleanMetadataTool strings={t} />

        <p className="intro">{mdInline(content.heroText)}</p>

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
