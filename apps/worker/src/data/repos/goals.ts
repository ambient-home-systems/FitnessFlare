import {
  ageOn,
  CalculationSettings,
  exerciseWithAdaptive,
  type Goal,
  type GoalPreset,
  type GoalSource,
  GoalValues,
  type HeldSetting,
  LIMITS,
  type PutCalculationSettingsRequest,
  type PutDayGoalRequest,
  type PutGoalPresetRequest,
  type PutGoalRequest,
  type PutWeeklyPlanRequest,
  type StoredCalculationSettings,
  settingsNotOffered,
  WEEKDAYS,
  WeekDays,
  type WeeklyPlan,
  weekdayOf,
} from "@fitnessflare/schema";
import { asc, desc, eq, isNull, lte } from "drizzle-orm";
import {
  calculationSettings,
  goalPresets,
  goalSets,
  profiles,
  weeklyGoalPlans,
} from "../core/schema";
import type { Scope } from "../core/scope";
import { foreignCustomKeys, ownCustomKeys } from "./nutrients";
import type { CreateResult, UpdateResult } from "./water";

// Goals (T1.14; implementation plan §6.2, feature spec §10 and §11). Every
// row that decides a day's target is dated, and the one in force on a day is
// the latest from on or before it, so a change applies from the day it names
// and earlier days keep what they had. Each is the member's own.

export type GoalRow = typeof goalSets.$inferSelect;
export type PresetRow = typeof goalPresets.$inferSelect;
export type PlanRow = typeof weeklyGoalPlans.$inferSelect;
export type CalculationRow = typeof calculationSettings.$inferSelect;

type GoalColumnsRow = Pick<
  GoalRow,
  "energyKcal" | "macroMode" | "protein" | "carbs" | "fat" | "nutrients" | "waterMl"
>;

/** A row's goal, checked against the shared schema on the way out as on the way in. */
export function valuesOf(row: GoalColumnsRow): GoalValues {
  return GoalValues.parse({
    energy:
      row.energyKcal === null ? { kind: "calculated" } : { kind: "typed", kcal: row.energyKcal },
    macroMode: row.macroMode,
    macros: { protein: row.protein, carbs: row.carbs, fat: row.fat },
    others: JSON.parse(row.nutrients),
    waterMl: row.waterMl,
  });
}

function columnsOf(values: GoalValues) {
  return {
    energyKcal: values.energy.kind === "typed" ? values.energy.kcal : null,
    macroMode: values.macroMode,
    protein: values.macros.protein,
    carbs: values.macros.carbs,
    fat: values.macros.fat,
    nutrients: JSON.stringify(values.others),
    waterMl: values.waterMl,
  };
}

/** A goal's other nutrients without the custom ones the member no longer has (feature spec §13.4). */
export function withOwnNutrients(values: GoalValues, own: ReadonlySet<string>): GoalValues {
  return {
    ...values,
    others: values.others.filter((other) => foreignCustomKeys([other.key], own).length === 0),
  };
}

/** Refusals a goal's write can meet. */
export type GoalRefusal =
  | { refused: "unknown_nutrient"; keys: string[] }
  | { refused: "no_preset" }
  | { refused: "too_many" }
  | { refused: "not_offered"; fields: HeldSetting[] }
  | { refused: "exercise_with_adaptive" };

async function checkNutrients(scope: Scope, values: GoalValues): Promise<GoalRefusal | null> {
  const keys = foreignCustomKeys(
    values.others.map((other) => other.key),
    await ownCustomKeys(scope),
  );
  return keys.length > 0 ? { refused: "unknown_nutrient", keys } : null;
}

// ---------------------------------------------------------------------------
// The usual goal and a day's goal: `goal_sets`.

export function toGoal(row: GoalRow): Goal {
  return {
    id: row.id,
    effectiveFrom: row.effectiveFrom,
    forDate: row.forDate,
    presetId: row.presetId,
    values: valuesOf(row),
    version: row.version,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

/** The usual goal in force on a day: the latest from on or before it, not one set for a single day. */
export async function usualGoalOn(scope: Scope, localDate: string): Promise<Goal | null> {
  const row = await scope
    .rows(goalSets, isNull(goalSets.forDate), lte(goalSets.effectiveFrom, localDate))
    .orderBy(desc(goalSets.effectiveFrom), desc(goalSets.updatedAt))
    .get();
  return row ? toGoal(row) : null;
}

/** The goal set for one day, or null. */
export async function dayGoalOn(scope: Scope, localDate: string): Promise<Goal | null> {
  const row = await scope.rows(goalSets, eq(goalSets.forDate, localDate)).get();
  return row ? toGoal(row) : null;
}

export async function listGoalSets(scope: Scope): Promise<Goal[]> {
  return (await scope.rows(goalSets).orderBy(asc(goalSets.effectiveFrom))).map(toGoal);
}

export async function getGoalSet(scope: Scope, id: string): Promise<Goal | null> {
  const row = await scope.rows(goalSets, eq(goalSets.id, id)).get();
  return row ? toGoal(row) : null;
}

/**
 * Saves the usual goal from a day. With a version it changes that row; without,
 * it makes one with the client's ID, so the days before keep their goal. A
 * goal made from a preset names it, and keeps its own numbers.
 */
export async function putGoal(
  scope: Scope,
  input: PutGoalRequest,
): Promise<CreateResult<Goal> | UpdateResult<Goal> | GoalRefusal> {
  scope.mustWrite(goalSets);
  const refusal = await checkNutrients(scope, input.values);
  if (refusal) return refusal;
  if (input.presetId !== null) {
    const preset = await scope.rows(goalPresets, eq(goalPresets.presetId, input.presetId)).get();
    if (!preset) return { refused: "no_preset" };
  }
  const values = {
    effectiveFrom: input.effectiveFrom,
    forDate: null,
    presetId: input.presetId,
    ...columnsOf(input.values),
  };
  if (input.version !== undefined) {
    const [updated] = await scope.write([scope.update(goalSets, input.id, input.version, values)]);
    const row = updated[0];
    if (row) return { updated: toGoal(row) };
    const current = await getGoalSet(scope, input.id);
    return current && current.forDate === null ? { stale: current } : null;
  }
  const [inserted] = await scope.write([scope.insert(goalSets, { id: input.id, ...values })]);
  const made = inserted[0];
  if (made) return { created: toGoal(made) };
  const existing = await getGoalSet(scope, input.id);
  return existing ? { existing } : { idTaken: true };
}

/**
 * Sets the goal for one day, which wins over the weekly plan and the usual
 * goal. One a day: making a second answers the one there as stale, so the
 * client sends its version.
 */
export async function putDayGoal(
  scope: Scope,
  localDate: string,
  input: PutDayGoalRequest,
): Promise<CreateResult<Goal> | UpdateResult<Goal> | GoalRefusal> {
  scope.mustWrite(goalSets);
  const refusal = await checkNutrients(scope, input.values);
  if (refusal) return refusal;
  const values = {
    effectiveFrom: localDate,
    forDate: localDate,
    presetId: null,
    ...columnsOf(input.values),
  };
  if (input.version !== undefined) {
    const [updated] = await scope.write([scope.update(goalSets, input.id, input.version, values)]);
    const row = updated[0];
    if (row) return { updated: toGoal(row) };
    const current = await dayGoalOn(scope, localDate);
    return current ? { stale: current } : null;
  }
  const [inserted] = await scope.write([
    scope.insert(goalSets, { id: input.id, ...values }, { onConflict: "any" }),
  ]);
  const made = inserted[0];
  if (made) return { created: toGoal(made) };
  const existing = await getGoalSet(scope, input.id);
  if (existing) return existing.forDate === localDate ? { existing } : { idTaken: true };
  const there = await dayGoalOn(scope, localDate);
  return there ? { stale: there } : { idTaken: true };
}

/** Removes the goal set for a day; the day goes back to the plan or the usual goal. */
export async function deleteDayGoal(scope: Scope, localDate: string): Promise<void> {
  scope.mustWrite(goalSets);
  const there = await dayGoalOn(scope, localDate);
  if (there) await scope.write([scope.remove(goalSets, there.id)]);
}

export async function deleteGoalSet(scope: Scope, id: string): Promise<void> {
  scope.mustWrite(goalSets);
  await scope.write([scope.remove(goalSets, id)]);
}

// ---------------------------------------------------------------------------
// Presets: `goal_presets`, as dated versions.

function toPreset(row: PresetRow): GoalPreset {
  return {
    id: row.presetId,
    versionId: row.id,
    effectiveFrom: row.effectiveFrom,
    name: row.name,
    values: valuesOf(row),
    version: row.version,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

/**
 * Each preset as it is on a day, from its versions: the latest from on or
 * before the day, left out when that version is the one that deleted it.
 * Presets are in the order they were first made. Pure, for the day view too.
 */
export function presetsFrom(rows: PresetRow[], localDate: string): GoalPreset[] {
  const latest = new Map<string, PresetRow>();
  const first = new Map<string, string>();
  for (const row of rows) {
    if (row.effectiveFrom > localDate) continue;
    const seen = latest.get(row.presetId);
    if (
      !seen ||
      row.effectiveFrom > seen.effectiveFrom ||
      (row.effectiveFrom === seen.effectiveFrom && row.updatedAt > seen.updatedAt)
    ) {
      latest.set(row.presetId, row);
    }
    const made = first.get(row.presetId);
    if (made === undefined || row.createdAt < made) first.set(row.presetId, row.createdAt);
  }
  return [...latest.values()]
    .filter((row) => !row.deleted)
    .sort(
      (a, b) =>
        (first.get(a.presetId) ?? "").localeCompare(first.get(b.presetId) ?? "") ||
        a.presetId.localeCompare(b.presetId),
    )
    .map(toPreset);
}

/** The member's presets as they are on a day. */
export async function presetsOn(scope: Scope, localDate: string): Promise<GoalPreset[]> {
  return presetsFrom(
    await scope.rows(goalPresets, lte(goalPresets.effectiveFrom, localDate)),
    localDate,
  );
}

/**
 * Saves a preset from a day. With a version it changes that version's row
 * (`versionId`, which must be this preset's); without, it makes a version
 * with the client's `versionId`. A new preset is refused past
 * `LIMITS.goalPresets`. Another version already on that day answers stale,
 * so the client sends its version.
 */
export async function putPreset(
  scope: Scope,
  presetId: string,
  input: PutGoalPresetRequest,
): Promise<CreateResult<GoalPreset> | UpdateResult<GoalPreset> | GoalRefusal> {
  scope.mustWrite(goalPresets);
  const refusal = await checkNutrients(scope, input.values);
  if (refusal) return refusal;
  const values = { name: input.name, deleted: false, ...columnsOf(input.values) };
  if (input.version !== undefined) {
    const current = await scope.rows(goalPresets, eq(goalPresets.id, input.versionId)).get();
    if (!current || current.presetId !== presetId || current.deleted) return null;
    const [updated] = await scope.write([
      scope.update(goalPresets, input.versionId, input.version, values),
    ]);
    const row = updated[0];
    return row ? { updated: toPreset(row) } : { stale: toPreset(current) };
  }
  const versions = await scope.rows(goalPresets);
  const same = versions.find((row) => row.id === input.versionId);
  if (same) return same.presetId === presetId ? { existing: toPreset(same) } : { idTaken: true };
  const isNew = !versions.some((row) => row.presetId === presetId);
  if (isNew && presetsFrom(versions, input.effectiveFrom).length >= LIMITS.goalPresets) {
    return { refused: "too_many" };
  }
  const [inserted] = await scope.write([
    scope.insert(
      goalPresets,
      { id: input.versionId, presetId, effectiveFrom: input.effectiveFrom, ...values },
      { onConflict: "any" },
    ),
  ]);
  const made = inserted[0];
  if (made) return { created: toPreset(made) };
  const there = await scope
    .rows(
      goalPresets,
      eq(goalPresets.presetId, presetId),
      eq(goalPresets.effectiveFrom, input.effectiveFrom),
    )
    .get();
  return there ? { stale: toPreset(there) } : { idTaken: true };
}

/**
 * Deletes a preset from a day (feature spec §10.3): a version that marks it
 * deleted, so days before keep it and the weekly plan's days that used it go
 * back to the usual goal from then. Deleting one already gone does nothing.
 */
export async function deletePreset(
  scope: Scope,
  presetId: string,
  localDate: string,
  newVersionId: string,
): Promise<void> {
  scope.mustWrite(goalPresets);
  const versions = await scope.rows(goalPresets, eq(goalPresets.presetId, presetId));
  const onDay = versions.find((row) => row.effectiveFrom === localDate);
  if (onDay) {
    if (!onDay.deleted) {
      await scope.write([scope.update(goalPresets, onDay.id, onDay.version, { deleted: true })]);
    }
    return;
  }
  const before = versions
    .filter((row) => row.effectiveFrom < localDate)
    .sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom))[0];
  if (!before || before.deleted) return;
  await scope.write([
    scope.insert(
      goalPresets,
      {
        id: newVersionId,
        presetId,
        effectiveFrom: localDate,
        name: before.name,
        ...columnsOf(valuesOf(before)),
        deleted: true,
      },
      { onConflict: "any" },
    ),
  ]);
}

export async function listPresetRows(scope: Scope): Promise<GoalPreset[]> {
  return (await scope.rows(goalPresets)).map(toPreset);
}

export async function getPresetRow(scope: Scope, id: string): Promise<GoalPreset | null> {
  const row = await scope.rows(goalPresets, eq(goalPresets.id, id)).get();
  return row ? toPreset(row) : null;
}

export async function updatePresetRow(
  scope: Scope,
  id: string,
  version: number,
  name: string,
): Promise<GoalPreset | null> {
  scope.mustWrite(goalPresets);
  const [updated] = await scope.write([scope.update(goalPresets, id, version, { name })]);
  return updated[0] ? toPreset(updated[0]) : null;
}

export async function removePresetRow(scope: Scope, id: string): Promise<void> {
  scope.mustWrite(goalPresets);
  await scope.write([scope.remove(goalPresets, id)]);
}

// ---------------------------------------------------------------------------
// The weekly plan: `weekly_goal_plans`, dated.

export function toPlan(row: PlanRow): WeeklyPlan {
  return {
    id: row.id,
    effectiveFrom: row.effectiveFrom,
    startDate: row.startDate,
    days: WeekDays.parse(JSON.parse(row.days)),
    active: row.active,
    version: row.version,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

/** The plan in force on a day, on or off; null before one is saved. */
export async function planOn(scope: Scope, localDate: string): Promise<WeeklyPlan | null> {
  const row = await scope
    .rows(weeklyGoalPlans, lte(weeklyGoalPlans.effectiveFrom, localDate))
    .orderBy(desc(weeklyGoalPlans.effectiveFrom), desc(weeklyGoalPlans.updatedAt))
    .get();
  return row ? toPlan(row) : null;
}

export async function listPlans(scope: Scope): Promise<WeeklyPlan[]> {
  return (await scope.rows(weeklyGoalPlans)).map(toPlan);
}

export async function getPlan(scope: Scope, id: string): Promise<WeeklyPlan | null> {
  const row = await scope.rows(weeklyGoalPlans, eq(weeklyGoalPlans.id, id)).get();
  return row ? toPlan(row) : null;
}

/**
 * Saves the weekly plan from a day. Each day it names must be one of the
 * member's presets as they are that day. With a version it changes that row;
 * without, it makes one, so the days before keep the plan they had.
 */
export async function putPlan(
  scope: Scope,
  input: PutWeeklyPlanRequest,
): Promise<CreateResult<WeeklyPlan> | UpdateResult<WeeklyPlan> | GoalRefusal> {
  scope.mustWrite(weeklyGoalPlans);
  const live = new Set((await presetsOn(scope, input.effectiveFrom)).map((preset) => preset.id));
  if (WEEKDAYS.some((day) => input.days[day] !== null && !live.has(input.days[day] as string))) {
    return { refused: "no_preset" };
  }
  const values = {
    effectiveFrom: input.effectiveFrom,
    startDate: input.startDate,
    days: JSON.stringify(input.days),
    active: input.active,
  };
  if (input.version !== undefined) {
    const [updated] = await scope.write([
      scope.update(weeklyGoalPlans, input.id, input.version, values),
    ]);
    if (updated[0]) return { updated: toPlan(updated[0]) };
    const current = await getPlan(scope, input.id);
    return current ? { stale: current } : null;
  }
  const [inserted] = await scope.write([
    scope.insert(weeklyGoalPlans, { id: input.id, ...values }),
  ]);
  if (inserted[0]) return { created: toPlan(inserted[0]) };
  const existing = await getPlan(scope, input.id);
  return existing ? { existing } : { idTaken: true };
}

export async function deletePlan(scope: Scope, id: string): Promise<void> {
  scope.mustWrite(weeklyGoalPlans);
  await scope.write([scope.remove(weeklyGoalPlans, id)]);
}

// ---------------------------------------------------------------------------
// Calculation settings: `calculation_settings`, dated.

/** A row's settings, checked against the shared schema on the way out as on the way in. */
export function toCalculation(row: CalculationRow): StoredCalculationSettings {
  return {
    id: row.id,
    effectiveFrom: row.effectiveFrom,
    settings: CalculationSettings.parse(JSON.parse(row.settings)),
    version: row.version,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export async function calculationOn(
  scope: Scope,
  localDate: string,
): Promise<StoredCalculationSettings | null> {
  const row = await scope
    .rows(calculationSettings, lte(calculationSettings.effectiveFrom, localDate))
    .orderBy(desc(calculationSettings.effectiveFrom), desc(calculationSettings.updatedAt))
    .get();
  return row ? toCalculation(row) : null;
}

export async function listCalculations(scope: Scope): Promise<StoredCalculationSettings[]> {
  return (await scope.rows(calculationSettings)).map(toCalculation);
}

export async function getCalculation(
  scope: Scope,
  id: string,
): Promise<StoredCalculationSettings | null> {
  const row = await scope.rows(calculationSettings, eq(calculationSettings.id, id)).get();
  return row ? toCalculation(row) : null;
}

/**
 * Saves calculation settings from a day. On a day the member is under 18
 * (their profile's birth date, as it is that day), what is not offered is
 * refused (feature spec §11.6): the rule is the shared function's, checked
 * here on every save.
 */
export async function putCalculation(
  scope: Scope,
  input: PutCalculationSettingsRequest,
): Promise<
  CreateResult<StoredCalculationSettings> | UpdateResult<StoredCalculationSettings> | GoalRefusal
> {
  scope.mustWrite(calculationSettings);
  const profile = await scope
    .rows(profiles, lte(profiles.effectiveFrom, input.effectiveFrom))
    .orderBy(desc(profiles.effectiveFrom), desc(profiles.updatedAt))
    .get();
  const birthDate = profile?.birthDate ?? null;
  const fields = settingsNotOffered(
    input.settings,
    birthDate === null ? null : ageOn(birthDate, input.effectiveFrom),
  );
  if (fields.length > 0) return { refused: "not_offered", fields };
  // Exercise is not added to the adaptive figure, which already holds it (§73.2).
  if (exerciseWithAdaptive(input.settings)) return { refused: "exercise_with_adaptive" };
  const values = { effectiveFrom: input.effectiveFrom, settings: JSON.stringify(input.settings) };
  if (input.version !== undefined) {
    const [updated] = await scope.write([
      scope.update(calculationSettings, input.id, input.version, values),
    ]);
    if (updated[0]) return { updated: toCalculation(updated[0]) };
    const current = await getCalculation(scope, input.id);
    return current ? { stale: current } : null;
  }
  const [inserted] = await scope.write([
    scope.insert(calculationSettings, { id: input.id, ...values }),
  ]);
  if (inserted[0]) return { created: toCalculation(inserted[0]) };
  const existing = await getCalculation(scope, input.id);
  return existing ? { existing } : { idTaken: true };
}

export async function deleteCalculation(scope: Scope, id: string): Promise<void> {
  scope.mustWrite(calculationSettings);
  await scope.write([scope.remove(calculationSettings, id)]);
}

// ---------------------------------------------------------------------------
// Which goal a day uses.

/**
 * The goal a day uses (feature spec §10.2): the goal set for that day; else
 * the weekly plan's preset for that weekday, when the plan in force is on and
 * has started and the preset is there that day; else the usual goal in force;
 * else a new member's. Pure: the day view gives it rows it has read.
 */
export function goalFor(
  localDate: string,
  rows: {
    day: Goal | null;
    plan: WeeklyPlan | null;
    presets: GoalPreset[];
    usual: Goal | null;
  },
  fallback: GoalValues,
): { values: GoalValues; source: GoalSource } {
  if (rows.day) return { values: rows.day.values, source: { kind: "day" } };
  const plan = rows.plan;
  if (plan?.active && plan.startDate <= localDate) {
    const presetId = plan.days[weekdayOf(localDate)];
    const preset = rows.presets.find((p) => p.id === presetId);
    if (preset) {
      return {
        values: preset.values,
        source: { kind: "weekly", presetId: preset.id, name: preset.name },
      };
    }
  }
  if (rows.usual) {
    return {
      values: rows.usual.values,
      source: { kind: "usual", since: rows.usual.effectiveFrom },
    };
  }
  return { values: fallback, source: { kind: "usual", since: null } };
}
