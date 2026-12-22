import { convert, formatAmount, type LocalDate } from "@fitnessflare/schema";
import { strings } from "../../strings";
import { duration } from "../check-in/format";
import { nutrientName } from "../today/format";
import type { NutrientSetting } from "../today/types";
import { type Context, choiceName, measureUnits } from "./sections";
import { csvName, mean, smoothed } from "./trends";
import type {
  EnergyDay,
  FastRow,
  MeasureChoice,
  MeasureRows,
  MindfulDay,
  MoodDay,
  NutrientDay,
  SectionKey,
  SleepDay,
  WaterDay,
  WeightDay,
} from "./types";

const t = strings.trends;
const c = t.table;

/*
 * A section's table (feature spec §30.5): a row a day, the newest first,
 * always by day whatever the range, in the member's units and rounded for
 * display; and a foot row with the averages or totals the headline uses.
 * The CSV holds exact values in stored units; it is the server's (T2.7).
 */

export type TableModel = {
  title: string;
  /** The kind picked, for a section with a picker. */
  kind?: string;
  columns: string[];
  /** A row's `key` stands where a day can hold several rows (Distance's activities, T3.22). */
  rows: { date: LocalDate; key?: string; cells: string[] }[];
  foot: string[] | null;
  csv: string;
  /**
   * More than one file to download, each with its own button (Training
   * days, §72); `csv` is then the first's.
   */
  downloads?: { key: string; label: string; csv: string }[];
};

const WHOLE = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
const ONE = new Intl.NumberFormat("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const NONE = c.none;

function newestFirst<T extends { date: LocalDate }>(rows: T[]): T[] {
  return [...rows].sort((a, b) => b.date.localeCompare(a.date));
}

function table<T extends { date: LocalDate }>(
  key: SectionKey,
  ctx: Context,
  rows: T[],
  columns: string[],
  cells: (row: T) => string[],
  foot: string[] | null,
  kind?: string,
): TableModel {
  return {
    title: t.sections[key],
    kind,
    columns: [c.date, ...columns],
    rows: newestFirst(rows).map((row) => ({ date: row.date, cells: cells(row) })),
    foot: rows.length ? foot : null,
    csv: csvName(key, ctx.from, ctx.to),
  };
}

const avg = <T>(rows: T[], pick: (row: T) => number | null) =>
  mean(rows.map(pick).filter((v): v is number => v !== null));

const or = (value: number | null, format: (v: number) => string) =>
  value === null ? NONE : format(value);

export function energyTable(days: EnergyDay[], ctx: Context): TableModel {
  const unit = ctx.units.energy;
  const e = (kcal: number) =>
    strings.today.amount(formatAmount(convert(kcal, "kcal", unit), unit), strings.units[unit]);
  const g = (grams: number) => strings.today.amount(WHOLE.format(grams), strings.units.g);
  return table(
    "energy",
    ctx,
    days,
    [
      strings.nutrients.energy,
      c.goal,
      strings.nutrients.protein,
      strings.nutrients.carbs,
      strings.nutrients.fat,
    ],
    (d) => [e(d.kcal), or(d.goalKcal, e), g(d.protein), g(d.carbs), g(d.fat)],
    [
      c.average,
      or(
        avg(days, (d) => d.kcal),
        e,
      ),
      or(
        avg(days, (d) => d.goalKcal),
        e,
      ),
      or(
        avg(days, (d) => d.protein),
        g,
      ),
      or(
        avg(days, (d) => d.carbs),
        g,
      ),
      or(
        avg(days, (d) => d.fat),
        g,
      ),
    ],
  );
}

export function nutrientTable(
  days: NutrientDay[],
  nutrient: NutrientSetting,
  ctx: Context,
): TableModel {
  const n = (v: number) =>
    strings.today.amount(formatAmount(v, nutrient.unit), strings.units[nutrient.unit]);
  const name = nutrientName(nutrient);
  return table(
    "nutrients",
    ctx,
    days,
    [name, c.goal],
    (d) => [n(d.value), or(d.goal, n)],
    [
      c.average,
      or(
        avg(days, (d) => d.value),
        n,
      ),
      or(
        avg(days, (d) => d.goal),
        n,
      ),
    ],
    name,
  );
}

export function waterTable(days: WaterDay[], ctx: Context): TableModel {
  const unit = ctx.units.water;
  const w = (ml: number) =>
    strings.today.amount(formatAmount(convert(ml, "ml", unit), unit), strings.units[unit]);
  return table("water", ctx, days, [t.sections.water, c.goal], (d) => [w(d.ml), or(d.goalMl, w)], [
    c.average,
    or(
      avg(days, (d) => d.ml),
      w,
    ),
    or(
      avg(days, (d) => d.goalMl),
      w,
    ),
  ]);
}

export function weightTable(days: WeightDay[], ctx: Context, leadIn: WeightDay[] = []): TableModel {
  const unit = ctx.units.weight === "st" ? "lb" : ctx.units.weight;
  const w = (kg: number) =>
    strings.today.amount(ONE.format(convert(kg, "kg", unit)), strings.units[unit]);
  // The six days before the range are in the line, so its first days are a mean of seven too.
  const line = smoothed([...leadIn, ...days], (d) => d.kg);
  const sorted = [...days].sort((a, b) => a.date.localeCompare(b.date));
  const first = sorted[0];
  const last = sorted.at(-1);
  const change =
    first && last && sorted.length > 1
      ? (line.get(last.date) as number) - (line.get(first.date) as number)
      : null;
  const signedKg = (kg: number) => {
    const shown = ONE.format(Math.abs(convert(kg, "kg", unit)));
    return strings.checkIn.change(
      shown === "0.0" ? "" : kg > 0 ? "+" : "−",
      strings.today.amount(shown, strings.units[unit]),
    );
  };
  return table(
    "weight",
    ctx,
    days,
    [t.sections.weight, c.smoothed],
    (d) => [w(d.kg), w(line.get(d.date) as number)],
    [c.change, NONE, or(change, signedKg)],
  );
}

export function measureTable(rows: MeasureRows, choice: MeasureChoice, ctx: Context): TableModel {
  const name = choiceName(choice);
  if (rows.shape === "text") {
    return table("measurements", ctx, rows.days, [c.text], (d) => [d.texts.join("; ")], null, name);
  }
  if (rows.shape === "pair") {
    return table(
      "measurements",
      ctx,
      rows.days,
      [c.systolic, c.diastolic, c.readings],
      (d) => [WHOLE.format(d.systolic), WHOLE.format(d.diastolic), WHOLE.format(d.count)],
      [
        c.average,
        or(
          avg(rows.days, (d) => d.systolic),
          (v) => WHOLE.format(v),
        ),
        or(
          avg(rows.days, (d) => d.diastolic),
          (v) => WHOLE.format(v),
        ),
        WHOLE.format(rows.days.reduce((n, d) => n + d.count, 0)),
      ],
      name,
    );
  }
  const { shown, format, symbol } = measureUnits(choice, ctx.units);
  const v = (stored: number) => {
    const number = format.format(shown(stored));
    return symbol === "%"
      ? strings.checkIn.percentValue(number)
      : strings.today.amount(number, symbol);
  };
  const several = rows.days.some((d) => d.count > 1);
  return table(
    "measurements",
    ctx,
    rows.days,
    several ? [c.average, c.low, c.high, c.readings] : [c.value],
    (d) => {
      const value = d.estimated ? c.estimatedMark(v(d.mean)) : v(d.mean);
      return several ? [value, v(d.low), v(d.high), WHOLE.format(d.count)] : [value];
    },
    several
      ? [
          c.average,
          or(
            avg(rows.days, (d) => d.mean),
            v,
          ),
          NONE,
          NONE,
          WHOLE.format(rows.days.reduce((n, d) => n + d.count, 0)),
        ]
      : [
          c.average,
          or(
            avg(rows.days, (d) => d.mean),
            v,
          ),
        ],
    name,
  );
}

export function sleepTable(days: SleepDay[], ctx: Context): TableModel {
  const stages = strings.checkIn.sleep.stages;
  return table(
    "sleep",
    ctx,
    days,
    [c.asleep, c.stages],
    (d) => [
      duration(d.minutes),
      d.stages
        ? (["deep", "light", "rem", "awake"] as const)
            .map((s) => t.stagePart(stages[s], duration(d.stages?.[s] ?? 0)))
            .join(", ")
        : NONE,
    ],
    [
      c.average,
      or(
        avg(days, (d) => d.minutes),
        duration,
      ),
      NONE,
    ],
  );
}

export function moodTable(days: MoodDay[], ctx: Context): TableModel {
  const f = (v: number) => ONE.format(v);
  return table("mood", ctx, days, [c.mood, c.energy], (d) => [or(d.mood, f), or(d.energy, f)], [
    c.average,
    or(
      avg(days, (d) => d.mood),
      f,
    ),
    or(
      avg(days, (d) => d.energy),
      f,
    ),
  ]);
}

export function fastingTable(fasts: FastRow[], ctx: Context): TableModel {
  return table(
    "fasting",
    ctx,
    fasts,
    [c.length, c.target],
    (f) => [duration(f.minutes), or(f.targetMinutes, duration)],
    [
      c.average,
      or(
        avg(fasts, (f) => f.minutes),
        duration,
      ),
      or(
        avg(fasts, (f) => f.targetMinutes),
        duration,
      ),
    ],
  );
}

export function mindfulTable(days: MindfulDay[], ctx: Context): TableModel {
  return table("mindfulness", ctx, days, [c.minutes], (d) => [duration(d.minutes)], [
    c.total,
    duration(days.reduce((n, d) => n + d.minutes, 0)),
  ]);
}
