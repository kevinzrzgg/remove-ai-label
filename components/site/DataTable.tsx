import type { PageSection } from "@/lib/content";
import type { UiStrings } from "@/lib/ui-strings";

type PageTable = NonNullable<PageSection["table"]>;

/** A field table on the paper receipt surface — the site's one data-table
 * pattern, the same one the tool's report uses. Cells that name a removable
 * metadata record take the struck-line treatment; the table's check date is
 * stated once in the caption; its external source is linked under it. */

const REMOVED_FIELD =
  /^(C2PA|XMP|EXIF|IPTC|JUMBF|Digital Source Type|Content Credentials)/i;

function hostname(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return url;
  }
}

export function DataTable({
  table,
  strings: t,
}: {
  table: PageTable;
  strings: UiStrings;
}) {
  const urls = Array.from(
    new Set(
      table.rows
        .map((r) => r.sourceUrl)
        .filter((u): u is string => typeof u === "string" && u.length > 0),
    ),
  );
  const perRow = urls.length > 1;
  return (
    <div className="table-block">
      <div className="table-card">
        <table>
          <caption>
            {table.caption}
            {table.lastCheckedAt ? (
              <time dateTime={table.lastCheckedAt}>
                {t.tableChecked} {table.lastCheckedAt}
              </time>
            ) : null}
          </caption>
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
            {table.rows.map((r, i) => (
              <tr key={i}>
                {r.cells.map((cell, j) => (
                  <td
                    key={j}
                    data-label={table.columns[j]}
                    className={REMOVED_FIELD.test(cell) ? "removed" : undefined}
                  >
                    {cell}
                    {perRow && r.sourceUrl ? (
                      <>
                        {" "}
                        <a href={r.sourceUrl}>{hostname(r.sourceUrl)}</a>
                      </>
                    ) : null}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {urls.length === 1 ? (
        <p className="table-note">
          {t.tableSource}: <a href={urls[0]}>{hostname(urls[0])}</a>
        </p>
      ) : null}
    </div>
  );
}
