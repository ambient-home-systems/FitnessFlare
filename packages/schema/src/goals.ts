import { z } from "zod";
import { LocalDate, WEEKDAYS, type Weekday } from "./dates";
import { CalculationSettings, DayExercise, type EnergyTarget } from "./energy";
import { Id } from "./id";
import { COLUMN_NUTRIENTS, NutrientKey, type NutrientKey as NutrientKeyType } from "./nutrients";
import { LIMITS, Name, Timestamp } from "./primitives";

/*
 * Goals (T1.14; implementation plan §6.2, feature spec §10, §11 and §13.4):
 * the member's usual goal, a goal for one day, presets, the weekly plan,
 * calculation settings and custom nutrients. Everything that decides a day's
 * target is dated: a change applies from the day it names, and earlier days
 * keep what they had. Amounts are in their stored units.
 */

const Share = z.number().min(0).max(100);

/** A nutrient's key, typed as the key it is checked to be (the refinement keeps the type a string). */
const GoalNutrientKey = NutrientKey as unknown as z.ZodType<NutrientKeyType>;

/**
 * What a goal sets (feature spec §10.2): energy Calculated or typed; macros
 * in grams or as percentages of the day's target that add to 100; goals for
 * other nutrients, each in its own unit and once; water for the day, or none.
 */
export const GoalValues = z
  .object({
    energy: z.discriminatedUnion("kind", [
      z.object({ kind: z.literal("calculated") }).strict(),
      z
        .object({ kind: z.literal("typed"), kcal: z.number().min(0).max(LIMITS.energyGoalKcal) })
        .strict(),
    ]),
    macroMode: z.enum(["grams", "percent"]),
    macros: z.object({ protein: z.number(), carbs: z.number(), fat: z.number() }).strict(),
    others: z
      .array(
        z
          .object({
            key: GoalNutrientKey,
            amount: z.number().nonnegative().max(LIMITS.nutrientAmount),
          })
          .strict(),
      )
      .max(LIMITS.goalNutrients),
    waterMl: z.number().positive().max(LIMITS.waterGoalMl).nullable(),
  })
  .strict()
  .superRefine((goal, ctx) => {
    const { protein, carbs, fat } = goal.macros;
    if (goal.macroMode === "percent") {
      for (const [key, value] of Object.entries(goal.macros)) {
        if (!Share.safeParse(value).success) {
          ctx.addIssue({ code: "custom", path: ["macros", key], message: "0 to 100" });
        }
      }
      if (Math.abs(protein + carbs + fat - 100) > 1e-6) {
        ctx.addIssue({ code: "custom", path: ["macros"], message: "Must add to 100" });
      }
    } else {
      for (const [key, value] of Object.entries(goal.macros)) {
        if (!(value >= 0 && value <= LIMITS.macroGoalG)) {
          ctx.addIssue({ code: "custom", path: ["macros", key], message: "Out of range" });
        }
      }
    }
    const seen = new Set<string>();
    goal.others.forEach((other, index) => {
      if (seen.has(other.key) || (COLUMN_NUTRIENTS as readonly string[]).includes(other.key)) {
        ctx.addIssue({ code: "custom", path: ["others", index, "key"], message: "Once each" });
      }
      seen.add(other.key);
    });
  });
export type GoalValues = z.infer<typeof GoalValues>;

/** A new member's goal (feature spec §10.2, Default): Calculated, 20 / 50 / 30 percent, no water. */
export const NEW_MEMBER_GOAL: GoalValues = {
  energy: { kind: "calculated" },
  macroMode: "percent",
  macros: { protein: 20, carbs: 50, fat: 30 },
  others: [],
  waterMl: null,
};

/**
 * The member's usual goal from a day, or a goal for one day (`forDate`). A
 * goal made with "Use from today" names its preset; it keeps its own numbers.
 */
export const Goal = z.object({
  id: Id,
  effectiveFrom: LocalDate,
  forDate: LocalDate.nullable(),
  presetId: Id.nullable(),
  values: GoalValues,
  version: z.number().int(),
  createdAt: Timestamp,
  updatedAt: Timestamp,
});
export type Goal = z.infer<typeof Goal>;

export const GoalResponse = z.object({ goal: Goal.nullable() });
export type GoalResponse = z.infer<typeof GoalResponse>;

/**
 * `PUT /goal`: the usual goal from `effectiveFrom` (the client's today). With
 * a version it changes that row; without, it makes one, so the days before
 * keep theirs.
 */
export const PutGoalRequest = z
  .object({
    id: Id,
    version: z.number().int().positive().optional(),
    effectiveFrom: LocalDate,
    presetId: Id.nullable(),
    values: GoalValues,
  })
  .strict();
export type PutGoalRequest = z.infer<typeof PutGoalRequest>;

/** `PUT /day-goals/:date`: the goal for that one day, which wins over everything else. */
export const PutDayGoalRequest = z
  .object({ id: Id, version: z.number().int().positive().optional(), values: GoalValues })
  .strict();
export type PutDayGoalRequest = z.infer<typeof PutDayGoalRequest>;

/**
 * A preset (feature spec §10.3) as it is on a day. A preset is kept as dated
 * versions, so editing one changes the days that use it from the version's
 * day on: `id` is the preset, `versionId` the row.
 */
export const GoalPreset = z.object({
  id: Id,
  versionId: Id,
  effectiveFrom: LocalDate,
  name: z.string(),
  values: GoalValues,
  version: z.number().int(),
  createdAt: Timestamp,
  updatedAt: Timestamp,
});
export type GoalPreset = z.infer<typeof GoalPreset>;

export const GoalPresetsResponse = z.object({ presets: z.array(GoalPreset) });
export type GoalPresetsResponse = z.infer<typeof GoalPresetsResponse>;

export const GoalPresetResponse = z.object({ preset: GoalPreset });
export type GoalPresetResponse = z.infer<typeof GoalPresetResponse>;

/**
 * `PUT /goal-presets/:presetId`: the preset from `effectiveFrom`. With a
 * version it changes that version's row (`versionId`); without, it makes a
 * new version with the client's `versionId`.
 */
export const PutGoalPresetRequest = z
  .object({
    versionId: Id,
    version: z.number().int().positive().optional(),
    effectiveFrom: LocalDate,
    name: Name,
    values: GoalValues,
  })
  .strict();
export type PutGoalPresetRequest = z.infer<typeof PutGoalPresetRequest>;

/** Each weekday, Monday first, set to a preset's ID or null for the usual goal. */
export const WeekDays = z
  .object(
    Object.fromEntries(WEEKDAYS.map((day) => [day, Id.nullable()])) as Record<
      Weekday,
      z.ZodNullable<typeof Id>
    >,
  )
  .strict();
export type WeekDays = z.infer<typeof WeekDays>;

/**
 * The weekly plan (feature spec §10.4). A member has one plan; it is kept as
 * dated versions, so turning it off or changing a day leaves earlier days as
 * they were. It applies from `startDate` while `active`.
 */
export const WeeklyPlan = z.object({
  id: Id,
  effectiveFrom: LocalDate,
  startDate: LocalDate,
  days: WeekDays,
  active: z.boolean(),
  version: z.number().int(),
  createdAt: Timestamp,
  updatedAt: Timestamp,
});
export type WeeklyPlan = z.infer<typeof WeeklyPlan>;

export const WeeklyPlanResponse = z.object({ plan: WeeklyPlan.nullable() });
export type WeeklyPlanResponse = z.infer<typeof WeeklyPlanResponse>;

export const PutWeeklyPlanRequest = z
  .object({
    id: Id,
    version: z.number().int().positive().optional(),
    effectiveFrom: LocalDate,
    startDate: LocalDate,
    days: WeekDays,
    active: z.boolean(),
  })
  .strict();
export type PutWeeklyPlanRequest = z.infer<typeof PutWeeklyPlanRequest>;

/** Calculation settings from a day (feature spec §11): a change applies from today. */
export const StoredCalculationSettings = z.object({
  id: Id,
  effectiveFrom: LocalDate,
  settings: CalculationSettings,
  version: z.number().int(),
  createdAt: Timestamp,
  updatedAt: Timestamp,
});
export type StoredCalculationSettings = z.infer<typeof StoredCalculationSettings>;

/**
 * What the adaptive estimate and a measured resting energy read for a day
 * (T2.16): the energy logged and the weights of the 28 days before it, and
 * the latest resting energy reading on or before it; and the day's own
 * activities and finished workouts, for earning exercise energy back
 * (T3.20). Sent with calculation settings so the phone works out the same
 * breakdown the day view does.
 */
export const AdaptiveInputs = z.object({
  window: z.object({
    days: z.array(z.object({ date: LocalDate, kcal: z.number() })),
    weights: z.array(z.object({ date: LocalDate, kg: z.number() })),
  }),
  measuredResting: z.object({ date: LocalDate, kcal: z.number() }).nullable(),
  exercise: DayExercise,
});
export type AdaptiveInputs = z.infer<typeof AdaptiveInputs>;

/** `PUT /calculation-settings`: the row saved. */
export const CalculationSettingsResponse = z.object({
  calculation: StoredCalculationSettings.nullable(),
});
export type CalculationSettingsResponse = z.infer<typeof CalculationSettingsResponse>;

/**
 * `GET /calculation-settings?date=`: those in force, or null for a new
 * member's defaults, with the adaptive estimate's inputs for the day (T2.21).
 */
export const CalculationDayResponse = CalculationSettingsResponse.extend({
  inputs: AdaptiveInputs,
});
export type CalculationDayResponse = z.infer<typeof CalculationDayResponse>;

export const PutCalculationSettingsRequest = z
  .object({
    id: Id,
    version: z.number().int().positive().optional(),
    effectiveFrom: LocalDate,
    settings: CalculationSettings,
  })
  .strict();
export type PutCalculationSettingsRequest = z.infer<typeof PutCalculationSettingsRequest>;

/** A custom nutrient's unit (feature spec §13.4). */
export const CustomNutrientUnit = z.enum(["g", "mg", "ug"]);

/**
 * A nutrient of the member's own (feature spec §13.4), keyed `custom:<id>`.
 * No other member sees it, on a household food or anywhere else. Its unit is
 * set when it is made: amounts already given in it would mean something else.
 */
export const CustomNutrient = z.object({
  id: Id,
  key: NutrientKey,
  name: z.string(),
  unit: CustomNutrientUnit,
  sort: z.number().int(),
  version: z.number().int(),
  createdAt: Timestamp,
  updatedAt: Timestamp,
});
export type CustomNutrient = z.infer<typeof CustomNutrient>;

export const CustomNutrientsResponse = z.object({ nutrients: z.array(CustomNutrient) });
export type CustomNutrientsResponse = z.infer<typeof CustomNutrientsResponse>;

export const CustomNutrientResponse = z.object({ nutrient: CustomNutrient });
export type CustomNutrientResponse = z.infer<typeof CustomNutrientResponse>;

export const CreateCustomNutrientRequest = z
  .object({ id: Id, name: Name, unit: CustomNutrientUnit, sort: z.number().int().min(0).max(1000) })
  .strict();
export type CreateCustomNutrientRequest = z.infer<typeof CreateCustomNutrientRequest>;

export const UpdateCustomNutrientRequest = z
  .object({
    version: z.number().int().positive(),
    name: Name.optional(),
    sort: z.number().int().min(0).max(1000).optional(),
  })
  .strict();
export type UpdateCustomNutrientRequest = z.infer<typeof UpdateCustomNutrientRequest>;

/** Where a day's goal came from (feature spec §10.2's order). */
export const GoalSource = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("day") }),
  z.object({ kind: z.literal("weekly"), presetId: Id, name: z.string() }),
  /** The usual goal, since a day; `since` is null for a new member's. */
  z.object({ kind: z.literal("usual"), since: LocalDate.nullable() }),
]);
export type GoalSource = z.infer<typeof GoalSource>;

/**
 * A day's goal on the day view: what it sets, where it came from, the energy
 * target with its breakdown (`energyTarget()`), and the macros in grams.
 */
export const DayGoal = z.object({
  values: GoalValues,
  source: GoalSource,
  /** The shared function's answer, as it is: the server does not reshape it. */
  energy: z.custom<EnergyTarget>((value) => typeof value === "object" && value !== null),
  macros: z.object({ protein: z.number(), carbs: z.number(), fat: z.number() }).nullable(),
});
export type DayGoal = z.infer<typeof DayGoal>;
