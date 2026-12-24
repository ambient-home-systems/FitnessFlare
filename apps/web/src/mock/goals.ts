import { convert } from "@fitnessflare/schema";
import { fixtureId } from "@fitnessflare/schema/fixtures";
import { NEW_MEMBER_GOAL } from "../pages/goals/goals";
import type {
  Body,
  CalcSettings,
  GoalValues,
  Preset,
  Profile,
  WeeklyPlan,
} from "../pages/goals/types";
import type { MealTypeSetting, UnitSettings } from "../pages/settings/SettingsScreens";
import type { Breakdown, Formula } from "../pages/today/types";
import { MEAL_IDS, MOCK_TODAY } from "./today";

/*
 * Invented goals and settings for the T1.5 mocks: Alex's goal, presets, plan,
 * body and calculation settings, Sam's for a member under 18, and the
 * settings under More. Every number is made up for review. The breakdowns
 * show what T1.13's `energy.ts` will give; their resting energy figures for
 * formulas other than Mifflin-St Jeor are invented, not worked out.
 */

const PRESET_GROUP = 0x68;

/** Alex: born 14 Mar 1985, male, 178 cm, 80 kg on 28 Nov. */
export const ALEX_PROFILE: Profile = {
  birthDate: "1985-03-14",
  sex: "male",
  heightCm: 178,
  timeZone: "America/New_York",
};

export const ALEX_BODY: Body = {
  latest: { kg: 80, date: "2026-11-28" },
  goalKg: convert(170, "lb", "kg"),
};

export const ALEX_GOAL: GoalValues = {
  energy: { kind: "calculated" },
  macroMode: "grams",
  macros: { protein: 140, carbs: 250, fat: 75 },
  others: [
    { key: "fiber", amount: 30 },
    { key: "sugars", amount: 65 },
    { key: "sodium", amount: 2300 },
  ],
  waterMl: convert(64, "floz", "ml"),
};

export const TYPED_GOAL: GoalValues = { ...ALEX_GOAL, energy: { kind: "typed", kcal: 2000 } };

export const PRESETS: Preset[] = [
  {
    id: fixtureId(PRESET_GROUP, 1),
    name: "Training day",
    goal: {
      ...ALEX_GOAL,
      energy: { kind: "typed", kcal: 2600 },
      macros: { protein: 160, carbs: 320, fat: 80 },
    },
  },
  {
    id: fixtureId(PRESET_GROUP, 2),
    name: "Rest day",
    goal: {
      ...ALEX_GOAL,
      energy: { kind: "typed", kcal: 1900 },
      macros: { protein: 140, carbs: 190, fat: 70 },
    },
  },
];

const [training, rest] = PRESETS as [Preset, Preset];

export const PLAN_OFF: WeeklyPlan = {
  on: false,
  start: MOCK_TODAY,
  days: {
    monday: null,
    tuesday: null,
    wednesday: null,
    thursday: null,
    friday: null,
    saturday: null,
    sunday: null,
  },
};

export const PLAN_ON: WeeklyPlan = {
  on: true,
  start: "2026-11-23",
  days: {
    monday: training.id,
    tuesday: rest.id,
    wednesday: training.id,
    thursday: rest.id,
    friday: training.id,
    saturday: null,
    sunday: rest.id,
  },
};

export const ALEX_CALC: CalcSettings = {
  formula: "mifflin",
  activity: "light",
  mode: "loseGently",
  customPercent: -10,
  weeklyKg: -0.5,
  floor: "standard",
  floorKcal: 1700,
  expenditure: "formula",
  measuredResting: false,
  exercise: "none",
  weekdayShift: [0, 0, 0, 0, 0, 0, 0],
};

/** What each formula needs that Alex has not given: only body fat, which arrives in Phase 2. */
export const ALEX_MISSING: Record<
  Formula,
  ("bodyFat" | "height" | "birthDate" | "sex" | "weight")[]
> = {
  mifflin: [],
  harris: [],
  oxford: [],
  katch: ["bodyFat"],
  cunningham: ["bodyFat"],
};

/** A new member with no profile: every formula needs something. */
export const EMPTY_MISSING: typeof ALEX_MISSING = {
  mifflin: ["weight", "height", "birthDate", "sex"],
  harris: ["weight", "height", "birthDate", "sex"],
  oxford: ["weight", "birthDate", "sex"],
  katch: ["weight", "bodyFat"],
  cunningham: ["weight", "bodyFat"],
};

/** Alex with no height given. */
export const NO_HEIGHT_MISSING: typeof ALEX_MISSING = {
  ...ALEX_MISSING,
  mifflin: ["height"],
  harris: ["height"],
};

/** Alex with no sex given: Mifflin, Harris and Oxford need it. */
export const NO_SEX_MISSING: typeof ALEX_MISSING = {
  ...ALEX_MISSING,
  mifflin: ["sex"],
  harris: ["sex"],
  oxford: ["sex"],
};

/** Sam, 15: Oxford (Henry) alone, gaining gently. The resting figure is invented for review. */
export const SAM_CALC: CalcSettings = {
  ...ALEX_CALC,
  formula: "oxford",
  mode: "gainGently",
  activity: "active",
};
const SAM_RESTING = 1480;
export const SAM_BREAKDOWN: Breakdown = {
  source: { kind: "calculated" },
  resting: { formula: "oxford", weightKg: 55, heightCm: null, age: 15, kcal: SAM_RESTING },
  activity: { level: "active", multiplier: 1.55, kcal: SAM_RESTING * 1.55 },
  goal: { mode: "gainGently", percent: 5, kcal: SAM_RESTING * 1.55 * 1.05 },
  floor: null,
  calculated: SAM_RESTING * 1.55 * 1.05,
};

/** The standard floor for Alex: the higher of resting energy and 1,500 kcal. */
export const ALEX_FLOOR = 10 * 80 + 6.25 * 178 - 5 * 41 + 5;

export const US_UNITS: UnitSettings = {
  energy: "kcal",
  water: "floz",
  weight: "lb",
  height: "ftin",
  weekStart: "sunday",
  dates: "dayMonth",
  tape: "in",
  temperature: "f",
  glucose: "mgdl",
};

export const METRIC_UNITS: UnitSettings = {
  energy: "kj",
  water: "ml",
  weight: "kg",
  height: "cm",
  weekStart: "monday",
  dates: "dayMonth",
  tape: "cm",
  temperature: "c",
  glucose: "mmoll",
};

export const MEAL_TYPES: MealTypeSetting[] = [
  {
    id: MEAL_IDS.breakfast,
    name: "Breakfast",
    time: "06:00",
    hidden: false,
    builtIn: true,
    entries: 120,
  },
  { id: MEAL_IDS.lunch, name: "Lunch", time: "11:00", hidden: false, builtIn: true, entries: 96 },
  {
    id: MEAL_IDS.dinner,
    name: "Dinner",
    time: "17:00",
    hidden: false,
    builtIn: true,
    entries: 101,
  },
  { id: MEAL_IDS.snack, name: "Snack", time: null, hidden: false, builtIn: true, entries: 64 },
  {
    id: fixtureId(PRESET_GROUP, 20),
    name: "Pre-workout",
    time: "16:00",
    hidden: false,
    builtIn: false,
    entries: 14,
  },
  {
    id: fixtureId(PRESET_GROUP, 21),
    name: "Supper",
    time: null,
    hidden: true,
    builtIn: false,
    entries: 0,
  },
];

export const NEW_GOAL = NEW_MEMBER_GOAL;
export const TIME_ZONES = [
  "America/New_York",
  "America/Chicago",
  "America/Denver",
  "America/Los_Angeles",
  "Europe/London",
];
