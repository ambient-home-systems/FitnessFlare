import {
  ADAPTIVE_MIN_DAYS,
  ADAPTIVE_MIN_SPAN_DAYS,
  ADAPTIVE_MIN_WEIGHTS,
  type AdaptiveWindow,
  addDays,
  type CalculationSettings,
  type DayExercise,
  DEFAULT_CALCULATION_SETTINGS,
  daysBetween,
  type EnergyInput,
  type EnergyTarget,
  energyTarget,
  exerciseItems,
  type Formula,
  type GoalPreset,
  type LocalDate,
  localDateIn,
  MEASURED_RESTING_DAYS,
  NO_WEEKDAY_SHIFT,
  newId,
  type WeeklyPlan as ServerPlan,
  type Profile as ServerProfile,
  type GoalSource as ServerSource,
  shifts,
  startOfWeek,
  WEEKDAYS,
  type WeightEntry,
} from "@fitnessflare/schema";
import type { AdaptiveChoice, AdaptiveOffer } from "./CalculationScreen";
import {
  daysOfShift,
  type ExerciseOffer,
  type ExerciseSettings,
  shiftOfDays,
  shiftOk,
} from "./ExerciseCards";
import { missingFor } from "./goals";
import type { GoalSource, Preset, Profile, WeeklyPlan } from "./types";

/*
 * What Goals, calculation settings and the first-run profile draw, from the
 * server's dated rows (T1.19), and what saving sends back. The energy target
 * is worked out on the phone with the same shared `energyTarget()` the day
 * view runs, on the same inputs, so the breakdown here is the day's.
 */

const FORMULAS: Formula[] = ["mifflin", "harris", "oxford", "katch", "cunningham"];

/** The plan as the screens draw it: off, from today, every day the usual goal, until one is saved. */
export function planOf(plan: ServerPlan | null, today: LocalDate): WeeklyPlan {
  return {
    on: plan?.active ?? false,
    start: plan?.startDate ?? today,
    days: plan
      ? plan.days
      : (Object.fromEntries(WEEKDAYS.map((day) => [day, null])) as WeeklyPlan["days"]),
  };
}

export function presetsOf(presets: readonly GoalPreset[]): Preset[] {
  return presets.map((preset) => ({ id: preset.id, name: preset.name, goal: preset.values }));
}

export function profileOf(profile: ServerProfile | null, timeZone: string): Profile {
  return {
    birthDate: profile?.birthDate ?? null,
    sex: profile?.sex ?? null,
    heightCm: profile?.heightCm ?? null,
    timeZone,
  };
}

/**
 * Where the day's goal came from, as Goals words it. A new member's goal has
 * no saved day: it has been theirs since they joined.
 */
export function sourceOf(
  source: ServerSource,
  member: { createdAt: string; timeZone: string },
): GoalSource {
  if (source.kind === "day") return { kind: "day" };
  if (source.kind === "weekly") return { kind: "weekly", preset: source.name };
  return {
    kind: "usual",
    since: source.since ?? localDateIn(member.timeZone, new Date(member.createdAt)),
  };
}

/** What the day's Calculated target is worked out from: the rows in force on the day, as the server reads them. */
export type TargetInputs = {
  day: LocalDate;
  profile: ServerProfile | null;
  weight: WeightEntry | null;
  settings: CalculationSettings | null;
  /** The latest body fat on or before the day, as the day view reads it (T2.18). */
  bodyFatPercent?: number | null;
  /** What the adaptive estimate reads: the 28 days before the day, as the day view reads them (T2.21). */
  adaptive?: AdaptiveWindow | null;
  /** The latest measured resting energy on or before the day (T2.21). */
  measuredResting?: { date: LocalDate; kcal: number } | null;
  /** The day's activities and finished workouts, for earning exercise energy back (T3.20). */
  exercise?: DayExercise | null;
};

/** The Calculated target for a day, as the day view gives it, for settings the member is trying. */
export function calculatedTarget(
  inputs: TargetInputs,
  settings?: CalculationSettings,
): EnergyTarget {
  return energyTarget({
    ...calculatedInput(inputs),
    settings: settings ?? inputs.settings ?? DEFAULT_CALCULATION_SETTINGS,
  });
}

function calculatedInput(inputs: TargetInputs): Omit<EnergyInput, "settings"> {
  return {
    day: inputs.day,
    birthDate: inputs.profile?.birthDate ?? null,
    sex: inputs.profile?.sex ?? null,
    heightCm: inputs.profile?.heightCm ?? null,
    weightKg: inputs.weight?.weightKg ?? null,
    bodyFatPercent: inputs.bodyFatPercent ?? null,
    adaptive: inputs.adaptive ?? null,
    measuredResting: inputs.measuredResting ?? null,
    exercise: inputs.exercise ?? null,
  };
}

/**
 * What calculation settings offer for "Energy you use" and a measured
 * resting energy (§33), from the day's inputs: the choice saved, what the
 * 28 days before the day hold (counted as the estimate counts them, with the
 * formula's resting energy), and the latest reading with whether it is
 * within 90 days.
 */
export function adaptiveOfferOf(inputs: TargetInputs, saved: CalculationSettings): AdaptiveOffer {
  const tried = energyTarget({
    ...calculatedInput(inputs),
    settings: { ...saved, expenditure: "adaptive", measuredResting: false },
  });
  const estimate = tried.calculation.kind === "calculated" ? tried.calculation.adaptive : null;
  const have = estimate?.have ?? countOf(inputs.adaptive ?? null);
  const reading = inputs.measuredResting ?? null;
  return {
    initial: { source: saved.expenditure, measured: saved.measuredResting },
    have,
    enough:
      have.days >= ADAPTIVE_MIN_DAYS &&
      have.weights >= ADAPTIVE_MIN_WEIGHTS &&
      have.spanDays >= ADAPTIVE_MIN_SPAN_DAYS,
    reading:
      reading === null
        ? null
        : {
            ...reading,
            current:
              reading.date <= inputs.day &&
              reading.date >= addDays(inputs.day, -MEASURED_RESTING_DAYS),
          },
  };
}

/** The window counted without a resting energy to measure days by: every logged day counts. */
function countOf(window: AdaptiveWindow | null): AdaptiveOffer["have"] {
  const dates = (window?.weights ?? []).map((w) => w.date).sort();
  const first = dates[0];
  const last = dates[dates.length - 1];
  return {
    days: window?.days.length ?? 0,
    weights: dates.length,
    spanDays: first && last && dates.length > 1 ? daysBetween(first, last) : 0,
  };
}

/** The settings with the choice made on the screen. */
export function withChoice(
  settings: CalculationSettings,
  choice: AdaptiveChoice | undefined,
): CalculationSettings {
  if (!choice) return settings;
  return {
    ...settings,
    expenditure: choice.source,
    measuredResting: choice.measured,
    // Exercise is not added to the adaptive figure: choosing it sets exercise back in the same save (§73.2).
    exercise: choice.source === "adaptive" ? "none" : settings.exercise,
  };
}

/** What each formula needs that the member has not given. */
export function missingByFormula(
  profile: ServerProfile | null,
  hasWeight: boolean,
  hasBodyFat = false,
): Record<Formula, ReturnType<typeof missingFor>> {
  const shaped = profileOf(profile, "");
  return Object.fromEntries(
    FORMULAS.map((formula) => [formula, missingFor(formula, shaped, hasWeight, hasBodyFat)]),
  ) as Record<Formula, ReturnType<typeof missingFor>>;
}

/** The Calculated number, whatever set the day's target; null when the calculation has none. */
export function calculatedKcal(energy: EnergyTarget): number | null {
  return energy.calculation.kind === "calculated" ? energy.calculation.calculated : null;
}

/** What is missing for the Calculated target, or nothing. */
export function missingOf(energy: EnergyTarget) {
  return energy.calculation.kind === "missing" ? [...energy.calculation.missing] : [];
}

/**
 * A dated row is changed where it starts today, and otherwise a new one
 * starts today, so the days before keep theirs (feature spec §10.2). `fresh`
 * is the ID a new row takes, made once per editor, so a retry makes one.
 */
export function datedRow(
  current: { id: string; version: number; effectiveFrom: LocalDate } | null | undefined,
  today: LocalDate,
  fresh: string = newId(),
): { id: string; version?: number } {
  return current && current.effectiveFrom === today
    ? { id: current.id, version: current.version }
    : { id: fresh };
}

// ---------------------------------------------------------------------------
// Exercise and the weekday shift (feature spec §73, T3.25).

/** The two parts as the screen holds them, from the stored settings. */
export function exerciseSettingsOf(settings: CalculationSettings): ExerciseSettings {
  return {
    exercise: settings.exercise,
    shift: shifts(settings.weekdayShift) ? shiftOfDays(settings.weekdayShift) : null,
  };
}

/**
 * The settings with the screen's two parts. A shift turned off, or one not
 * yet saveable while it is typed, is stored as none and left as saved.
 */
export function withExercise(
  settings: CalculationSettings,
  exercise: ExerciseSettings | undefined,
): CalculationSettings {
  if (!exercise) return settings;
  const weekdayShift =
    exercise.shift === null
      ? [...NO_WEEKDAY_SHIFT]
      : shiftOk(exercise.shift)
        ? daysOfShift(exercise.shift)
        : settings.weekdayShift;
  return { ...settings, exercise: exercise.exercise, weekdayShift };
}

/**
 * What the two parts are given: the saved choice, today's exercise energy
 * (or that nothing is logged, or that there is no weight to estimate it
 * from), and where the safety floor holds a lowered day this week.
 */
export function exerciseOfferOf(
  inputs: TargetInputs,
  saved: CalculationSettings,
  trying: CalculationSettings,
): ExerciseOffer {
  const items = exerciseItems(
    inputs.exercise ?? { activities: [], workouts: [] },
    inputs.weight?.weightKg ?? null,
  );
  const counted = items.filter((item) => item.kcal !== null);
  const today: ExerciseOffer["today"] =
    items.length === 0
      ? "nothing"
      : counted.length === 0 && inputs.weight === null
        ? "noWeight"
        : { kcal: counted.reduce((sum, item) => sum + (item.kcal ?? 0), 0) };
  return { initial: exerciseSettingsOf(saved), today, floor: floorThisWeek(inputs, trying) };
}

/**
 * Where the safety floor holds a day the shift lowers, in the week that
 * holds the day (Monday first), and how much more the week comes to than
 * without the shift (§73.3). Each day is worked out with the day's own
 * inputs and no exercise, so only the shift differs. Null where the floor
 * holds no lowered day.
 */
export function floorThisWeek(
  inputs: TargetInputs,
  settings: CalculationSettings,
): ExerciseOffer["floor"] {
  if (!shifts(settings.weekdayShift)) return null;
  const monday = startOfWeek(inputs.day, "monday");
  const plain = { ...settings, weekdayShift: [...NO_WEEKDAY_SHIFT] };
  let held: ExerciseOffer["floor"] = null;
  let more = 0;
  WEEKDAYS.forEach((weekday, i) => {
    const day = addDays(monday, i);
    const base = { ...calculatedInput(inputs), day, exercise: null };
    const moved = energyTarget({ ...base, settings }).calculation;
    const unmoved = energyTarget({ ...base, settings: plain }).calculation;
    if (moved.kind !== "calculated" || unmoved.kind !== "calculated") return;
    more += moved.calculated - unmoved.calculated;
    if (held === null && moved.shift.changeKcal < 0 && moved.floor.moved !== null) {
      held = { weekday, moreKcal: 0 };
    }
  });
  if (held === null || more < 0.5) return null;
  return { weekday: (held as { weekday: (typeof WEEKDAYS)[number] }).weekday, moreKcal: more };
}
