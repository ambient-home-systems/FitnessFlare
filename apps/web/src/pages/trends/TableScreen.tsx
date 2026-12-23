import { Download } from "lucide-react";
import { Fragment } from "react";
import { strings } from "../../strings";
import { Button } from "../../ui/Button";
import { Card } from "../../ui/Card";
import { ScreenProblem } from "../../ui/ScreenProblem";
import { Skeleton } from "../../ui/Skeleton";
import type { TableModel } from "./tables";

const t = strings.trends;
const c = t.table;

/**
 * A section's table (feature spec §30.5): what "Show as table" opens, and
 * what a screen reader is pointed to from the chart. A row a day, the newest
 * first, a foot row with the averages or totals, and "Download CSV", which
 * needs a connection.
 */
export function TableScreen({
  table,
  range,
  offline = false,
  downloading = false,
  downloadProblem = false,
  onDownload,
  onRetry,
  downloadLine,
}: {
  table: TableModel | "loading" | "failed";
  /** The range in words, such as "1 Nov 2026 to 30 Nov 2026". */
  range: string;
  offline?: boolean;
  downloading?: boolean;
  /** The last download did not arrive. */
  downloadProblem?: boolean;
  /** The file to download: the table's own, or one of its `downloads`. */
  onDownload: (file?: string) => void;
  onRetry: () => void;
  /** A line under the download in place of the usual units line (Training, §72). */
  downloadLine?: string;
}) {
  if (table === "failed") {
    return <ScreenProblem title={c.failed.title} body={c.failed.body} onRetry={onRetry} />;
  }
  if (table === "loading") {
    return (
      <Card>
        <div aria-busy="true" className="flex flex-col gap-3">
          {[0, 1, 2, 3, 4].map((n) => (
            <Skeleton key={n} className="h-5 w-full" />
          ))}
          <span className="sr-only">{c.loading}</span>
        </div>
      </Card>
    );
  }
  const name = table.kind ?? table.title;
  return (
    <>
      <p className="px-1 text-subhead text-ink-secondary">
        {c.subtitle(table.kind ?? null, range)}
      </p>
      <Card flush>
        {table.rows.length === 0 ? (
          <p className="p-4 text-subhead text-ink-secondary">{c.empty}</p>
        ) : (
          <section
            className="overflow-x-auto rounded-md"
            aria-label={c.scroll(name)}
            // biome-ignore lint/a11y/noNoninteractiveTabindex: a table wider than the phone scrolls sideways, so a keyboard must be able to reach it.
            tabIndex={0}
          >
            <table className="w-full text-left text-subhead">
              <caption className="sr-only">{c.caption(name, range)}</caption>
              <thead>
                <tr className="border-b border-rule">
                  {table.columns.map((column, i) => (
                    <th
                      key={column}
                      scope="col"
                      className={`px-4 py-2 text-footnote font-semibold whitespace-nowrap text-ink-secondary ${i > 0 ? "text-right" : ""}`}
                    >
                      {column}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="[&>tr+tr]:border-t [&>tr+tr]:border-rule">
                {table.rows.map((row) => (
                  <tr key={row.key ?? row.date}>
                    <th scope="row" className="px-4 py-2 font-normal whitespace-nowrap">
                      {strings.formatDay(row.date)}
                    </th>
                    {row.cells.map((cell, i) => (
                      <td
                        // biome-ignore lint/suspicious/noArrayIndexKey: a cell is its column.
                        key={i}
                        className={`px-4 py-2 text-right ${cell === c.none ? "text-ink-secondary" : ""} ${table.columns.length > 3 ? "whitespace-nowrap" : ""}`}
                      >
                        {cell === c.none ? (
                          <>
                            <span aria-hidden="true">{cell}</span>
                            <span className="sr-only">{c.noneSpoken}</span>
                          </>
                        ) : (
                          cell
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
              {table.foot ? (
                <tfoot>
                  <tr className="border-t-2 border-rule">
                    <th scope="row" className="px-4 py-2 font-semibold">
                      {table.foot[0]}
                    </th>
                    {table.foot.slice(1).map((cell, i) => (
                      <td
                        // biome-ignore lint/suspicious/noArrayIndexKey: as above.
                        key={i}
                        className="px-4 py-2 text-right font-semibold whitespace-nowrap"
                      >
                        {cell === c.none ? (
                          <>
                            <span aria-hidden="true">{cell}</span>
                            <span className="sr-only">{c.noneSpoken}</span>
                          </>
                        ) : (
                          cell
                        )}
                      </td>
                    ))}
                  </tr>
                </tfoot>
              ) : null}
            </table>
          </section>
        )}
      </Card>
      <Card>
        {(table.downloads ?? [{ key: "csv", label: c.download, csv: table.csv }]).map((file, i) => (
          <div key={file.key} className={i > 0 ? "mt-3" : undefined}>
            <Button
              variant="secondary"
              full
              icon={<Download aria-hidden="true" size={20} />}
              busy={downloading && i === 0 ? c.downloading : false}
              disabled={offline || table.rows.length === 0}
              onClick={() => onDownload(table.downloads ? file.key : undefined)}
            >
              {file.label}
            </Button>
          </div>
        ))}
        {downloadProblem && !offline ? (
          <p role="alert" className="mt-2 text-footnote text-danger">
            {c.downloadFailed}
          </p>
        ) : null}
        <p className="mt-2 text-footnote text-ink-secondary">
          {offline ? c.downloadOffline : (downloadLine ?? c.downloadLine)}
        </p>
        {/* The name breaks either side of "to", never inside a date or ".csv" (T2.22). */}
        <p className="mt-1 text-footnote break-words text-ink-secondary">
          {table.csv.split("-to-").map((part, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: a piece of the name is its place in it.
            <Fragment key={i}>
              {i > 0 ? (
                <>
                  -<wbr />
                  to-
                  <wbr />
                </>
              ) : null}
              <span className="whitespace-nowrap">{part}</span>
            </Fragment>
          ))}
        </p>
      </Card>
    </>
  );
}
