import { CleanMetadataTool } from "./CleanMetadataTool";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { FaqBlock } from "@/components/site/FaqBlock";
import { uiStringsFor } from "@/lib/ui-strings";
import { mdInline } from "@/lib/md-inline";
import type { PageContent, PageSection } from "@/lib/content";
import type { SiteConfig } from "@/lib/site-config";

const PHOTO = "/images/phone-photo-hands.jpg";
const PHOTO_ALT =
  "A phone photo of two hands framing a shot in daylight — the kind of real photo that later carries metadata";
const PHOTO_CAPTION =
  "The photo was framed on a phone in real light — the same file that later carries its metadata.";

/** The page's field tables render whatever the approved content carries; in
 * a two-column stripped/not-stripped table the removed field is struck in
 * red, the treatment the design gives removed values. */
function FieldTable({ table, strike }: { table: PageSection["table"]; strike?: boolean }) {
  if (!table) return null;
  const checked = (table as { lastCheckedAt?: string }).lastCheckedAt;
  return (
    <div className="ss-scroll table-card">
      <table>
        <caption>{table.caption}</caption>
        <thead>
          <tr>
            {table.columns.map((c) => (
              <th key={c} scope="col">
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {table.rows.map((row, i) => {
            const removedRow =
              Boolean(strike) && table.columns.length === 2 && row.cells[1] === "Yes";
            return (
              <tr key={i} className={removedRow ? "removed" : undefined}>
                {row.cells.map((cell, j) => (
                  <td
                    key={j}
                    data-label={table.columns[j]}
                    className={removedRow && j === 0 ? "removed" : undefined}
                  >
                    {cell}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
      {checked ? (
        <p className="updated">
          Checked <time dateTime={checked}>{checked}</time>.
        </p>
      ) : null}
    </div>
  );
}

/** / — the tool is the page: one headline line, the remover, then the
 * approved sections in the content array's order, ending on one link back to
 * the tool. Each section's shape decides its treatment (steps get the photo,
 * the removed-field table gets its struck row, panel items get the grid);
 * the position always follows the content, which the owner reorders. */
export function HomePage({ content, config }: { content: PageContent; config: SiteConfig }) {
  const t = uiStringsFor(config.language);
  const start = content.sections.find((s) => s.id === "start");
  const primary = content.ctas.find((c) => c.primary !== false) ?? content.ctas[0];
  const secondary = content.ctas.find((c) => c.primary === false);

  return (
    <>
      <SiteHeader config={config} currentPath="/" />
      <main id="main" className="wrap page">
        <div className="hero-tool">
          <h1 className="tool-title">{content.h1}</h1>
          <CleanMetadataTool strings={t} />
          <p className="intro">{mdInline(content.heroText)}</p>
        </div>

        {content.sections
          .filter((s) => s.id !== "start")
          .map((s) => {
            const isRemoved = s.id === "what-gets-removed";
            if (s.steps?.length) {
              return (
                <section key={s.id} aria-labelledby={s.id}>
                  <h2 id={s.id}>{s.title}</h2>
                  {s.body ? <p className="section-body">{mdInline(s.body)}</p> : null}
                  <div className="steps-and-photo">
                    <ol className="steps">
                      {s.steps.map((st, i) => (
                        <li key={st.title}>
                          <b className="stepnum">{i + 1}</b>
                          <div>
                            <b>{st.title}</b>
                            <p>{mdInline(st.body)}</p>
                          </div>
                        </li>
                      ))}
                    </ol>
                    <figure className="photo">
                      <img
                        src={PHOTO}
                        alt={PHOTO_ALT}
                        loading="lazy"
                        width={480}
                        height={640}
                      />
                      <figcaption>{PHOTO_CAPTION}</figcaption>
                    </figure>
                  </div>
                  <FieldTable table={s.table} />
                </section>
              );
            }
            if (s.items?.length) {
              return (
                <section
                  key={s.id}
                  aria-labelledby={s.id}
                  className={isRemoved ? undefined : "limits-section"}
                >
                  <h2 id={s.id}>{s.title}</h2>
                  {s.body ? <p className="section-body">{mdInline(s.body)}</p> : null}
                  <div className={isRemoved ? "cards" : "panel-grid"}>
                    {s.items.map((it) => (
                      <div key={it.title} className="panel-item">
                        <h3>{it.title}</h3>
                        <p>{mdInline(it.body)}</p>
                      </div>
                    ))}
                  </div>
                  {s.table ? <FieldTable table={s.table} strike={isRemoved} /> : null}
                </section>
              );
            }
            return (
              <section key={s.id} aria-labelledby={s.id}>
                <h2 id={s.id}>{s.title}</h2>
                {s.body ? <p className="section-body">{mdInline(s.body)}</p> : null}
                {s.table ? <FieldTable table={s.table} /> : null}
              </section>
            );
          })}

        <FaqBlock faq={content.faq} title={t.faqTitle} />

        {start ? (
          <div className="actions" id={start.id}>
            <h2>{start.title}</h2>
            {start.body ? <p className="section-body">{mdInline(start.body)}</p> : null}
            {primary || secondary ? (
              <p className="actions-links">
                {primary ? (
                  <a className="link" href="#tool">
                    {primary.label}
                  </a>
                ) : null}
                {secondary ? (
                  <a className="link dim" href={secondary.href}>
                    {secondary.label}
                  </a>
                ) : null}
              </p>
            ) : null}
          </div>
        ) : null}
      </main>
      <SiteFooter config={config} />
    </>
  );
}
