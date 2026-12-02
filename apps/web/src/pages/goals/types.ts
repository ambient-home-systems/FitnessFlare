import type { LocalDate, NutrientKey, Weekday } from "@fitnessflare/schema";

/*
 * What Goals, calculation settings and the first-run profile are given (T1.5,
 * feature spec §10 to §12). T1.7, T1.13 and T1.14 fill these. Amounts are in
 * their stored units: kilocalories, grams, millilitres, kilograms,
 * centimetres.
 */

export type MacroMode = "grams" | "percent";

/** A goal: Today's, a preset's, or one day's. */
export type GoalValues = {
  energy: { kind: "calculated" } | { kind: "typed"; kcal: number };
  macroMode: MacroMode;
  /** Grams, or percentages of the energy target, by `macroMode`. */
  macros: { protein: number; carbs: number; fat: number };
  /** Goals for any other nutrient, each in its own unit. */
  others: { key: NutrientKey; amount: number }[];
  waterMl: number | null;
};

/** Where the day's goal came from (feature spec §10.2's order). */
export type GoalSource =
  | { kind: "usual"; since: LocalDate }
  | { kind: "weekly"; preset: string }
  | { kind: "day" };

export type Preset = { id: string; name: string; goal: GoalValues };

/** One plan per member: off, or on from a day, each weekday a preset's ID or the usual goal. */
export type WeeklyPlan = {
  on: boolean;
  start: LocalDate;
  days: Record<Weekday, string | null>;
};

export type Sex = "female" | "male";

/** What the energy formulas need about the member; null where it is not given. */
export type Profile = {
  birthDate: LocalDate | null;
  sex: Sex | null;
  heightCm: number | null;
  timeZone: string;
};

export type Body = {
  latest: { kg: number; date: LocalDate } | null;
  goalKg: number | null;
};

/** The calculation settings are the shared package's (`energy.ts`, T1.13), stored as they are. */
export type {
  CalculationSettings as CalcSettings,
  FloorSetting,
  Missing,
} from "@fitnessflare/schema";
