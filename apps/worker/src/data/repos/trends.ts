import {
  type AdaptiveWindow,
  adaptiveWindowRange,
  addDays,
  BUILT_IN_MEASUREMENT_KINDS,
  BUILT_IN_NUTRIENT_KEYS,
  type BuiltInNutrientKey,
  COLUMN_NUTRIENTS,
  categoryIdOf,
  customNutrientKey,
  type DayGoal,
  type DiaryRow,
  type EnergyTrendDay,
  type FastRow,
  type FastTrendRow,
  isMeasurementKind,
  LIMITS,
  localDateIn,
  type MeasurementRow,
  type MeasurementTrendResponse,
  type MeasureTrendRows,
  type MindfulKind,
  type MindfulnessRow,
  type MindfulTrendDay,
  type MoodRow,
  type MoodTrendDay,
  measurementKind,
  type NutrientTrendDay,
  type SleepRow,
  type SleepTrendDay,
  type TransferFile,
  type TransferRow,
  type WaterRow,
  type WaterTrendDay,
  type WeightRow,
  type WeightTrendResponse,
} from "@fitnessflare/schema";
import { and, asc, desc, eq, gte, isNotNull, isNull, lt, lte, type SQL, sql } from "drizzle-orm";
import type { SQLiteColumn, SQLiteTable } from "drizzle-orm/sqlite-core";
import {
  activities,
  calculationSettings,
  customNutrients,
  diaryEntries,
  fasts,
  foods,
  goalPresets,
  goalSets,
  mealTypes,
  measurementCategories,
  measurements,
  mindfulSessions,
  moodEntries,
  profiles,
  sleepSessions,
  waterEntries,
  weeklyGoalPlans,
  weightEntries,
  workouts,
} from "../core/schema";
import type { Scope } from "../core/scope";
import { dailyEnergyQuery, dayGoal, type GoalInputs, measuredOf } from "./diary";
import {
  type ExerciseActivityRow,
  type ExerciseWorkoutRow,
  exerciseByDay,
  exerciseQueries,
} from "./exerciseEnergy";
import type { CalculationRow, GoalRow, PlanRow, PresetRow } from "./goals";
import { activityFileRows, workoutFileRows } from "./trainingTrends";

// Trends on the server (T2.8; Phase 2 plan §7.2 and §7.4, feature spec §30).
// A section is a range in and a row a day out, each the member's own. Sums
// and means are worked out in SQL with `scope.query()`: each use says why,
// keeps every table to the profile with `own()`, and has its matrix case in
// `test/trends/trends.test.ts`. A day's goal is the day view's own
// `dayGoal()`, given the rows in force on that day, read once for the range
// in the same batch as the section. Nothing is kept in a totals table.

const between = (column: SQLiteColumn, from: string, to: string) =>
  and(gte(column, from), lte(column, to));

// ---------------------------------------------------------------------------
// The goal of each day of a range.

/**
 * Rows sorted by when they apply, for `inForce()`: by their date, then by
 * when they were last changed, as the day view's `orderBy` breaks a tie.
 */
function byDate<T>(rows: T[], date: (row: T) => string, updated: (row: T) => string): T[] {
  return [...rows].sort(
    (a, b) => date(a).localeCompare(date(b)) || updated(a).localeCompare(updated(b)),
  );
}

/** The last of rows sorted by `byDate()` whose date is on or before the day, or null. */
function inForce<T>(rows: readonly T[], date: (row: T) => string, day: string): T | null {
  let low = 0;
  let high = rows.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    // Cast: middle is within the list.
    if (date(rows[middle] as T) <= day) low = middle + 1;
    else high = middle;
  }
  return low === 0 ? null : (rows[low - 1] as T);
}

/**
 * The reads a range's goals come from: every dated row that can be in force
 * on a day of the range, and the custom nutrients. The weight and body fat
 * before the range are the latest one each, as the day view reads them.
 */
function goalReads(scope: Scope, from: string, to: string) {
  // The adaptive estimate of the range's first day reads the 28 days before it (T2.16).
  const lead = adaptiveWindowRange(from).from;
  return [
    scope.rows(customNutrients),
    scope.rows(profiles, lte(profiles.effectiveFrom, to)),
    scope.rows(weightEntries, between(weightEntries.localDate, lead, to)),
    scope
      .rows(weightEntries, lt(weightEntries.localDate, lead))
      .orderBy(desc(weightEntries.localDate))
      .limit(1),
    scope.rows(calculationSettings, lte(calculationSettings.effectiveFrom, to)),
    scope.rows(goalSets, isNull(goalSets.forDate), lte(goalSets.effectiveFrom, to)),
    scope.rows(goalSets, between(goalSets.forDate, from, to)),
    scope.rows(weeklyGoalPlans, lte(weeklyGoalPlans.effectiveFrom, to)),
    scope.rows(goalPresets, lte(goalPresets.effectiveFrom, to)),
    scope.rows(
      measurements,
      eq(measurements.kind, "bodyFat"),
      between(measurements.localDate, from, to),
    ),
    scope
      .rows(measurements, eq(measurements.kind, "bodyFat"), lt(measurements.localDate, from))
      .orderBy(desc(measurements.localDate))
      .limit(1),
    // Measured resting energy (T2.16): a few readings at most, all read.
    scope.rows(
      measurements,
      eq(measurements.kind, "restingEnergy"),
      lte(measurements.localDate, to),
    ),
    dailyEnergyQuery(scope, lead, to),
    // The range's training, for earning exercise energy back (T3.20).
    ...exerciseQueries(scope, from, to),
  ] as const;
}

/** The rows of a sorted list whose date is in [from, to], found by halving. */
function within<T>(rows: readonly T[], date: (row: T) => string, from: string, to: string): T[] {
  const first = (day: string) => {
    let low = 0;
    let high = rows.length;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (date(rows[middle] as T) < day) low = middle + 1;
      else high = middle;
    }
    return low;
  };
  const start = first(from);
  let end = start;
  while (end < rows.length && date(rows[end] as T) <= to) end++;
  return rows.slice(start, end);
}

type GoalReadRows = {
  -readonly [K in keyof ReturnType<typeof goalReads>]: Awaited<ReturnType<typeof goalReads>[K]>;
};

/** Each day's goal from the rows `goalReads()` gave: `dayGoal()` with the rows in force that day. */
function goalsFrom(rows: GoalReadRows): {
  own: ReadonlySet<string>;
  on: (day: string) => DayGoal;
} {
  const [custom, profileRows, weights, weightBefore, calcRows, usualRows, dayRows, planRows] = rows;
  const [, , , , , , , , presetRows, bodyFats, bodyFatBefore, restingRows, energyDays] = rows;
  const [, , , , , , , , , , , , , activityRows, workoutRows] = rows;
  const exerciseOn = exerciseByDay(
    activityRows as ExerciseActivityRow[],
    workoutRows as ExerciseWorkoutRow[],
  );
  const own = new Set(custom.map((row) => customNutrientKey(row.id)));
  const sortedProfiles = byDate(
    profileRows,
    (r) => r.effectiveFrom,
    (r) => r.updatedAt,
  );
  const sortedWeights = byDate(
    [...weightBefore, ...weights],
    (r) => r.localDate,
    (r) => r.updatedAt,
  );
  const sortedCalc = byDate(
    calcRows as CalculationRow[],
    (r) => r.effectiveFrom,
    (r) => r.updatedAt,
  );
  const sortedUsual = byDate(
    usualRows as GoalRow[],
    (r) => r.effectiveFrom,
    (r) => r.updatedAt,
  );
  const sortedPlans = byDate(
    planRows as PlanRow[],
    (r) => r.effectiveFrom,
    (r) => r.updatedAt,
  );
  const sortedFat = byDate(
    [...bodyFatBefore, ...bodyFats],
    (r) => r.localDate,
    (r) => r.updatedAt,
  );
  const sortedResting = byDate(
    restingRows,
    (r) => r.localDate,
    (r) => r.updatedAt,
  );
  const loggedDays = energyDays as { date: string; kcal: number }[];
  const dayGoals = new Map((dayRows as GoalRow[]).map((row) => [row.forDate as string, row]));
  const presets = presetRows as PresetRow[];
  const known = new Map<string, DayGoal>();
  // The 28 days before a day, as the day view reads them (T2.16).
  const windowOn = (day: string): AdaptiveWindow => {
    const { from: start, to: end } = adaptiveWindowRange(day);
    return {
      days: within(loggedDays, (d) => d.date, start, end),
      weights: within(sortedWeights, (r) => r.localDate, start, end).map((r) => ({
        date: r.localDate,
        kg: r.weightKg,
      })),
    };
  };
  return {
    own,
    on(day) {
      const seen = known.get(day);
      if (seen) return seen;
      const inputs: GoalInputs = {
        profile: inForce(sortedProfiles, (r) => r.effectiveFrom, day),
        weight: inForce(sortedWeights, (r) => r.localDate, day),
        calculation: inForce(sortedCalc, (r) => r.effectiveFrom, day),
        usual: inForce(sortedUsual, (r) => r.effectiveFrom, day),
        day: dayGoals.get(day) ?? null,
        plan: inForce(sortedPlans, (r) => r.effectiveFrom, day),
        presets,
        bodyFat: inForce(sortedFat, (r) => r.localDate, day)?.value ?? null,
        measuredResting: measuredOf(inForce(sortedResting, (r) => r.localDate, day)),
        adaptive: windowOn(day),
        exercise: exerciseOn(day),
      };
      const goal = dayGoal(day, own, inputs);
      known.set(day, goal);
      return goal;
    },
  };
}

/** A goal for one nutrient on a day, in its own unit, as Today reads it: the macros in grams. */
function nutrientGoal(goal: DayGoal, key: string): number | null {
  if (key === "energy") return goal.energy.target;
  if (key === "protein" || key === "carbs" || key === "fat") return goal.macros?.[key] ?? null;
  return goal.values.others.find((other) => other.key === key)?.amount ?? null;
}

// ---------------------------------------------------------------------------
// The sections.

/** The member's first day with a row of any kind: where "All" starts (feature spec §30.1). */
export async function firstTrendDay(scope: Scope): Promise<string | null> {
  const first = <T extends SQLiteTable>(table: T, column: SQLiteColumn) =>
    scope.rows(table).orderBy(asc(column)).limit(1);
  const found = await scope.read([
    first(diaryEntries, diaryEntries.localDate),
    first(waterEntries, waterEntries.localDate),
    first(weightEntries, weightEntries.localDate),
    first(measurements, measurements.localDate),
    first(sleepSessions, sleepSessions.localDate),
    first(moodEntries, moodEntries.localDate),
    first(fasts, fasts.localDate),
    first(mindfulSessions, mindfulSessions.localDate),
    // Training (T3.19): a finished workout not deleted, as its sections count them, and an activity.
    scope
      .rows(workouts, isNull(workouts.deletedAt), isNotNull(workouts.endedAt))
      .orderBy(asc(workouts.localDate))
      .limit(1),
    first(activities, activities.localDate),
  ]);
  const days = found.flatMap((rows) => rows.map((row) => (row as { localDate: string }).localDate));
  return days.length === 0 ? null : (days.sort()[0] ?? null);
}

/**
 * Energy and macros a day, against the goal each day really had. The sums
 * are an aggregate, which `rows()` cannot give; `own()` keeps them to the
 * profile. A day with no entry has no row.
 */
export async function energyTrend(scope: Scope, from: string, to: string) {
  const [sums, ...goalRows] = await scope.read([
    scope.query([diaryEntries], (db, own) =>
      db
        .select({
          date: diaryEntries.localDate,
          kcal: sql<number>`total(${diaryEntries.energyKcal})`,
          protein: sql<number>`total(${diaryEntries.proteinG})`,
          carbs: sql<number>`total(${diaryEntries.carbsG})`,
          fat: sql<number>`total(${diaryEntries.fatG})`,
        })
        .from(diaryEntries)
        .where(and(own(diaryEntries), between(diaryEntries.localDate, from, to)))
        .groupBy(diaryEntries.localDate)
        .orderBy(asc(diaryEntries.localDate)),
    ),
    ...goalReads(scope, from, to),
  ]);
  const goals = goalsFrom(goalRows as unknown as GoalReadRows);
  return sums.map((day): EnergyTrendDay => {
    const goal = goals.on(day.date);
    return { ...day, goalKcal: goal.energy.target, macroGoals: goal.macros };
  });
}

/** Whether a nutrient can be read: built in, or one of the member's own (feature spec §13.4). */
export async function nutrientKnown(scope: Scope, key: string): Promise<boolean> {
  if ((BUILT_IN_NUTRIENT_KEYS as string[]).includes(key)) return true;
  if (!key.startsWith("custom:")) return false;
  const row = await scope.rows(customNutrients, eq(customNutrients.id, key.slice(7))).get();
  return row !== undefined;
}

/** The JSON path of a nutrient in an entry's snapshot, its key quoted: `custom:` holds a colon. */
const nutrientPath = (key: string) => `$.nutrients.${JSON.stringify(key)}`;

/**
 * One nutrient a day, on the days an entry states it, against each day's
 * goal for it. The four kept in columns are summed from them; any other is
 * the snapshot's amount times the entry's factor, as the day view works an
 * entry's totals out. An aggregate, kept to the profile by `own()`.
 */
export async function nutrientTrend(scope: Scope, from: string, to: string, key: string) {
  const column = (
    {
      energy: diaryEntries.energyKcal,
      protein: diaryEntries.proteinG,
      carbs: diaryEntries.carbsG,
      fat: diaryEntries.fatG,
    } as Record<string, SQLiteColumn>
  )[key];
  const amount: SQL =
    column && (COLUMN_NUTRIENTS as readonly string[]).includes(key)
      ? sql`${column}`
      : sql`json_extract(${diaryEntries.basis}, ${nutrientPath(key)}) * ${diaryEntries.factor}`;
  const [sums, ...goalRows] = await scope.read([
    scope.query([diaryEntries], (db, own) =>
      db
        .select({
          date: diaryEntries.localDate,
          value: sql<number>`total(${amount})`,
          stated: sql<number>`count(${amount})`,
        })
        .from(diaryEntries)
        .where(and(own(diaryEntries), between(diaryEntries.localDate, from, to)))
        .groupBy(diaryEntries.localDate)
        .having(sql`count(${amount}) > 0`)
        .orderBy(asc(diaryEntries.localDate)),
    ),
    ...goalReads(scope, from, to),
  ]);
  const goals = goalsFrom(goalRows as unknown as GoalReadRows);
  return sums.map(
    (day): NutrientTrendDay => ({
      date: day.date,
      value: day.value,
      goal: nutrientGoal(goals.on(day.date), key),
    }),
  );
}

/** Water a day against each day's goal. An aggregate, kept to the profile by `own()`. */
export async function waterTrend(scope: Scope, from: string, to: string) {
  const [sums, ...goalRows] = await scope.read([
    scope.query([waterEntries], (db, own) =>
      db
        .select({ date: waterEntries.localDate, ml: sql<number>`total(${waterEntries.amountMl})` })
        .from(waterEntries)
        .where(and(own(waterEntries), between(waterEntries.localDate, from, to)))
        .groupBy(waterEntries.localDate)
        .orderBy(asc(waterEntries.localDate)),
    ),
    ...goalReads(scope, from, to),
  ]);
  const goals = goalsFrom(goalRows as unknown as GoalReadRows);
  return sums.map((day): WaterTrendDay => ({ ...day, goalMl: goals.on(day.date).values.waterMl }));
}

/**
 * The weights in the range, the six days before it for the smoothed line's
 * first days, and the goal weight of the profile in force on the range's
 * last day. One weight a day, so no aggregate.
 */
export async function weightTrend(
  scope: Scope,
  from: string,
  to: string,
): Promise<WeightTrendResponse> {
  const [rows, earlier, profile] = await scope.read([
    scope
      .rows(weightEntries, between(weightEntries.localDate, from, to))
      .orderBy(asc(weightEntries.localDate)),
    scope
      .rows(weightEntries, between(weightEntries.localDate, addDays(from, -6), addDays(from, -1)))
      .orderBy(asc(weightEntries.localDate)),
    scope
      .rows(profiles, lte(profiles.effectiveFrom, to))
      .orderBy(desc(profiles.effectiveFrom), desc(profiles.updatedAt))
      .limit(1),
  ]);
  const day = (row: (typeof rows)[number]) => ({ date: row.localDate, kg: row.weightKg });
  return {
    days: rows.map(day),
    leadIn: earlier.map(day),
    goalKg: profile[0]?.goalWeightKg ?? null,
  };
}

/** The order the kinds are offered in: built in, in their list's order, then categories in theirs. */
function kindOrder(categories: (typeof measurementCategories.$inferSelect)[]) {
  const order = new Map<string, number>(BUILT_IN_MEASUREMENT_KINDS.map((key, i) => [key, i]));
  const sorted = [...categories].sort(
    (a, b) => a.sort - b.sort || a.createdAt.localeCompare(b.createdAt),
  );
  for (const [i, category] of sorted.entries()) {
    order.set(`custom:${category.id}`, BUILT_IN_MEASUREMENT_KINDS.length + i);
  }
  return order;
}

/**
 * Measurements and vitals: the kinds with anything in the range, and one
 * kind's days. A deleted category's readings are stored and read as none
 * (feature spec §21). Counting by kind and the means a day are aggregates,
 * each kept to the profile by `own()`; a text category's texts are rows.
 */
export async function measurementTrend(
  scope: Scope,
  from: string,
  to: string,
  picked: string | undefined,
): Promise<MeasurementTrendResponse> {
  const inRange = between(measurements.localDate, from, to);
  const [kindRows, categories] = await scope.read([
    scope.query([measurements], (db, own) =>
      db
        .select({ kind: measurements.kind })
        .from(measurements)
        .where(and(own(measurements), inRange))
        .groupBy(measurements.kind),
    ),
    scope.rows(measurementCategories),
  ]);
  const order = kindOrder(categories);
  const kinds = kindRows
    .map((row) => row.kind)
    .filter((kind) => order.has(kind))
    .sort((a, b) => (order.get(a) ?? 0) - (order.get(b) ?? 0));
  const kind = picked ?? kinds[0] ?? null;
  if (kind === null || !isMeasurementKind(kind) || !order.has(kind)) {
    return { kinds, kind: picked ?? null, rows: picked ? emptyRows(picked, categories) : null };
  }
  return { kinds, kind, rows: await kindDays(scope, kind, from, to, categories) };
}

function shapeOf(
  kind: string,
  categories: (typeof measurementCategories.$inferSelect)[],
): MeasureTrendRows["shape"] {
  const categoryId = categoryIdOf(kind);
  if (categoryId === null) {
    return measurementKind(kind as Parameters<typeof measurementKind>[0]).pair ? "pair" : "line";
  }
  const category = categories.find((row) => row.id === categoryId);
  return category?.valueType === "text" ? "text" : "line";
}

function emptyRows(
  kind: string,
  categories: (typeof measurementCategories.$inferSelect)[],
): MeasureTrendRows | null {
  if (!isMeasurementKind(kind)) return null;
  const categoryId = categoryIdOf(kind);
  if (categoryId !== null && !categories.some((row) => row.id === categoryId)) return null;
  return { shape: shapeOf(kind, categories), days: [] } as MeasureTrendRows;
}

async function kindDays(
  scope: Scope,
  kind: string,
  from: string,
  to: string,
  categories: (typeof measurementCategories.$inferSelect)[],
): Promise<MeasureTrendRows> {
  const where = and(eq(measurements.kind, kind), between(measurements.localDate, from, to));
  const shape = shapeOf(kind, categories);
  if (shape === "text") {
    const rows = await scope
      .rows(measurements, where, isNotNull(measurements.text))
      .orderBy(
        asc(measurements.localDate),
        asc(sql`coalesce(${measurements.localTime}, '')`),
        asc(measurements.createdAt),
      );
    const days = new Map<string, string[]>();
    for (const row of rows) {
      days.set(row.localDate, [...(days.get(row.localDate) ?? []), row.text as string]);
    }
    return { shape, days: [...days].map(([date, texts]) => ({ date, texts })) };
  }
  if (shape === "pair") {
    const rows = await scope.query([measurements], (db, own) =>
      // Means a day, which `rows()` cannot give; kept to the profile by `own()`.
      db
        .select({
          date: measurements.localDate,
          systolic: sql<number>`avg(${measurements.value})`,
          diastolic: sql<number>`avg(${measurements.value2})`,
          count: sql<number>`count(*)`,
        })
        .from(measurements)
        .where(
          and(
            own(measurements),
            where,
            isNotNull(measurements.value),
            isNotNull(measurements.value2),
          ),
        )
        .groupBy(measurements.localDate)
        .orderBy(asc(measurements.localDate)),
    );
    return { shape, days: rows };
  }
  const rows = await scope.query([measurements], (db, own) =>
    // A day's mean, lowest, highest and count, which `rows()` cannot give; kept to the profile by `own()`.
    db
      .select({
        date: measurements.localDate,
        mean: sql<number>`avg(${measurements.value})`,
        low: sql<number>`min(${measurements.value})`,
        high: sql<number>`max(${measurements.value})`,
        count: sql<number>`count(*)`,
        estimated: sql<number>`max(${measurements.method} IS NOT NULL)`,
      })
      .from(measurements)
      .where(and(own(measurements), where, isNotNull(measurements.value)))
      .groupBy(measurements.localDate)
      .orderBy(asc(measurements.localDate)),
  );
  return { shape, days: rows.map((row) => ({ ...row, estimated: row.estimated === 1 })) };
}

/** A session's length in minutes, from its two moments, as `minutesBetween()` works it out. */
const sessionMinutes = sql`(unixepoch(${sleepSessions.endedAt}, 'subsec') - unixepoch(${sleepSessions.startedAt}, 'subsec')) / 60.0`;

/**
 * Sleep a day woken: the total of its sessions, time asleep where a session
 * gives it and its length where not, and the stages' minutes where a night
 * has them. An aggregate, kept to the profile by `own()`.
 */
export async function sleepTrend(scope: Scope, from: string, to: string) {
  const rows = await scope.query([sleepSessions], (db, own) =>
    db
      .select({
        date: sleepSessions.localDate,
        minutes: sql<number>`total(coalesce(${sleepSessions.asleepMinutes}, ${sessionMinutes}))`,
        // A night has stages when it gives light, deep or REM minutes. Minutes awake
        // alone (a tracker's summary, an import) are no breakdown: such a night is
        // drawn by its total, as Trends would otherwise stack its awake minutes alone.
        staged: sql<number>`count(coalesce(${sleepSessions.lightMinutes}, ${sleepSessions.deepMinutes}, ${sleepSessions.remMinutes}))`,
        awake: sql<number>`total(${sleepSessions.awakeMinutes})`,
        light: sql<number>`total(${sleepSessions.lightMinutes})`,
        deep: sql<number>`total(${sleepSessions.deepMinutes})`,
        rem: sql<number>`total(${sleepSessions.remMinutes})`,
      })
      .from(sleepSessions)
      .where(and(own(sleepSessions), between(sleepSessions.localDate, from, to)))
      .groupBy(sleepSessions.localDate)
      .orderBy(asc(sleepSessions.localDate)),
  );
  return rows.map(
    ({ date, minutes, staged, awake, light, deep, rem }): SleepTrendDay => ({
      date,
      minutes,
      stages: staged > 0 ? { awake, light, deep, rem } : null,
    }),
  );
}

/**
 * A day's means of mood and energy, on days with either. An entry of tags
 * or a note alone has neither and adds nothing. An aggregate, kept to the
 * profile by `own()`.
 */
export async function moodTrend(scope: Scope, from: string, to: string): Promise<MoodTrendDay[]> {
  return await scope.query([moodEntries], (db, own) =>
    db
      .select({
        date: moodEntries.localDate,
        mood: sql<number | null>`avg(${moodEntries.mood})`,
        energy: sql<number | null>`avg(${moodEntries.energy})`,
      })
      .from(moodEntries)
      .where(and(own(moodEntries), between(moodEntries.localDate, from, to)))
      .groupBy(moodEntries.localDate)
      .having(sql`count(${moodEntries.mood}) + count(${moodEntries.energy}) > 0`)
      .orderBy(asc(moodEntries.localDate)),
  );
}

/**
 * Each ended fast, on the day it ended in the member's time zone, with its
 * length and target in minutes. A fast lasts at most 30 days, so one that
 * ends in the range started at most 30 days before it.
 */
export async function fastingTrend(
  scope: Scope,
  from: string,
  to: string,
  timeZone: string,
): Promise<FastTrendRow[]> {
  const rows = await scope
    .rows(fasts, between(fasts.localDate, addDays(from, -31), to), isNotNull(fasts.endedAt))
    .orderBy(asc(fasts.endedAt));
  return rows.flatMap((row) => {
    const ended = new Date(row.endedAt as string);
    const date = localDateIn(timeZone, ended);
    if (date < from || date > to) return [];
    return [
      {
        id: row.id,
        date,
        minutes: (ended.getTime() - new Date(row.startedAt).getTime()) / 60_000,
        targetMinutes: row.targetHours === null ? null : row.targetHours * 60,
      },
    ];
  });
}

/** Mindfulness minutes a day. An aggregate, kept to the profile by `own()`. */
export async function mindfulnessTrend(
  scope: Scope,
  from: string,
  to: string,
): Promise<MindfulTrendDay[]> {
  return await scope.query([mindfulSessions], (db, own) =>
    db
      .select({
        date: mindfulSessions.localDate,
        minutes: sql<number>`total(${mindfulSessions.minutes})`,
      })
      .from(mindfulSessions)
      .where(and(own(mindfulSessions), between(mindfulSessions.localDate, from, to)))
      .groupBy(mindfulSessions.localDate)
      .orderBy(asc(mindfulSessions.localDate)),
  );
}

// ---------------------------------------------------------------------------
// The CSV downloads (Phase 2 plan §7.4): this app's own format, a page at a time.

/**
 * A file's rows in a range, read `LIMITS.csvPageRows` at a time in a fixed
 * order and turned into the format's rows, so a download of ten years never
 * holds them all. Each page starts after the last row of the one before:
 * `after` gives the condition, from that row.
 */
async function* pages<R, T>(
  read: (after: R | null) => Promise<R[]>,
  map: (rows: R[]) => T[] | Promise<T[]>,
): AsyncGenerator<T> {
  let after: R | null = null;
  for (;;) {
    const rows = await read(after);
    for (const row of await map(rows)) yield row;
    if (rows.length < LIMITS.csvPageRows) return;
    after = rows[rows.length - 1] as R;
  }
}

/** `(date, id) > (the last row's)`: the next page in (date, id) order. */
const after2 = (
  date: SQLiteColumn,
  id: SQLiteColumn,
  row: { localDate: string; id: string } | null,
) => (row === null ? undefined : sql`(${date}, ${id}) > (${row.localDate}, ${row.id})`);

const nonEmpty = (text: string | null) => (text === null || text === "" ? null : text);

/** What an entry came to in the built-in nutrients: the format has no column for a member's own. */
function builtInTotals(basis: string, factor: number): DiaryRow["nutrients"] {
  const stored = JSON.parse(basis) as { nutrients?: Record<string, number> };
  const out: Record<string, number> = {};
  for (const [key, value] of Object.entries(stored.nutrients ?? {})) {
    if ((BUILT_IN_NUTRIENT_KEYS as string[]).includes(key) && typeof value === "number") {
      out[key as BuiltInNutrientKey] = value * factor;
    }
  }
  return out;
}

function diaryRows(
  scope: Scope,
  from: string,
  to: string,
  linkFoods: boolean,
): AsyncGenerator<DiaryRow> {
  type Row = typeof diaryEntries.$inferSelect;
  let names: Map<string, string> | null = null;
  return pages<Row, DiaryRow>(
    (last) =>
      scope
        .rows(
          diaryEntries,
          between(diaryEntries.localDate, from, to),
          last === null
            ? undefined
            : sql`(${diaryEntries.localDate}, ${diaryEntries.sort}, ${diaryEntries.id}) > (${last.localDate}, ${last.sort}, ${last.id})`,
        )
        .orderBy(asc(diaryEntries.localDate), asc(diaryEntries.sort), asc(diaryEntries.id))
        .limit(LIMITS.csvPageRows),
    async (rows) => {
      names ??= new Map((await scope.rows(mealTypes)).map((row) => [row.id, row.name]));
      const meals = names;
      // In a whole export, an entry names its food in the foods file when the
      // member made it; a household food of another member is never named.
      const own = linkFoods ? await ownFoodIds(scope, rows) : new Set<string>();
      return rows.map((row) => {
        const fromMeal = row.mealServings === null ? null : row.mealName;
        return {
          date: row.localDate,
          meal: meals.get(row.mealTypeId) ?? "",
          food: row.name,
          brand: row.brand,
          amount: row.quantity,
          unit: row.unitLabel,
          // A reference within one export; a download of one file has no foods to name.
          foodId: row.foodId !== null && own.has(row.foodId) ? row.foodId : null,
          fromMeal,
          mealServings: fromMeal === null ? null : row.mealServings,
          loggedAt: row.loggedAt,
          note: nonEmpty(row.note),
          nutrients: builtInTotals(row.basis, row.factor),
        };
      });
    },
  );
}

/** Which of a page's foods the member made: only those are in an export's foods file. */
async function ownFoodIds(
  scope: Scope,
  rows: readonly { foodId: string | null }[],
): Promise<Set<string>> {
  const ids = [...new Set(rows.flatMap((row) => (row.foodId === null ? [] : [row.foodId])))];
  if (ids.length === 0) return new Set();
  const found = await scope
    .rows(foods, sql`${foods.id} IN (SELECT value FROM json_each(${JSON.stringify(ids)}))`)
    .then((own) => own.map((food) => food.id));
  return new Set(found);
}

function waterRows(scope: Scope, from: string, to: string): AsyncGenerator<WaterRow> {
  return pages(
    (last: typeof waterEntries.$inferSelect | null) =>
      scope
        .rows(
          waterEntries,
          between(waterEntries.localDate, from, to),
          after2(waterEntries.localDate, waterEntries.id, last),
        )
        .orderBy(asc(waterEntries.localDate), asc(waterEntries.id))
        .limit(LIMITS.csvPageRows),
    (rows) =>
      rows.map((row) => ({ date: row.localDate, amountMl: row.amountMl, loggedAt: row.loggedAt })),
  );
}

function weightRows(scope: Scope, from: string, to: string): AsyncGenerator<WeightRow> {
  return pages(
    (last: typeof weightEntries.$inferSelect | null) =>
      scope
        .rows(
          weightEntries,
          between(weightEntries.localDate, from, to),
          after2(weightEntries.localDate, weightEntries.id, last),
        )
        .orderBy(asc(weightEntries.localDate), asc(weightEntries.id))
        .limit(LIMITS.csvPageRows),
    (rows) => rows.map((row) => ({ date: row.localDate, weightKg: row.weightKg })),
  );
}

function measurementRows(
  scope: Scope,
  from: string,
  to: string,
  kind: string | undefined,
): AsyncGenerator<MeasurementRow> {
  let categories: Map<string, typeof measurementCategories.$inferSelect> | null = null;
  return pages(
    (last: typeof measurements.$inferSelect | null) =>
      scope
        .rows(
          measurements,
          between(measurements.localDate, from, to),
          kind === undefined ? undefined : eq(measurements.kind, kind),
          after2(measurements.localDate, measurements.id, last),
        )
        .orderBy(asc(measurements.localDate), asc(measurements.id))
        .limit(LIMITS.csvPageRows),
    async (rows) => {
      categories ??= new Map((await scope.rows(measurementCategories)).map((row) => [row.id, row]));
      const known = categories;
      return rows.flatMap((row): MeasurementRow[] => {
        const common = {
          date: row.localDate,
          time: row.localTime,
          value: row.value,
          value2: row.value2,
          text: row.text,
          note: nonEmpty(row.note),
        };
        const categoryId = categoryIdOf(row.kind);
        if (categoryId === null) {
          const built = row.kind as Parameters<typeof measurementKind>[0];
          return [
            {
              ...common,
              kind: built,
              category: null,
              unit: measurementKind(built).storedUnit,
              method: row.method as MeasurementRow["method"],
            },
          ];
        }
        // A deleted category's readings are read as none (feature spec §21).
        const category = known.get(categoryId);
        if (!category) return [];
        return [
          {
            ...common,
            kind: null,
            category: category.name,
            unit: nonEmpty(category.unit),
            method: null,
          },
        ];
      });
    },
  );
}

function sleepRows(scope: Scope, from: string, to: string): AsyncGenerator<SleepRow> {
  return pages(
    (last: typeof sleepSessions.$inferSelect | null) =>
      scope
        .rows(
          sleepSessions,
          between(sleepSessions.localDate, from, to),
          after2(sleepSessions.localDate, sleepSessions.id, last),
        )
        .orderBy(asc(sleepSessions.localDate), asc(sleepSessions.id))
        .limit(LIMITS.csvPageRows),
    (rows) =>
      rows.map((row) => ({
        date: row.localDate,
        startedAt: row.startedAt,
        endedAt: row.endedAt,
        asleepMinutes: row.asleepMinutes,
        awakeMinutes: row.awakeMinutes,
        lightMinutes: row.lightMinutes,
        deepMinutes: row.deepMinutes,
        remMinutes: row.remMinutes,
        stages: row.stages === null ? null : JSON.parse(row.stages),
        note: nonEmpty(row.note),
      })),
  );
}

function moodRows(scope: Scope, from: string, to: string): AsyncGenerator<MoodRow> {
  return pages(
    (last: typeof moodEntries.$inferSelect | null) =>
      scope
        .rows(
          moodEntries,
          between(moodEntries.localDate, from, to),
          after2(moodEntries.localDate, moodEntries.id, last),
        )
        .orderBy(asc(moodEntries.localDate), asc(moodEntries.id))
        .limit(LIMITS.csvPageRows),
    (rows) =>
      rows.map((row) => {
        const tags = JSON.parse(row.tags) as string[];
        return {
          date: row.localDate,
          time: row.localTime,
          mood: row.mood,
          energy: row.energy,
          tags: tags.length === 0 ? null : tags,
          note: nonEmpty(row.note),
        };
      }),
  );
}

function fastRows(scope: Scope, from: string, to: string): AsyncGenerator<FastRow> {
  return pages(
    (last: typeof fasts.$inferSelect | null) =>
      scope
        .rows(fasts, between(fasts.localDate, from, to), after2(fasts.localDate, fasts.id, last))
        .orderBy(asc(fasts.localDate), asc(fasts.id))
        .limit(LIMITS.csvPageRows),
    (rows) =>
      rows.map((row) => ({
        date: row.localDate,
        startedAt: row.startedAt,
        endedAt: row.endedAt,
        targetHours: row.targetHours,
        note: nonEmpty(row.note),
      })),
  );
}

function mindfulnessRows(scope: Scope, from: string, to: string): AsyncGenerator<MindfulnessRow> {
  return pages(
    (last: typeof mindfulSessions.$inferSelect | null) =>
      scope
        .rows(
          mindfulSessions,
          between(mindfulSessions.localDate, from, to),
          after2(mindfulSessions.localDate, mindfulSessions.id, last),
        )
        .orderBy(asc(mindfulSessions.localDate), asc(mindfulSessions.id))
        .limit(LIMITS.csvPageRows),
    (rows) =>
      rows.map((row) => ({
        date: row.localDate,
        time: row.localTime,
        minutes: row.minutes,
        kind: row.kind as MindfulKind,
        note: nonEmpty(row.note),
      })),
  );
}

/**
 * A file's rows in a range, as this app's own CSV format holds them
 * (`transfer.ts`), oldest first, for a download to write as it reads.
 * `kind` narrows the measurements file to one kind.
 */
export function transferRows<F extends TransferFile>(
  scope: Scope,
  file: F,
  from: string,
  to: string,
  kind?: string,
  /** A whole export: a diary row names its food when the member made it. */
  linkFoods = false,
): AsyncGenerator<TransferRow<F>> {
  const rows: Record<
    Exclude<TransferFile, "foods" | "exercises">,
    () => AsyncGenerator<unknown>
  > = {
    diary: () => diaryRows(scope, from, to, linkFoods),
    water: () => waterRows(scope, from, to),
    weight: () => weightRows(scope, from, to),
    measurements: () => measurementRows(scope, from, to, kind),
    sleep: () => sleepRows(scope, from, to),
    mood: () => moodRows(scope, from, to),
    fasts: () => fastRows(scope, from, to),
    mindfulness: () => mindfulnessRows(scope, from, to),
    // A whole export names a member's own exercise beside the exercises file (T3.26).
    workouts: () => workoutFileRows(scope, from, to, linkFoods),
    activities: () => activityFileRows(scope, from, to),
  };
  if (file === "foods" || file === "exercises") {
    throw new Error("Foods and exercises are not dated: the export writes them (T2.17, T3.26)");
  }
  // Cast: each reader gives its own file's rows.
  return rows[file as Exclude<TransferFile, "foods" | "exercises">]() as AsyncGenerator<
    TransferRow<F>
  >;
}

/** The table each file is read from, for its route's guard. */
export const TRANSFER_TABLES = {
  diary: "diary_entries",
  water: "water_entries",
  weight: "weight_entries",
  measurements: "measurements",
  sleep: "sleep_sessions",
  mood: "mood_entries",
  fasts: "fasts",
  mindfulness: "mindful_sessions",
} as const;
