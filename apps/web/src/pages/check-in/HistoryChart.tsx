import { addDays, type LocalDate } from "@fitnessflare/schema";
import { useState } from "react";
import { strings } from "../../strings";
import { ChartReadout } from "../../ui/charts/ChartFrame";
import { LineChart, type LinePoint } from "../../ui/charts/LineChart";

const t = strings.checkIn.history;

/** One value on the chart: its day and the number in the unit it is shown in. */
export type ChartPoint = { date: LocalDate; value: number; hollow?: boolean };

/** How many days the chart holds, today among them (feature spec §21, §22.4). */
const DAYS = 90;

/**
 * The last 90 days of one thing (feature spec §21, §22.4, §23), drawn with
 * Trends' line chart (T2.11): a point a day, a gap where a day holds
 * nothing, a bar from the lowest to the highest behind a day taken several
 * times, and an estimated body fat as a ring. Above it, the latest value,
 * or the day under a finger. The screen reader is given the summary in
 * words, and the list under it holds every value.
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
  /** A value as the list shows it, for the readout and the summary. */
  format: (value: number) => string;
}) {
  const [mark, setMark] = useState<number | null>(null);
  const from = addDays(today, -(DAYS - 1));
  const shown = points
    .filter((point) => point.date >= from && point.date <= today)
    .sort((a, b) => a.date.localeCompare(b.date));
  if (shown.length < 2) {
    return <p className="text-footnote text-ink-secondary">{t.chartNotEnough}</p>;
  }

  const days = Array.from({ length: DAYS }, (_, i) => addDays(from, i));
  const byDay = new Map<LocalDate, ChartPoint[]>();
  for (const point of shown) byDay.set(point.date, [...(byDay.get(point.date) ?? []), point]);
  const slots: (LinePoint | null)[] = days.map((date) => {
    const day = byDay.get(date);
    const last = day?.at(-1);
    if (!day || !last) return null;
    const values = day.map((point) => point.value);
    return day.length > 1
      ? { value: last.value, low: Math.min(...values), high: Math.max(...values) }
      : { value: last.value, hollow: last.hollow };
  });

  const values = shown.map((point) => point.value);
  const first = shown[0];
  const last = shown.at(-1);
  const markedDay = mark === null ? null : (days[mark] ?? null);
  const marked = markedDay === null ? null : slots[mark ?? 0];
  const readoutDay = markedDay ?? last?.date ?? today;
  const readoutValue = mark === null ? (last?.value ?? null) : (marked?.value ?? null);

  return (
    <figure>
      <ChartReadout
        number={readoutValue === null ? t.chartNothing : format(readoutValue)}
        words={strings.today.shortDay(readoutDay)}
      />
      <div className="mt-2">
        <LineChart
          points={slots}
          tick={format}
          gutter={64}
          height={140}
          summary={t.chartLabel(
            name,
            strings.formatDay(first?.date ?? from),
            strings.formatDay(last?.date ?? today),
            format(Math.min(...values)),
            format(Math.max(...values)),
          )}
          dates={[
            strings.trends.footDay(from),
            strings.trends.footDay(days[Math.floor(DAYS / 2)] ?? from),
            strings.trends.footDay(today),
          ]}
          mark={mark}
          onMark={setMark}
        />
      </div>
    </figure>
  );
}
