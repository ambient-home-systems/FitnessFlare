import { addDays, daysBetween, type LocalDate } from "@fitnessflare/schema";
import { strings } from "../../strings";

const t = strings.checkIn.history;

/** One value on the chart: its day and the number in the unit it is shown in. */
export type ChartPoint = { date: LocalDate; value: number };

const WIDTH = 340;
const HEIGHT = 120;
const PAD = 8;

/**
 * The last 90 days of one thing, as a plain line (feature spec §21, §22.4).
 * T2.11 draws Trends' chart components and the house style; this is the
 * stand-in a history shows until then: the accent line for the member's own
 * values, no gridlines and no animation. The screen reader is given the
 * summary in words, and the list under it holds every value.
 */
export function HistoryChart({
  name,
  points,
  today,
  format,
}: {
  name: string;
  points: ChartPoint[];
  today: LocalDate;
  /** A value as the list shows it, for the summary's lowest and highest. */
  format: (value: number) => string;
}) {
  const from = addDays(today, -89);
  const shown = points
    .filter((point) => point.date >= from && point.date <= today)
    .sort((a, b) => a.date.localeCompare(b.date));
  if (shown.length < 2) {
    return <p className="text-footnote text-ink-secondary">{t.chartNotEnough}</p>;
  }
  const values = shown.map((point) => point.value);
  const low = Math.min(...values);
  const high = Math.max(...values);
  const span = high - low || 1;
  const x = (date: LocalDate) => PAD + (daysBetween(from, date) / 89) * (WIDTH - PAD * 2);
  const y = (value: number) => PAD + (1 - (value - low) / span) * (HEIGHT - PAD * 2);
  const path = shown
    .map(
      (point, i) =>
        `${i === 0 ? "M" : "L"}${x(point.date).toFixed(1)},${y(point.value).toFixed(1)}`,
    )
    .join(" ");
  const first = shown[0];
  const last = shown.at(-1);
  return (
    <figure>
      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        className="h-auto w-full"
        aria-hidden="true"
        focusable="false"
      >
        <line
          x1={PAD}
          x2={WIDTH - PAD}
          y1={HEIGHT - 1}
          y2={HEIGHT - 1}
          className="stroke-rule"
          strokeWidth="1"
        />
        <path
          d={path}
          fill="none"
          className="stroke-accent"
          strokeWidth="2.5"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        {last ? (
          <circle cx={x(last.date)} cy={y(last.value)} r="4" className="fill-accent" />
        ) : null}
      </svg>
      <figcaption className="sr-only">
        {t.chartLabel(
          name,
          strings.formatDay(first?.date ?? from),
          strings.formatDay(last?.date ?? today),
          format(low),
          format(high),
        )}
      </figcaption>
    </figure>
  );
}
