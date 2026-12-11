import { convert, type LocalDate } from "@fitnessflare/schema";
import { CalendarPlus, ChartLine, ChevronRight } from "lucide-react";
import type { ReactNode } from "react";
import { strings } from "../../strings";
import { AppLink, type Target } from "../../ui/AppLink";
import { Card, Rows, SectionTitle } from "../../ui/Card";
import { ScreenProblem } from "../../ui/ScreenProblem";
import { Skeleton } from "../../ui/Skeleton";
import { weightText } from "../today/BreakdownSheet";
import { measurementName, measurementValue, vitalNumber, vitalValue, weightChange } from "./format";
import { type ChartPoint, HistoryChart } from "./HistoryChart";
import type { CheckInUnits, History } from "./types";

const t = strings.checkIn.history;

const MONTH = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
const monthOf = (date: LocalDate) => MONTH.format(new Date(`${date}T12:00:00Z`));

/** Items grouped under a heading, keeping their order: by month, or by day. */
function groupBy<T>(items: T[], key: (item: T) => string): [string, T[]][] {
  const groups: [string, T[]][] = [];
  for (const item of items) {
    const k = key(item);
    const last = groups.at(-1);
    if (last && last[0] === k) last[1].push(item);
    else groups.push([k, [item]]);
  }
  return groups;
}

const rowClass =
  "transition-ff flex min-h-touch w-full items-center gap-3 py-2 text-left hover:bg-surface-sunk";

/** One row of a history: the day (and time), the value, and what else it carries. */
function HistoryRow({
  label,
  primary,
  secondary,
  extra,
  onOpen,
}: {
  label: string;
  primary: string;
  secondary?: string;
  extra?: ReactNode;
  onOpen: () => void;
}) {
  return (
    <li>
      <button type="button" onClick={onOpen} className={rowClass}>
        <span className="min-w-0 flex-1">
          <span className="block text-body">{label}</span>
          {extra}
        </span>
        <span className="text-right">
          <span className="block text-body font-semibold">{primary}</span>
          {secondary ? (
            <span className="block text-footnote text-ink-secondary">{secondary}</span>
          ) : null}
        </span>
        <ChevronRight aria-hidden="true" size={20} className="flex-none text-ink-secondary" />
      </button>
    </li>
  );
}

function HistoryLoading() {
  return (
    <div aria-busy="true" className="flex flex-col gap-3">
      <p className="sr-only">{t.loading}</p>
      <Card>
        <Skeleton className="h-[120px] w-full" />
      </Card>
      <Card>
        <Skeleton className="h-4 w-3/4" />
        <Skeleton className="mt-4 h-4 w-1/2" />
        <Skeleton className="mt-4 h-4 w-2/3" />
      </Card>
    </div>
  );
}

/**
 * A history (feature spec §21, §22.4, §23): the last 90 days as a chart
 * with "See in Trends", then every value, the newest first. Pressing one
 * opens it to change or delete. "Add for another day" opens the iPhone's
 * date picker, then the sheet. A text category has no chart.
 */
export function HistoryScreen({
  history,
  today,
  units,
  offline,
  links,
  onOpen,
  onAddForDay,
  onRetry,
}: {
  history: History | "loading" | "failed";
  today: LocalDate;
  units: CheckInUnits;
  offline: boolean;
  /** Trends, once it is connected (T2.20); without it the link is not drawn. */
  links: { trends?: Target };
  /** A row pressed: its ID. */
  onOpen: (id: string) => void;
  onAddForDay: (date: LocalDate) => void;
  onRetry: () => void;
}) {
  if (history === "loading") return <HistoryLoading />;
  if (history === "failed") {
    return <ScreenProblem title={t.failed.title} body={t.failed.body} onRetry={onRetry} />;
  }

  const day = (date: LocalDate) => strings.today.shortDay(date);
  let name: string;
  let points: ChartPoint[] | null;
  let format: (value: number) => string;
  let list: ReactNode;
  let count: number;

  if (history.kind === "weight") {
    const shownUnit = units.weight === "st" ? "lb" : units.weight;
    name = strings.checkIn.things.weight;
    points = history.entries.map((e) => ({ date: e.date, value: convert(e.kg, "kg", shownUnit) }));
    format = (value) => weightText(convert(value, shownUnit, "kg"), units.weight);
    count = history.entries.length;
    const entries = [...history.entries].sort((a, b) => b.date.localeCompare(a.date));
    list = groupBy(entries, (e) => monthOf(e.date)).map(([month, items]) => (
      <section key={month} aria-label={month}>
        <SectionTitle>{month}</SectionTitle>
        <Card flush>
          <Rows>
            {items.map((entry) => {
              const before = entries[entries.indexOf(entry) + 1];
              return (
                <HistoryRow
                  key={entry.id}
                  label={day(entry.date)}
                  primary={weightText(entry.kg, units.weight)}
                  secondary={before ? weightChange(before.kg, entry.kg, units.weight) : undefined}
                  onOpen={() => onOpen(entry.id)}
                />
              );
            })}
          </Rows>
        </Card>
      </section>
    ));
  } else if (history.kind === "measurement") {
    const kind = history.measurement;
    name = measurementName(kind);
    const textual = kind.kind === "custom" && kind.category.type === "text";
    points = textual
      ? null
      : history.readings.flatMap((r) =>
          typeof r.value === "number"
            ? [{ date: r.date, value: r.value, hollow: r.estimated !== undefined }]
            : [],
        );
    format = (value) => measurementValue(kind, value, units);
    count = history.readings.length;
    const readings = [...history.readings].sort(
      (a, b) => b.date.localeCompare(a.date) || (b.time ?? "").localeCompare(a.time ?? ""),
    );
    list = groupBy(readings, (r) => monthOf(r.date)).map(([month, items]) => (
      <section key={month} aria-label={month}>
        <SectionTitle>{month}</SectionTitle>
        <Card flush>
          <Rows>
            {items.map((reading) => (
              <HistoryRow
                key={reading.id}
                label={reading.time ? `${day(reading.date)}, ${reading.time}` : day(reading.date)}
                primary={measurementValue(kind, reading.value, units)}
                secondary={reading.estimated ? strings.checkIn.measure.estimated : undefined}
                extra={
                  reading.note ? (
                    <span className="block text-footnote text-ink-secondary">{reading.note}</span>
                  ) : null
                }
                onOpen={() => onOpen(reading.id)}
              />
            ))}
          </Rows>
        </Card>
      </section>
    ));
  } else {
    const vital = history.vital;
    name = strings.checkIn.vitals[vital];
    // Blood pressure charts its top number; Trends draws the pair.
    points = history.readings.map((r) => ({ date: r.date, value: r.value }));
    format = (value) =>
      vitalNumber(
        {
          id: "",
          version: 0,
          // The chart's summary names one number, so blood pressure is read as its top one.
          vital: vital === "bloodPressure" ? "restingHeartRate" : vital,
          date: today,
          time: "00:00",
          value,
          note: null,
        },
        units,
      );
    count = history.readings.length;
    const readings = [...history.readings].sort(
      (a, b) => b.date.localeCompare(a.date) || b.time.localeCompare(a.time),
    );
    list = groupBy(readings, (r) => r.date).map(([date, items]) => (
      <section key={date} aria-label={strings.today.longDay(date)}>
        <SectionTitle>{day(date)}</SectionTitle>
        <Card flush>
          <Rows>
            {items.map((reading) => (
              <HistoryRow
                key={reading.id}
                label={reading.time}
                primary={vitalValue(reading, units)}
                extra={
                  reading.note ? (
                    <span className="block text-footnote text-ink-secondary">{reading.note}</span>
                  ) : null
                }
                onOpen={() => onOpen(reading.id)}
              />
            ))}
          </Rows>
        </Card>
      </section>
    ));
  }

  return (
    <>
      <Card>
        {points === null ? (
          <p className="text-footnote text-ink-secondary">{t.noChart}</p>
        ) : count === 0 ? null : (
          <HistoryChart name={name} points={points} today={today} format={format} />
        )}
        {points === null || !links.trends ? null : (
          <AppLink
            link={links.trends}
            className={`transition-ff inline-flex min-h-touch items-center gap-2 font-semibold no-underline ${offline ? "pointer-events-none opacity-40" : ""}`}
            aria-disabled={offline ? true : undefined}
          >
            <ChartLine aria-hidden="true" size={20} />
            <span>{t.seeInTrends}</span>
          </AppLink>
        )}
        <label className="relative flex min-h-touch cursor-pointer items-center gap-2 font-semibold text-accent">
          <CalendarPlus aria-hidden="true" size={20} />
          <span>{t.addForAnotherDay}</span>
          <input
            type="date"
            max={today}
            aria-label={t.chooseDay}
            disabled={offline}
            onChange={(event) => {
              if (event.target.value) onAddForDay(event.target.value);
            }}
            className="absolute inset-0 min-h-touch w-full cursor-pointer opacity-0"
          />
        </label>
      </Card>
      {count === 0 ? (
        <Card>
          <p className="text-body font-semibold">{t.empty}</p>
          <p className="mt-1 text-subhead text-ink-secondary">{t.emptyHint}</p>
        </Card>
      ) : (
        list
      )}
    </>
  );
}
