import { type DaySummary, isActiveDay } from "@lumiglot/core";
import { fill } from "../history/fill";
import type { Translate } from "../i18n/i18n";
import { dayLabel, formatMinutes } from "./format";

const BAR = 14;
const GAP = 6;
const HEIGHT = 80;
const MIN_SCALE_MIN = 10;

/**
 * Minutes watched per day as plain SVG. The picture is hidden from screen readers; the list below
 * is its text equivalent (shown to everyone, kept small). Active days are filled, others outlined,
 * so the difference does not rest on colour alone.
 */
export function MinutesChart({
  days,
  locale,
  t,
}: {
  days: readonly DaySummary[];
  locale: string;
  t: Translate;
}) {
  const scale = Math.max(MIN_SCALE_MIN, ...days.map((d) => d.watchedSec / 60));
  const width = days.length * (BAR + GAP) - GAP;
  return (
    <figure className="progress-chart">
      <figcaption>{fill(t("progress.chart"), { n: String(days.length) })}</figcaption>
      <svg viewBox={`0 0 ${width} ${HEIGHT}`} aria-hidden="true" focusable="false">
        {days.map((d, i) => {
          const h = Math.max(2, (d.watchedSec / 60 / scale) * HEIGHT);
          return (
            <rect
              key={d.day}
              x={i * (BAR + GAP)}
              y={HEIGHT - h}
              width={BAR}
              height={h}
              rx={2}
              fill={isActiveDay(d) ? "currentColor" : "none"}
              stroke="currentColor"
              strokeWidth={1.5}
            />
          );
        })}
      </svg>
      <details>
        <summary>{t("progress.chartList")}</summary>
        <ul className="progress-days">
          {days.map((d) => (
            <li key={d.day}>
              {dayLabel(d.day, locale)}: {formatMinutes(d.watchedSec, t)}
            </li>
          ))}
        </ul>
      </details>
    </figure>
  );
}
