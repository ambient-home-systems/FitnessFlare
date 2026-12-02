import type {
  BuiltInNutrientKey,
  GoalDirection,
  LocalDate,
  NutrientAmounts,
  NutrientKey,
  NutrientUnit,
} from "@fitnessflare/schema";

/*
 * What Today is given (feature spec §3). T1.2 draws the screen from these
 * shapes and fixtures; T1.15 fills them from the day view. Every amount is in
 * its stored unit (grams, millilitres, kilocalories) and is converted only
 * where it is shown.
 */

/** How a food states its nutrients: per an amount of grams, of millilitres, or of something counted. */
export type FoodBasis =
  | { amount: number; unit: "g" | "ml" }
  | { amount: number; unit: "count"; label: string; plural: string };

/**
 * A named amount of a food, such as "1 slice" (30 g); its size is in the basis
 * unit. `plural` is its name for more than one: "2 slices" (T1.6).
 */
export type Portion = { id: string; name: string; plural: string; size: number };

/** The food as it was when the entry was logged. An entry never reads the food as it is now. */
export type FoodSnapshot = {
  name: string;
  brand: string | null;
  basis: FoodBasis;
  /** Per basis. A nutrient the food does not state is absent: unknown, not zero. */
  nutrients: NutrientAmounts;
  portions: Portion[];
};

/** The units a mass or a volume can be logged in, beside the food's portions (feature spec §5). */
export const MASS_UNITS = ["g", "oz"] as const;
export const VOLUME_UNITS = ["ml", "floz", "cup", "tbsp", "tsp"] as const;
export type MeasureUnit = (typeof MASS_UNITS)[number] | (typeof VOLUME_UNITS)[number];

/** What an amount is counted in: a unit, one of the food's portions, or a count food's own basis. */
export type Measure =
  | { kind: "unit"; unit: MeasureUnit }
  | { kind: "portion"; id: string }
  | { kind: "count" };

export type DiaryEntry = {
  id: string;
  version: number;
  food: FoodSnapshot;
  quantity: number;
  measure: Measure;
  /** The entry's own note; never the food's. */
  note: string | null;
};

/** A row of a meal card: an entry, or a logged meal holding its entries. */
export type DiaryItem =
  | { kind: "entry"; entry: DiaryEntry }
  | { kind: "meal"; id: string; name: string; entries: DiaryEntry[] };

/** One meal type's card for the day. */
export type MealSection = { id: string; name: string; items: DiaryItem[] };

export type WaterLog = {
  id: string;
  loggedAt: string;
  /** What it counts as, the container's share already applied once at logging. */
  amountMl: number;
  container: string | null;
};

export type WaterContainer = {
  id: string;
  name: string;
  sizeMl: number;
  /** The share of its volume a drink counts as: 1 for water. */
  countsAs: number;
};

/** A nutrient as the member has set it up: its name, unit and how Today reads it. */
export type NutrientSetting = {
  key: NutrientKey;
  /** A custom nutrient's name; a built-in one is named from the strings. */
  name?: string;
  unit: NutrientUnit;
  direction: GoalDirection;
  group: "energy" | "macro" | "fat" | "carb" | "mineral" | "vitamin" | "other" | "custom";
};

export type EnergyUnit = "kcal" | "kj";
export type WaterUnit = "floz" | "ml" | "l";
export type WeightUnit = "lb" | "kg" | "st";
export type HeightUnit = "ftin" | "cm";

export type TodayUnits = {
  energy: EnergyUnit;
  water: WaterUnit;
  weight: WeightUnit;
  height: HeightUnit;
};

/**
 * The coach's one finding for the day (feature spec §3.3). T1.15's `coach.ts`
 * in the shared package returns it; the screen words it, in the past tense
 * on a day before today.
 */
export type CoachFinding =
  | { kind: "energyOver"; over: number }
  | { kind: "limitOver"; nutrient: NutrientKey; over: number }
  | {
      kind: "behind";
      nutrient: NutrientKey;
      behind: number;
      suggestion: {
        food: FoodSnapshot;
        quantity: number;
        measure: Measure;
        gives: number;
      } | null;
    }
  | { kind: "onTarget" };

export type Formula = "mifflin" | "harris" | "oxford" | "katch" | "cunningham";
export type ActivityLevel = "sitting" | "light" | "active" | "very" | "extreme";
export type GoalMode =
  | "maintain"
  | "loseGently"
  | "loseSteadily"
  | "gainGently"
  | "gainSteadily"
  | "custom"
  | "weekly";

/**
 * "How today's target is worked out" (feature spec §11.5): each step of the
 * calculation and what it came to, and what set the day's target. T1.13's
 * `energy.ts` gives the calculation; T1.5 draws the same breakdown live on
 * calculation settings.
 */
export type Breakdown = {
  /** What set the day's target: the calculation, or something that took its place. */
  source:
    | { kind: "calculated" }
    | { kind: "typed" }
    | { kind: "weekly"; preset: string }
    | { kind: "day" };
  resting: {
    formula: Formula;
    weightKg: number;
    heightCm: number | null;
    age: number;
    kcal: number;
  };
  activity: { level: ActivityLevel; multiplier: number; kcal: number };
  goal: { mode: GoalMode; percent: number; kcal: number };
  /** Only when the safety floor moved the target. */
  floor: { from: number; to: number; by: "resting" | "minimum" } | null;
  /** What the calculation came to, after the floor. */
  calculated: number;
};

/** The day on Today, as the screen draws it. */
export type TodayDay = {
  date: LocalDate;
  /** The phone's today, which decides the title and the coach's tense. */
  today: LocalDate;
  timeZone: string;
  units: TodayUnits;
  meals: MealSection[];
  water: { entries: WaterLog[]; goalMl: number | null; containers: WaterContainer[] };
  /** The day's energy target in kilocalories; null with no complete profile and no typed goal. */
  target: number | null;
  /** The day's goals for every nutrient but energy, each in its own unit. */
  goals: NutrientAmounts;
  /** Every nutrient, the member's own included, in their settings order. */
  nutrients: NutrientSetting[];
  /** The nutrients shown on Today's card beyond energy and the three macros. */
  shown: NutrientKey[];
  coach: CoachFinding | null;
  breakdown: Breakdown | null;
};

/** The three macros, in the order Today draws them. */
export const MACROS = ["protein", "carbs", "fat"] as const satisfies readonly BuiltInNutrientKey[];
export type Macro = (typeof MACROS)[number];
