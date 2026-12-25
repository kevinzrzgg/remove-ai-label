import { CleanMetadataTool } from "./CleanMetadataTool";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { FaqBlock } from "@/components/site/FaqBlock";
import { uiStringsFor } from "@/lib/ui-strings";
import { mdInline } from "@/lib/md-inline";
import type { PageContent, PageSection } from "@/lib/content";
import type { SiteConfig } from "@/lib/site-config";

export function HomePage({ content, config }: { content: PageContent; config: SiteConfig }) {
  const t = uiStringsFor(config.language);

  const section = (id: string): PageSection | undefined =>
    content.sections.find((x) => x.id === id);
  const how = section("how-it-works");
  const wgr = section("what-gets-removed");
  const limits = section("limits");
  const ready = section("ready");
  const aiTag = wgr?.items?.find((item) => item.title === "AI source tag");

  return (
    <>
      <SiteHeader config={config} currentPath="/" />
      <main id="main" className="wrap page">
        <h1 className="tool-title">{content.h1}</h1>
        <section className="hero-tool">
          <CleanMetadataTool strings={t} />
          <p className="intro">{mdInline(content.heroText)}</p>
        </section>

        {how ? (
          <section id={how.id} aria-labelledby={`${how.id}-h`}>
            <h2 id={`${how.id}-h`}>{how.title}</h2>
            <p className="section-body">{mdInline(how.body)}</p>
            <ol className="steps">
              {(how.steps ?? []).map((step, i) => (
                <li key={step.title}>
                  <b className="stepnum" aria-hidden="true">
                    {i + 1}
                  </b>
                  <h3>{step.title}</h3>
                  <p>{mdInline(step.body)}</p>
                </li>
              ))}
            </ol>
            <figure className="photo">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/images/phone-photo-hands.jpg"
                alt="Hands editing a photo on a phone before posting it"
                loading="lazy"
                width={1200}
                height={800}
              />
              <figcaption>
                The moment this tool is for: a phone photo getting ready for the feed. Photo: alleksana via Pexels.
              </figcaption>
            </figure>
          </section>
        ) : null}

        {wgr ? (
          <section id={wgr.id} aria-labelledby={`${wgr.id}-h`}>
            <h2 id={`${wgr.id}-h`}>{wgr.title}</h2>
            <p className="section-body">{mdInline(wgr.body)}</p>
            {wgr.table ? (
              <div className="table-card">
                <table>
                  <caption>
                    {wgr.table.caption}
                    {wgr.table.lastCheckedAt ? (
                      <time dateTime={wgr.table.lastCheckedAt}>Checked {wgr.table.lastCheckedAt}</time>
                    ) : null}
                  </caption>
                  <thead>
                    <tr>
                      {wgr.table.columns.map((c) => (
                        <th key={c} scope="col">
                          {c}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {wgr.table.rows.map((row, i) => (
                      <tr key={i} className={row.cells[0] === "HEIC" ? "hl" : undefined}>
                        {row.cells.map((cell, j) => (
                          <td key={j} data-label={wgr.table?.columns[j] ?? ""}>
                            {cell}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}
            {wgr.items ? (
              <div className="cards">
                {wgr.items.map((item) => (
                  <div key={item.title}>
                    <h3>{item.title}</h3>
                    <p>{mdInline(item.body)}</p>
                  </div>
                ))}
              </div>
            ) : null}
            <figure className="receipt">
              <div className="cols">
                <div className="col">
                  <h3>Removed</h3>
                  <ul>
                    <li>C2PA manifest (Content Credentials)</li>
                    <li>AI source tag — the IPTC and XMP DigitalSourceType field</li>
                    <li>AI info in EXIF</li>
                    <li>XMP edit history</li>
                  </ul>
                </div>
                <div className="col">
                  <h3>Kept</h3>
                  <ul>
                    <li>Every pixel, and video and audio tracks</li>
                    <li>Watermarks inside the pixels, SynthID included</li>
                    <li>No invented camera data — fields are removed, not replaced</li>
                  </ul>
                </div>
              </div>
              <figcaption>
                What a cleaning receipt reports: the records this tool clears, and what stays untouched.
              </figcaption>
            </figure>
          </section>
        ) : null}

        {limits ? (
          <section id={limits.id} aria-labelledby={`${limits.id}-h`}>
            <h2 id={`${limits.id}-h`}>{limits.title}</h2>
            <p className="section-body">{mdInline(limits.body)}</p>
            <div className="cards">
              {(limits.items ?? []).map((item) => (
                <div key={item.title}>
                  <h3>{item.title}</h3>
                  <p>{mdInline(item.body)}</p>
                </div>
              ))}
            </div>
            {aiTag ? (
              <aside className="panel">
                <h3>{aiTag.title}</h3>
                <p>{mdInline(aiTag.body)}</p>
                <p>
                  <a className="link" href="/c2pa-metadata-remover/">
                    More on C2PA metadata
                  </a>
                </p>
              </aside>
            ) : null}
          </section>
        ) : null}

        <FaqBlock faq={content.faq} title={t.faqTitle} />

        {ready ? (
          <section id={ready.id} aria-labelledby={`${ready.id}-h`}>
            <h2 id={`${ready.id}-h`}>{ready.title}</h2>
            <p className="section-body">{mdInline(ready.body)}</p>
            <div className="actions">
              <a className="btn pri cta-end" href="#tool">
                {content.ctas[0]?.label}
              </a>
              {content.ctas[1] ? (
                <a className="link" href={content.ctas[1].href}>
                  {content.ctas[1].label}
                </a>
              ) : null}
            </div>
          </section>
        ) : null}
      </main>
      <SiteFooter config={config} />
    </>
  );
}
