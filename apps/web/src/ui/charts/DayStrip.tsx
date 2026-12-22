import {
  addDays,
  daysBetween,
  type LocalDate,
  startOfWeek,
  WEEKDAYS,
  type Weekday,
} from "@fitnessflare/schema";

/** The tallest the strip grows: past it the squares shrink, so 90 days still fits a phone. */
const MAX_HEIGHT = 230;
const LARGEST = 34;
const GAP = 4;
const HEAD = 18;

/**
 * Training days' strip (T3.22; feature spec §72): one small rounded square
 * a day, in rows of a week beginning on the member's first day, filled in
 * the accent on a day with training and outlined on a day without. A day
 * without is never coloured as missed. Days outside the range are left
 * blank. To a screen reader it is one image with its sentence, and the
 * table follows; it takes no finger, since every day is in the table.
 */
export function DayStrip({
  from,
  to,
  trained,
  weekStart,
  letters,
  summary,
}: {
  from: LocalDate;
  to: LocalDate;
  /** The days with a finished workout or an activity. */
  trained: ReadonlySet<LocalDate>;
  weekStart: Weekday;
  /** A letter for each weekday, Monday first, for the head of each column. */
  letters: Record<Weekday, string>;
  summary: string;
}) {
  const first = startOfWeek(from, weekStart);
  const rows = Math.floor(daysBetween(first, to) / 7) + 1;
  const size = Math.max(10, Math.min(LARGEST, Math.floor((MAX_HEIGHT - HEAD) / rows) - GAP));
  const width = 7 * size + 6 * GAP;
  const height = HEAD + rows * (size + GAP);
  const start = WEEKDAYS.indexOf(weekStart);
  const order = WEEKDAYS.map((_, i) => WEEKDAYS[(start + i) % 7] as Weekday);
  const cells: { x: number; y: number; date: LocalDate }[] = [];
  for (let i = 0; i < rows * 7; i += 1) {
    const date = addDays(first, i);
    if (date < from || date > to) continue;
    cells.push({ x: (i % 7) * (size + GAP), y: HEAD + Math.floor(i / 7) * (size + GAP), date });
  }
  return (
    <svg
      role="img"
      aria-label={summary}
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className="mx-auto block"
    >
      {order.map((day, i) => (
        <text
          key={day}
          x={i * (size + GAP) + size / 2}
          y={12}
          textAnchor="middle"
          className="fill-ink-secondary text-caption"
        >
          {letters[day]}
        </text>
      ))}
      {cells.map((cell) => {
        const on = trained.has(cell.date);
        return (
          <rect
            key={cell.date}
            x={cell.x + (on ? 0 : 0.75)}
            y={cell.y + (on ? 0 : 0.75)}
            width={on ? size : size - 1.5}
            height={on ? size : size - 1.5}
            rx={Math.max(2, size / 5)}
            className={on ? "fill-accent" : "fill-surface stroke-rule-strong"}
            strokeWidth={on ? 0 : 1.5}
          />
        );
      })}
    </svg>
  );
}
