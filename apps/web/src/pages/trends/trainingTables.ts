import {
  addDays,
  convert,
  distanceIn,
  type LocalDate,
  paceOrSpeed,
  type Sport,
} from "@fitnessflare/schema";
import { strings } from "../../strings";
import { duration } from "../check-in/format";
import { clock } from "../training/format";
import type { Context } from "./sections";
import type { TableModel } from "./tables";
import { longestRun } from "./trainingSections";
import type {
  DistanceRow,
  StrengthDay,
  TrainingDay,
  TrainingTrendsView,
  ZoneDay,
} from "./trainingTypes";
import { csvName, rowsIn, slotsOf } from "./trends";

const t = strings.trends;
const x = strings.trainingTrends;
const c = x.table;

/*
 * Training's tables (feature spec §72): Training days a row a day, every day
 * of the range, trained or not; Strength a row a day it lifted; Distance a
 * row an activity; zones a row a day with heart rate. Their downloads are
 * training's own files (workouts and activities, `TRAINING_FILES`), never a
 * file of the table.
 */

const WHOLE = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
const ONE = new Intl.NumberFormat("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const NONE = t.table.none;

const newestFirst = <T extends { date: LocalDate }>(rows: T[]) =>
  [...rows].sort((a, b) => b.date.localeCompare(a.date));

const workoutsCsv = (ctx: Context) => csvName("workouts", ctx.from, ctx.to);
const activitiesCsv = (ctx: Context) => csvName("activities", ctx.from, ctx.to);

/** Training days: every day of the range, with the foot's three numbers. */
export function trainingDaysTable(days: TrainingDay[], ctx: Context): TableModel {
  const byDate = new Map(days.map((d) => [d.date, d]));
  const all: TrainingDay[] = [];
  for (let date = ctx.from; date <= ctx.to; date = addDays(date, 1)) {
    all.push(byDate.get(date) ?? { date, workouts: 0, activities: 0, minutes: 0 });
  }
  const trained = all.filter((d) => d.workouts + d.activities > 0);
  const weeks = slotsOf(ctx.from, ctx.to, "week", ctx.weekStart).map(
    (slot) => rowsIn(trained, slot).length > 0,
  );
  return {
    title: x.sections.trainingDays,
    columns: [t.table.date, c.workouts, c.activities, c.time],
    rows: newestFirst(all).map((d) => ({
      date: d.date,
      cells: [
        WHOLE.format(d.workouts),
        WHOLE.format(d.activities),
        d.minutes > 0 ? duration(d.minutes) : NONE,
      ],
    })),
    foot: [
      c.footDays(trained.length),
      c.footWeeks(weeks.filter(Boolean).length),
      c.footRun(longestRun(weeks)),
      "",
    ],
    csv: workoutsCsv(ctx),
    downloads: [
      { key: "workouts", label: c.downloadWorkouts, csv: workoutsCsv(ctx) },
      { key: "activities", label: c.downloadActivities, csv: activitiesCsv(ctx) },
    ],
  };
}

/** Strength: a row a day it lifted, with the picked exercise's best. */
export function strengthTable(
  days: StrengthDay[],
  view: TrainingTrendsView,
  ctx: Context,
): TableModel {
  const unit = view.liftUnit;
  const lift = (kg: number) =>
    `${WHOLE.format(unit === "kg" ? kg : convert(kg, "kg", "lb"))} ${strings.training.units[unit]}`;
  const picked = view.exercise?.options.find((o) => o.ref === view.exercise?.picked);
  const sum = (pick: (d: StrengthDay) => number) => days.reduce((s, d) => s + pick(d), 0);
  return {
    title: x.sections.strength,
    columns: [
      t.table.date,
      c.workouts,
      c.workSets,
      c.volume,
      ...(picked ? [c.best(picked.name)] : []),
    ],
    rows: newestFirst(days).map((d) => ({
      date: d.date,
      cells: [
        WHOLE.format(d.workouts),
        WHOLE.format(d.workSets),
        lift(d.volumeKg),
        ...(picked ? [d.best?.oneRepKg != null ? lift(d.best.oneRepKg) : NONE] : []),
      ],
    })),
    foot: days.length
      ? [
          c.total,
          WHOLE.format(sum((d) => d.workouts)),
          WHOLE.format(sum((d) => d.workSets)),
          lift(sum((d) => d.volumeKg)),
          ...(picked ? [""] : []),
        ]
      : null,
    csv: workoutsCsv(ctx),
  };
}

/** Distance: a row an activity of the sport picked. */
export function distanceTable(
  rows: DistanceRow[],
  view: TrainingTrendsView,
  ctx: Context,
): TableModel {
  const sport: Sport = view.sport?.picked ?? "run";
  const unit = view.distanceUnit;
  const dist = (m: number) => `${ONE.format(distanceIn(m, unit))} ${unit}`;
  const paceOf = (d: DistanceRow) => {
    const ps = paceOrSpeed(sport, d.metres, d.seconds, unit);
    if (!ps) return NONE;
    return ps.kind === "speed"
      ? `${ONE.format(ps.value)} ${x.speedUnits[ps.unit]}`
      : `${clock(ps.seconds)} ${x.paceUnits[ps.per]}`;
  };
  const isSpeed = paceOrSpeed(sport, 1000, 600, unit)?.kind === "speed";
  return {
    title: x.sportTitles[sport],
    columns: [t.table.date, c.name, c.distance, c.time, isSpeed ? c.speed : c.pace, c.heartRate],
    rows: newestFirst(rows).map((d) => ({
      date: d.date,
      key: d.id,
      cells: [
        d.name,
        dist(d.metres),
        duration(d.seconds / 60),
        paceOf(d),
        d.avgHr === null ? NONE : `${WHOLE.format(d.avgHr)} ${x.hrUnit}`,
      ],
    })),
    foot: rows.length
      ? [
          c.total,
          "",
          dist(rows.reduce((s, d) => s + d.metres, 0)),
          duration(rows.reduce((s, d) => s + d.seconds, 0) / 60),
          "",
          "",
        ]
      : null,
    csv: activitiesCsv(ctx),
  };
}

/** Heart-rate zones: a row a day with heart rate, below zone 1 too. */
export function zonesTable(days: ZoneDay[], ctx: Context): TableModel {
  const time = (s: number) => (s > 0 ? duration(s / 60) : NONE);
  const zoneSum = (z: number) => days.reduce((s, d) => s + (d.seconds[z] ?? 0), 0);
  return {
    title: x.sections.zones,
    columns: [t.table.date, x.below, ...[1, 2, 3, 4, 5].map((n) => x.zone(n))],
    rows: newestFirst(days).map((d) => ({
      date: d.date,
      cells: [time(d.below), ...d.seconds.map(time)],
    })),
    foot: days.length
      ? [
          c.total,
          time(days.reduce((s, d) => s + d.below, 0)),
          ...[0, 1, 2, 3, 4].map((z) => time(zoneSum(z))),
        ]
      : null,
    csv: activitiesCsv(ctx),
  };
}
