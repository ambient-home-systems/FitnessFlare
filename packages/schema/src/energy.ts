import { z } from "zod";
import { EnergySource, Sport } from "./activities";
import { activityEnergy, type EnergyOf, workoutEnergy } from "./activityEnergy";
import {
  type AdaptiveEstimate,
  type AdaptiveWindow,
  adaptiveEstimate,
  MEASURED_RESTING_DAYS,
} from "./adaptive";
import { addDays, ageOn, type LocalDate, WEEKDAYS, type Weekday, weekdayOf } from "./dates";
import { Id } from "./id";
import { KCAL_PER_GRAM } from "./nutrients";
import { Timestamp } from "./primitives";
import type { Sex } from "./profile";
import { WorkoutKind } from "./training";

/*
 * The day's energy target (implementation plan §7.2, feature spec §11), as
 * pure functions: the Worker uses them for the day view and checks saved
 * settings with them, and the web app runs the same code for the live
 * breakdown, so the two always agree. Nothing here rounds: the screen rounds
 * for display.
 *
 * The formulas are published ones, implemented from their publications as
 * reproduced in peer-reviewed tables (see each); the steps, names and limits
 * around them are this project's own (feature spec §11).
 */

export const Formula = z.enum(["mifflin", "harris", "oxford", "katch", "cunningham"]);
export type Formula = z.infer<typeof Formula>;

/** The five activity levels (feature spec §11.2), lowest first. */
export const ActivityLevel = z.enum(["sitting", "light", "active", "very", "extreme"]);
export type ActivityLevel = z.infer<typeof ActivityLevel>;

export const GoalMode = z.enum([
  "maintain",
  "loseGently",
  "loseSteadily",
  "gainGently",
  "gainSteadily",
  "custom",
  "weekly",
]);
export type GoalMode = z.infer<typeof GoalMode>;

export const FloorSetting = z.enum(["standard", "custom", "off"]);
export type FloorSetting = z.infer<typeof FloorSetting>;

/**
 * Where the energy a member uses comes from (feature spec §33.1, T2.16): the
 * formula's resting energy times activity, or the adaptive estimate from
 * their food and weight, blended with it.
 */
export const ExpenditureSource = z.enum(["formula", "adaptive"]);
export type ExpenditureSource = z.infer<typeof ExpenditureSource>;

/** What a formula needs that the member has not given. */
export type Missing = "birthDate" | "sex" | "height" | "weight" | "bodyFat";

/**
 * The widely published physical-activity factors (feature spec §11.2). The
 * names are this project's own.
 */
export const ACTIVITY_MULTIPLIERS: Record<ActivityLevel, number> = {
  sitting: 1.2,
  light: 1.375,
  active: 1.55,
  very: 1.725,
  extreme: 1.9,
};

/** Each named goal mode's change to the day's energy, in percent (feature spec §11.3). */
export const MODE_PERCENT: Record<Exclude<GoalMode, "custom" | "weekly">, number> = {
  maintain: 0,
  loseGently: -10,
  loseSteadily: -20,
  gainGently: 5,
  gainSteadily: 10,
};

/** The limits of the custom change and the weekly change (feature spec §11.3). */
export const CUSTOM_PERCENT_RANGE = [-25, 15] as const;
export const WEEKLY_KG_RANGE = [-1, 0.5] as const;

/**
 * 7,700 kcal per kilogram of body weight: the long-used rule of thumb
 * (Wishnofsky M. Caloric equivalents of gained or lost weight. Am J Clin Nutr
 * 1958;6:542-6). The screen calls what it gives an estimate.
 */
export const KCAL_PER_KG = 7700;

/**
 * The standard floor's fixed minimums (feature spec §11.4): 1,200 kcal a day
 * for women and 1,500 for men, below which general guidance says not to go
 * without a health professional's supervision (Harvard Health Publishing,
 * "Calorie counting made easy"). A member who gave no sex has the lower one.
 */
export const FLOOR_MINIMUM_KCAL = { female: 1200, male: 1500 } as const;

/** The highest floor or typed goal that makes sense; a guard against typos (feature spec §1.6). */
export const MAX_ENERGY_KCAL = 20_000;

/**
 * Earning exercise energy back (feature spec §73.2, Phase 3 plan §11.2;
 * T3.20): none of the day's exercise energy is added to the calculated
 * target (the default), half of it, or all of it.
 */
export const ExerciseShare = z.enum(["none", "half", "all"]);
export type ExerciseShare = z.infer<typeof ExerciseShare>;

/** The share of the day's exercise energy each choice adds. */
export const EXERCISE_SHARE: Record<ExerciseShare, number> = { none: 0, half: 0.5, all: 1 };

/** The limits of one weekday's shift, in whole percent (feature spec §73.3). */
export const WEEKDAY_SHIFT_RANGE = [-25, 25] as const;

/** No shift on any day: the default. */
export const NO_WEEKDAY_SHIFT: readonly number[] = [0, 0, 0, 0, 0, 0, 0];

/**
 * Different days of the week (feature spec §73.3): seven whole percentages,
 * Monday first, each within a quarter either way and summing to zero, so a
 * week's total is unchanged.
 */
export const WeekdayShift = z
  .array(z.number().int().min(WEEKDAY_SHIFT_RANGE[0]).max(WEEKDAY_SHIFT_RANGE[1]))
  .length(7)
  .refine((days) => days.reduce((sum, day) => sum + day, 0) === 0, {
    message: "The seven days need to add up to 0",
  });

/**
 * How the Calculated target is worked out, as a member sets it (feature spec
 * §11). Stored whole as JSON in `calculation_settings` (T1.14).
 */
export const CalculationSettings = z
  .object({
    formula: Formula,
    activity: ActivityLevel,
    mode: GoalMode,
    /** The custom change, in percent. */
    customPercent: z.number().min(CUSTOM_PERCENT_RANGE[0]).max(CUSTOM_PERCENT_RANGE[1]),
    /** The weekly change in kilograms, negative for losing. */
    weeklyKg: z.number().min(WEEKLY_KG_RANGE[0]).max(WEEKLY_KG_RANGE[1]),
    floor: FloorSetting,
    /** The custom floor, in kilocalories; kept when the floor is not custom. */
    floorKcal: z.number().min(0).max(MAX_ENERGY_KCAL),
    /** Energy you use (T2.16): settings saved before it read as the formula. */
    expenditure: ExpenditureSource.default("formula"),
    /** Use a measured resting energy in place of the formula's (T2.16, §33.3). */
    measuredResting: z.boolean().default(false),
    /** Earning exercise energy back (T3.20, §73.2): settings saved before it read as none. */
    exercise: ExerciseShare.default("none"),
    /** Different days of the week (T3.20, §73.3), Monday first: saved before it, no shift. */
    weekdayShift: WeekdayShift.default(() => [...NO_WEEKDAY_SHIFT]),
  })
  .strict();
export type CalculationSettings = z.infer<typeof CalculationSettings>;

/** A new member's settings (feature spec §11): Mifflin-St Jeor, mostly sitting, maintain, the standard floor. */
export const DEFAULT_CALCULATION_SETTINGS: CalculationSettings = {
  formula: "mifflin",
  activity: "sitting",
  mode: "maintain",
  customPercent: 0,
  weeklyKg: 0,
  floor: "standard",
  floorKcal: FLOOR_MINIMUM_KCAL.female,
  expenditure: "formula",
  measuredResting: false,
  exercise: "none",
  weekdayShift: [...NO_WEEKDAY_SHIFT],
};

/** Whether a shift moves any day. */
export function shifts(weekdayShift: readonly number[]): boolean {
  return weekdayShift.some((percent) => percent !== 0);
}

/**
 * The helper of feature spec §73.3 ("Higher on these days"): the days named
 * get `percent`, and the opposite is spread evenly over the others in whole
 * percent: each takes its share rounded down, and the percents that rounding
 * leaves go one at a time to the others from Monday on, so the seven sum to
 * zero. Null when it cannot be done: no day or every day
 * named, a percentage that is not whole, or a day pushed past its limit.
 * This project's own design, a Default.
 */
export function spreadShift(higher: readonly Weekday[], percent: number): number[] | null {
  const named = new Set(higher);
  const others = WEEKDAYS.filter((day) => !named.has(day));
  if (named.size === 0 || others.length === 0 || !Number.isInteger(percent)) return null;
  const total = percent * named.size;
  const each = Math.floor(total / others.length);
  let extra = total - each * others.length;
  const out = WEEKDAYS.map((day) => {
    if (named.has(day)) return percent;
    const share = extra > 0 ? each + 1 : each;
    if (extra > 0) extra--;
    return -share;
  });
  return WeekdayShift.safeParse(out).success ? out : null;
}

/** Whether these settings ask for exercise to be added to the adaptive figure: refused (§73.2). */
export function exerciseWithAdaptive(settings: CalculationSettings): boolean {
  return settings.expenditure === "adaptive" && settings.exercise !== "none";
}

// ---------------------------------------------------------------------------
// The day's exercise (feature spec §73.1, T3.20): what the target reads of a
// day's training, as the day view and the calculation settings route send it.

/** An activity of the day, as much of it as its energy needs and the breakdown names. */
export const ExerciseActivity = z.object({
  id: Id,
  /** Null when the app names it from its sport and part of the day. */
  name: z.string().nullable(),
  sport: Sport,
  startedAt: Timestamp,
  movingS: z.number().nullable(),
  energyKcal: z.number().nullable(),
  energySource: EnergySource.nullable(),
});
export type ExerciseActivity = z.infer<typeof ExerciseActivity>;

/** A finished workout of the day, not deleted. */
export const ExerciseWorkout = z.object({
  id: Id,
  name: z.string(),
  kind: WorkoutKind,
  startedAt: Timestamp,
  durationS: z.number().nullable(),
});
export type ExerciseWorkout = z.infer<typeof ExerciseWorkout>;

/** A day's training, as the energy target reads it. */
export const DayExercise = z.object({
  activities: z.array(ExerciseActivity),
  workouts: z.array(ExerciseWorkout),
});
export type DayExercise = z.infer<typeof DayExercise>;

/** No training on the day. */
export const NO_EXERCISE: DayExercise = { activities: [], workouts: [] };

/**
 * One activity or workout in the breakdown's list (§73.2), with its energy
 * and which kind it is: null where there is none (no weight, no time, or a
 * sport with no estimate and no figure), which counts nothing.
 */
export type ExerciseItem = {
  kind: "activity" | "workout";
  id: string;
  name: string | null;
  of: EnergyOf;
  startedAt: string;
  kcal: number | null;
  source: EnergySource | null;
};

/**
 * The day's training as the breakdown lists it, in the order it was done,
 * with each one's energy from the shared `activityEnergy()` and
 * `workoutEnergy()` and the member's weight on the day.
 */
export function exerciseItems(exercise: DayExercise, weightKg: number | null): ExerciseItem[] {
  const activities = exercise.activities.map((activity): ExerciseItem => {
    const energy = activityEnergy(activity, weightKg);
    return {
      kind: "activity",
      id: activity.id,
      name: activity.name,
      of: activity.sport,
      startedAt: activity.startedAt,
      kcal: energy?.kcal ?? null,
      source: energy?.source ?? null,
    };
  });
  const workouts = exercise.workouts.map((workout): ExerciseItem => {
    const kcal = workoutEnergy(workout, weightKg);
    return {
      kind: "workout",
      id: workout.id,
      name: workout.name,
      of: workout.kind,
      startedAt: workout.startedAt,
      kcal,
      source: kcal === null ? null : "estimate",
    };
  });
  return [...activities, ...workouts].sort(
    (a, b) => a.startedAt.localeCompare(b.startedAt) || a.id.localeCompare(b.id),
  );
}

// ---------------------------------------------------------------------------
// Resting energy (feature spec §11.1). Each takes kilograms, centimetres and
// whole years, and gives kilocalories a day.

/**
 * Mifflin MD, St Jeor ST, Hill LA, Scott BJ, Daugherty SA, Koh YO. A new
 * predictive equation for resting energy expenditure in healthy individuals.
 * Am J Clin Nutr 1990;51:241-7.
 */
export function mifflinStJeor(weightKg: number, heightCm: number, age: number, sex: Sex): number {
  return 10 * weightKg + 6.25 * heightCm - 5 * age + (sex === "male" ? 5 : -161);
}

/**
 * The Harris-Benedict equations as revised by Roza AM, Shizgal HM. The Harris
 * Benedict equation reevaluated: resting energy requirements and the body
 * cell mass. Am J Clin Nutr 1984;40:168-82.
 */
export function harrisBenedictRevised(
  weightKg: number,
  heightCm: number,
  age: number,
  sex: Sex,
): number {
  return sex === "male"
    ? 88.362 + 13.397 * weightKg + 4.799 * heightCm - 5.677 * age
    : 447.593 + 9.247 * weightKg + 3.098 * heightCm - 4.33 * age;
}

/**
 * The Oxford equations from weight alone: Henry CJK. Basal metabolic rate
 * studies in humans: measurement and development of new equations. Public
 * Health Nutr 2005;8(7A):1133-52. In kilocalories a day, as `slope × weight
 * + intercept`, by sex and age band; each band includes its lower age and not
 * its upper. The bands under 10 are left out: under 10 no formula target is
 * given (feature spec §11.6).
 */
export const OXFORD_BANDS: readonly {
  from: number;
  to: number;
  male: readonly [number, number];
  female: readonly [number, number];
}[] = [
  { from: 10, to: 18, male: [18.4, 581], female: [11.1, 761] },
  { from: 18, to: 30, male: [16.0, 545], female: [13.1, 558] },
  { from: 30, to: 60, male: [14.2, 593], female: [9.74, 694] },
  { from: 60, to: Number.POSITIVE_INFINITY, male: [13.5, 514], female: [10.1, 569] },
];

/** Oxford (Henry), or null under 10. */
export function oxfordHenry(weightKg: number, age: number, sex: Sex): number | null {
  const band = OXFORD_BANDS.find((b) => age >= b.from && age < b.to);
  if (!band) return null;
  const [slope, intercept] = band[sex];
  return slope * weightKg + intercept;
}

/**
 * Katch-McArdle: 370 + 21.6 × lean body mass in kilograms, from Katch and
 * McArdle's textbook, as given in peer-reviewed comparisons of the
 * equations (for one, Accuracy of the resting energy expenditure estimation
 * equations for healthy women. Nutrients 2021;13(2):345, PMC7912292).
 */
export function katchMcArdle(leanKg: number): number {
  return 370 + 21.6 * leanKg;
}

/**
 * Cunningham JJ. A reanalysis of the factors influencing basal metabolic rate
 * in normal adults. Am J Clin Nutr 1980;33:2372-4: 500 + 22 × lean body mass
 * in kilograms.
 */
export function cunningham(leanKg: number): number {
  return 500 + 22 * leanKg;
}

// ---------------------------------------------------------------------------
// Members under 18 (feature spec §11.6).

/** Formulas offered to a member under 18: Oxford (Henry) alone. */
export function formulaOffered(formula: Formula, under18: boolean): boolean {
  return !under18 || formula === "oxford";
}

/** Whether a goal mode is offered: under 18, no losing. */
export function modeOffered(
  mode: GoalMode,
  under18: boolean,
  weeklyKg = 0,
  customPercent = 0,
): boolean {
  if (!under18) return true;
  if (mode === "loseGently" || mode === "loseSteadily") return false;
  if (mode === "custom") return customPercent >= 0;
  if (mode === "weekly") return weeklyKg >= 0;
  return true;
}

/** Whether a floor setting is offered: under 18, the standard floor alone. */
export function floorOffered(floor: FloorSetting, under18: boolean): boolean {
  return !under18 || floor === "standard";
}

/** A setting the under-18 rule can hold (feature spec §11.6, §33). */
export type HeldSetting = "formula" | "mode" | "floor" | "expenditure" | "measured" | "shift";

/**
 * What saving these settings would break on a day the member is under 18,
 * for the server to refuse on every save (feature spec §11.6). Empty when
 * they may be saved, and always at 18 or over or with no birth date. Under
 * 18 neither the adaptive estimate nor a measured resting energy is offered
 * (§33.1, §33.3), nor a weekday shift that moves any day, since it lowers
 * some (§73.3). Earning exercise energy back is offered: it only raises.
 */
export function settingsNotOffered(
  settings: CalculationSettings,
  age: number | null,
): HeldSetting[] {
  const under18 = age !== null && age < 18;
  const out: HeldSetting[] = [];
  if (!formulaOffered(settings.formula, under18)) out.push("formula");
  if (!modeOffered(settings.mode, under18, settings.weeklyKg, settings.customPercent)) {
    out.push("mode");
  }
  if (!floorOffered(settings.floor, under18)) out.push("floor");
  if (under18 && settings.expenditure === "adaptive") out.push("expenditure");
  if (under18 && settings.measuredResting) out.push("measured");
  if (under18 && shifts(settings.weekdayShift)) out.push("shift");
  return out;
}

// ---------------------------------------------------------------------------
// The target.

/** What a formula needs (feature spec §11.1), in the order the screen names them. */
export const FORMULA_NEEDS: Record<Formula, readonly Missing[]> = {
  mifflin: ["weight", "height", "birthDate", "sex"],
  harris: ["weight", "height", "birthDate", "sex"],
  oxford: ["weight", "birthDate", "sex"],
  katch: ["weight", "bodyFat"],
  cunningham: ["weight", "bodyFat"],
};

/** What the target is worked out from. Amounts in kilograms and centimetres. */
export type EnergyInput = {
  /** The day the target is for: the member's age is taken on it. */
  day: LocalDate;
  birthDate: LocalDate | null;
  sex: Sex | null;
  heightCm: number | null;
  /** The latest weight on or before the day. */
  weightKg: number | null;
  /** Body fat in percent; measurements bring it in Phase 2. */
  bodyFatPercent: number | null;
  settings: CalculationSettings;
  /** The day's goal energy: calculated, or a number the member typed (step 5). Calculated if left out. */
  energy?: { kind: "calculated" } | { kind: "typed"; kcal: number };
  /** What the adaptive estimate reads: the 28 days before the day (T2.16). Read only when chosen. */
  adaptive?: AdaptiveWindow | null;
  /** The latest measured resting energy on or before the day (T2.16), however old. */
  measuredResting?: { date: LocalDate; kcal: number } | null;
  /** The day's activities and finished workouts (T3.20). None if left out. */
  exercise?: DayExercise | null;
  /**
   * Whether the day's goal is a preset's from the weekly plan (T3.20): such
   * a day is neither earned back on nor shifted (§73.2, §73.3).
   */
  fromPreset?: boolean;
};

/**
 * Why exercise or a shift was not applied to a day's target: the goal's
 * energy was typed, the goal is a preset's from the weekly plan, the
 * adaptive figure is chosen (exercise alone), or the member is under 18 on
 * the day (the shift alone).
 */
export type NotApplied = "typed" | "preset" | "adaptive" | "under18";

/**
 * The resting energy a measured reading gave in place of the formula's
 * (feature spec §33.3): `used` with the reading and the formula's figure for
 * comparison, or `ranOut` when the switch is on and no reading is from the
 * 90 days before the day.
 */
export type MeasuredResting =
  | { kind: "used"; date: LocalDate; kcal: number; formulaKcal: number }
  | { kind: "ranOut"; date: LocalDate | null };

/** The calculation, step by step (feature spec §11.5), each with what it came to. */
export type Calculation = {
  resting: {
    formula: Formula;
    weightKg: number;
    /** Null for a formula that does not use it. */
    heightCm: number | null;
    age: number | null;
    /** Lean mass, for Katch-McArdle and Cunningham. */
    leanKg: number | null;
    kcal: number;
    /** A measured resting energy, when the switch is on (T2.16); null when it is off. */
    measured: MeasuredResting | null;
  };
  /** Resting energy times activity: the formula's figure. */
  activity: { level: ActivityLevel; multiplier: number; kcal: number };
  /**
   * The adaptive estimate, when "From your food and weight" is chosen
   * (T2.16): too little to go on, or the estimate and the figure used. Null
   * when the formula is chosen.
   */
  adaptive: AdaptiveEstimate | null;
  /** The energy used, that the goal mode applies to: the formula's figure or the adaptive one. */
  expenditure: number;
  goal: {
    mode: GoalMode;
    /** The change in percent of the expenditure; for a weekly change, what it comes to. */
    percent: number;
    /** The change in kilocalories, negative for losing. */
    changeKcal: number;
    kcal: number;
  };
  /**
   * Earning exercise energy back (T3.20, §73.2): the member's choice, the
   * day's activities and workouts with their energy, what they come to, and
   * what was added after the goal mode. Nothing is added when the choice is
   * none or `notApplied` says why.
   */
  exercise: {
    setting: ExerciseShare;
    items: ExerciseItem[];
    /** The day's exercise energy: the items' energy summed. */
    totalKcal: number;
    addedKcal: number;
    notApplied: NotApplied | null;
    /** The target after the goal mode and exercise. */
    kcal: number;
  };
  /**
   * The weekday shift (T3.20, §73.3): the day's percentage as set, and what
   * it moved the target by, a percentage of the target after the goal mode
   * so that exercise is not shifted and a week's total is unchanged. Zero
   * when `notApplied` says why.
   */
  shift: {
    weekday: Weekday;
    percent: number;
    changeKcal: number;
    notApplied: NotApplied | null;
    /** The target after the goal mode, exercise and the shift: what the floor reads. */
    kcal: number;
  };
  floor: {
    setting: FloorSetting;
    /** The floor applied, or null when it is off. */
    kcal: number | null;
    /** Only when the floor raised the target. */
    moved: { from: number; to: number; by: "resting" | "minimum" | "custom" } | null;
  };
  /** What the calculation came to, after the floor. */
  calculated: number;
};

export type EnergyTarget = {
  /** Whole years on the day; null with no birth date. */
  age: number | null;
  under18: boolean;
  /** What the under-18 rule held in place of the member's settings, for the screen's line. */
  held: HeldSetting[];
  /**
   * The standard floor, shown beside a custom floor or none: the higher of
   * resting energy and the fixed minimum, or the minimum with no resting energy.
   */
  standardFloor: { kcal: number; by: "resting" | "minimum" };
  /**
   * The calculation, or why there is none: an input the formula needs is
   * missing, or the member is under 10.
   */
  calculation:
    | ({ kind: "calculated" } & Calculation)
    | { kind: "missing"; formula: Formula; missing: Missing[] }
    | { kind: "tooYoung" };
  /** A typed goal, as typed, and whether it is under the standard floor or was raised to it. */
  typed: { kcal: number; underFloor: boolean; raisedTo: number | null } | null;
  /** The day's target, or null with no calculation and no typed goal. */
  target: number | null;
  /**
   * The step that set the target: the goal mode (the calculation's last
   * step), the safety floor, or the typed goal. Null with no target.
   */
  setBy: "goal" | "floor" | "typed" | null;
};

/** The day's energy target and how it was worked out. Pure: it reads nothing but its input. */
export function energyTarget(input: EnergyInput): EnergyTarget {
  const age = input.birthDate === null ? null : ageOn(input.birthDate, input.day);
  const under18 = age !== null && age < 18;
  const held = settingsNotOffered(input.settings, age);

  // Under 18, the rule holds what is not offered (feature spec §11.6).
  const formula: Formula = held.includes("formula") ? "oxford" : input.settings.formula;
  const mode: GoalMode = held.includes("mode") ? "maintain" : input.settings.mode;
  const floorSetting: FloorSetting = held.includes("floor") ? "standard" : input.settings.floor;

  const minimum = FLOOR_MINIMUM_KCAL[input.sex ?? "female"];
  const calculation = calculate(input, age, formula, mode, floorSetting, minimum);
  const resting = calculation.kind === "calculated" ? calculation.resting.kcal : null;
  const standardFloor =
    resting !== null && resting > minimum
      ? { kcal: resting, by: "resting" as const }
      : { kcal: minimum, by: "minimum" as const };

  const energy = input.energy ?? { kind: "calculated" };
  if (energy.kind === "typed") {
    // Under 10 no floor applies: the fixed minimum is an adult's, so a typed
    // goal is used as typed (the owner's decision of 2 Dec 2026).
    const noFloor = calculation.kind === "tooYoung";
    const underFloor = !noFloor && energy.kcal < standardFloor.kcal;
    // Under 18 a typed goal under the floor is raised to it; otherwise it is used as typed.
    const raisedTo = under18 && underFloor ? standardFloor.kcal : null;
    return {
      age,
      under18,
      held,
      standardFloor,
      calculation,
      typed: { kcal: energy.kcal, underFloor, raisedTo },
      target: raisedTo ?? energy.kcal,
      setBy: raisedTo === null ? "typed" : "floor",
    };
  }
  if (calculation.kind !== "calculated") {
    return {
      age,
      under18,
      held,
      standardFloor,
      calculation,
      typed: null,
      target: null,
      setBy: null,
    };
  }
  return {
    age,
    under18,
    held,
    standardFloor,
    calculation,
    typed: null,
    target: calculation.calculated,
    setBy: calculation.floor.moved === null ? "goal" : "floor",
  };
}

function calculate(
  input: EnergyInput,
  age: number | null,
  formula: Formula,
  mode: GoalMode,
  floorSetting: FloorSetting,
  minimum: number,
): EnergyTarget["calculation"] {
  const missing = FORMULA_NEEDS[formula].filter(
    (need) =>
      (need === "weight" && input.weightKg === null) ||
      (need === "height" && input.heightCm === null) ||
      (need === "birthDate" && age === null) ||
      (need === "sex" && input.sex === null) ||
      (need === "bodyFat" && input.bodyFatPercent === null),
  );
  if (missing.length > 0) return { kind: "missing", formula, missing };
  if (age !== null && age < 10) return { kind: "tooYoung" };

  // Every input the formula needs is present past this point.
  const weightKg = input.weightKg as number;
  const leanKg = input.bodyFatPercent === null ? null : weightKg * (1 - input.bodyFatPercent / 100);
  const restingKcal = restingEnergy(formula, weightKg, input.heightCm, age, input.sex, leanKg);
  if (restingKcal === null) return { kind: "tooYoung" };

  // A measured resting energy, when the switch is on and the rule allows it (§33.3).
  const measuredOn = input.settings.measuredResting && !(age !== null && age < 18);
  const reading = input.measuredResting ?? null;
  const fresh =
    reading !== null &&
    reading.date <= input.day &&
    reading.date >= addDays(input.day, -MEASURED_RESTING_DAYS);
  const measured: MeasuredResting | null = !measuredOn
    ? null
    : fresh
      ? { kind: "used", date: reading.date, kcal: reading.kcal, formulaKcal: restingKcal }
      : { kind: "ranOut", date: reading?.date ?? null };
  const resting = measured?.kind === "used" ? measured.kcal : restingKcal;

  const multiplier = ACTIVITY_MULTIPLIERS[input.settings.activity];
  const formulaExpenditure = resting * multiplier;

  // The adaptive estimate, when chosen and the rule allows it (§33.1).
  const adaptiveOn = input.settings.expenditure === "adaptive" && !(age !== null && age < 18);
  const adaptive = adaptiveOn
    ? adaptiveEstimate(
        input.day,
        input.adaptive ?? { days: [], weights: [] },
        formulaExpenditure,
        resting,
      )
    : null;
  const expenditure = adaptive?.kind === "estimate" ? adaptive.usedKcal : formulaExpenditure;

  const { percent, changeKcal } = goalChange(mode, input.settings, expenditure);
  const afterGoal = expenditure + changeKcal;

  // Exercise, then the weekday shift, on the calculated target alone (§73.2,
  // §73.3): not on a typed goal or a preset's day.
  const kept: NotApplied | null =
    input.energy?.kind === "typed" ? "typed" : input.fromPreset ? "preset" : null;
  const items = exerciseItems(input.exercise ?? NO_EXERCISE, weightKg);
  const totalKcal = items.reduce((sum, item) => sum + (item.kcal ?? 0), 0);
  const exerciseKept: NotApplied | null =
    kept ?? (adaptiveOn && input.settings.exercise !== "none" ? "adaptive" : null);
  const addedKcal = exerciseKept === null ? totalKcal * EXERCISE_SHARE[input.settings.exercise] : 0;
  const afterExercise = afterGoal + addedKcal;

  const weekday = weekdayOf(input.day);
  const setPercent = input.settings.weekdayShift[WEEKDAYS.indexOf(weekday)] ?? 0;
  const shiftKept: NotApplied | null =
    kept ?? (age !== null && age < 18 && setPercent !== 0 ? "under18" : null);
  const shiftKcal = shiftKept === null ? (afterGoal * setPercent) / 100 : 0;
  const afterShift = afterExercise + shiftKcal;

  const floor =
    floorSetting === "off"
      ? null
      : floorSetting === "custom"
        ? { kcal: input.settings.floorKcal, by: "custom" as const }
        : resting > minimum
          ? { kcal: resting, by: "resting" as const }
          : { kcal: minimum, by: "minimum" as const };
  const moved =
    floor !== null && afterShift < floor.kcal
      ? { from: afterShift, to: floor.kcal, by: floor.by }
      : null;

  return {
    kind: "calculated",
    resting: {
      formula,
      weightKg,
      heightCm: formula === "mifflin" || formula === "harris" ? input.heightCm : null,
      age,
      leanKg: formula === "katch" || formula === "cunningham" ? leanKg : null,
      kcal: resting,
      measured,
    },
    activity: { level: input.settings.activity, multiplier, kcal: formulaExpenditure },
    adaptive,
    expenditure,
    goal: { mode, percent, changeKcal, kcal: afterGoal },
    exercise: {
      setting: input.settings.exercise,
      items,
      totalKcal,
      addedKcal,
      notApplied: exerciseKept,
      kcal: afterExercise,
    },
    shift: {
      weekday,
      percent: setPercent,
      changeKcal: shiftKcal,
      notApplied: shiftKept,
      kcal: afterShift,
    },
    floor: { setting: floorSetting, kcal: floor?.kcal ?? null, moved },
    calculated: moved?.to ?? afterShift,
  };
}

function restingEnergy(
  formula: Formula,
  weightKg: number,
  heightCm: number | null,
  age: number | null,
  sex: Sex | null,
  leanKg: number | null,
): number | null {
  // The casts are safe: `calculate` has checked what each formula needs.
  switch (formula) {
    case "mifflin":
      return mifflinStJeor(weightKg, heightCm as number, age as number, sex as Sex);
    case "harris":
      return harrisBenedictRevised(weightKg, heightCm as number, age as number, sex as Sex);
    case "oxford":
      return oxfordHenry(weightKg, age as number, sex as Sex);
    case "katch":
      return katchMcArdle(leanKg as number);
    case "cunningham":
      return cunningham(leanKg as number);
  }
}

function goalChange(
  mode: GoalMode,
  settings: CalculationSettings,
  expenditure: number,
): { percent: number; changeKcal: number } {
  if (mode === "weekly") {
    const changeKcal = weeklyDailyKcal(settings.weeklyKg);
    return { percent: (changeKcal / expenditure) * 100, changeKcal };
  }
  const percent = mode === "custom" ? settings.customPercent : MODE_PERCENT[mode];
  return { percent, changeKcal: (expenditure * percent) / 100 };
}

/** A weekly change as a daily one, in kilocalories: an estimate. */
export function weeklyDailyKcal(weeklyKg: number): number {
  return (weeklyKg * KCAL_PER_KG) / 7;
}

// ---------------------------------------------------------------------------
// Macros (step 6).

export type MacroGoal = {
  macroMode: "grams" | "percent";
  /** Grams, or percentages of the energy target, by `macroMode`. */
  macros: { protein: number; carbs: number; fat: number };
};

/** A goal's macros in grams: as entered, or as percentages of the day's target at 4, 4 and 9 kcal a gram. */
export function macroGrams(
  goal: MacroGoal,
  targetKcal: number | null,
): { protein: number; carbs: number; fat: number } | null {
  if (goal.macroMode === "grams") return goal.macros;
  if (targetKcal === null) return null;
  const grams = (key: "protein" | "carbs" | "fat") =>
    (targetKcal * goal.macros[key]) / 100 / KCAL_PER_GRAM[key];
  return { protein: grams("protein"), carbs: grams("carbs"), fat: grams("fat") };
}
