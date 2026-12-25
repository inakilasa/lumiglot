import type { Totals } from "@lumiglot/core";
import type { MessageKey, Translate } from "../i18n/i18n";
import { formatMinutes } from "./format";

const ROWS: readonly { key: keyof Totals; label: MessageKey; optional: boolean }[] = [
  { key: "watchedSec", label: "progress.watched", optional: false },
  { key: "wordsSaved", label: "progress.words", optional: false },
  { key: "reviews", label: "progress.reviews", optional: false },
  { key: "blindPassed", label: "progress.blindPassed", optional: true },
  { key: "blindAsked", label: "progress.blindAsked", optional: true },
  { key: "spoken", label: "progress.spoken", optional: true },
];

/** This week and the total side by side. Rows for the optional modes appear once they were used. */
export function ProgressTable({ week, total, t }: { week: Totals; total: Totals; t: Translate }) {
  const show = (value: number, key: keyof Totals, tr: Translate) =>
    key === "watchedSec" ? formatMinutes(value, tr) : String(value);
  return (
    <table className="progress-table">
      <thead>
        <tr>
          <td />
          <th scope="col">{t("progress.week")}</th>
          <th scope="col">{t("progress.total")}</th>
        </tr>
      </thead>
      <tbody>
        {ROWS.filter((row) => !row.optional || total[row.key] > 0).map((row) => (
          <tr key={row.key}>
            <th scope="row">{t(row.label)}</th>
            <td>{show(week[row.key], row.key, t)}</td>
            <td>{show(total[row.key], row.key, t)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
