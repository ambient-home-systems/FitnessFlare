import { z } from "zod";
import { Id } from "./id";
import type { Unit } from "./units";

/*
 * The nutrients the app knows (implementation plan §6.2 and §7.1). A food
 * states each one against its basis; energy, protein, carbs and fat are
 * columns, and every other nutrient is a key in a JSON object. A member's
 * own nutrient's key is `custom:<id>`.
 *
 * A nutrient's key is also its display name key: the web app's strings have a
 * name for each one, and its typecheck fails if one is missing.
 *
 * The list is this project's own, in the order of a nutrition label, using
 * the common names of nutrition science.
 */

/** The units a nutrient is measured in, all stored as they are. */
export const NUTRIENT_UNITS = ["kcal", "g", "mg", "ug"] as const satisfies readonly Unit[];
export const NutrientUnit = z.enum(NUTRIENT_UNITS);
export type NutrientUnit = z.infer<typeof NutrientUnit>;

/**
 * Which way a goal for a nutrient points: `minimum` is reached by eating at
 * least that much (fibre); `maximum` is a limit, and Today reads it as one
 * (sodium); `target` is aimed at from either side (energy). A member can
 * change any nutrient's direction; these are the defaults.
 */
export const GoalDirection = z.enum(["minimum", "maximum", "target"]);
export type GoalDirection = z.infer<typeof GoalDirection>;

/** Groups the settings screen lists nutrients under. */
export const NutrientGroup = z.enum([
  "energy",
  "macro",
  "fat",
  "carb",
  "mineral",
  "vitamin",
  "other",
]);
export type NutrientGroup = z.infer<typeof NutrientGroup>;

export type NutrientDefinition = {
  readonly key: string;
  readonly unit: NutrientUnit;
  readonly direction: GoalDirection;
  readonly group: NutrientGroup;
};

/** Every built-in nutrient, in the order a label lists them. */
export const NUTRIENTS = [
  { key: "energy", unit: "kcal", direction: "target", group: "energy" },
  { key: "protein", unit: "g", direction: "minimum", group: "macro" },
  { key: "carbs", unit: "g", direction: "target", group: "macro" },
  { key: "fat", unit: "g", direction: "target", group: "macro" },
  { key: "saturatedFat", unit: "g", direction: "maximum", group: "fat" },
  { key: "transFat", unit: "g", direction: "maximum", group: "fat" },
  { key: "monounsaturatedFat", unit: "g", direction: "target", group: "fat" },
  { key: "polyunsaturatedFat", unit: "g", direction: "target", group: "fat" },
  { key: "cholesterol", unit: "mg", direction: "maximum", group: "fat" },
  { key: "fiber", unit: "g", direction: "minimum", group: "carb" },
  { key: "sugars", unit: "g", direction: "maximum", group: "carb" },
  { key: "addedSugars", unit: "g", direction: "maximum", group: "carb" },
  { key: "sodium", unit: "mg", direction: "maximum", group: "mineral" },
  { key: "potassium", unit: "mg", direction: "minimum", group: "mineral" },
  { key: "calcium", unit: "mg", direction: "minimum", group: "mineral" },
  { key: "iron", unit: "mg", direction: "minimum", group: "mineral" },
  { key: "magnesium", unit: "mg", direction: "minimum", group: "mineral" },
  { key: "zinc", unit: "mg", direction: "minimum", group: "mineral" },
  { key: "vitaminA", unit: "ug", direction: "minimum", group: "vitamin" },
  { key: "vitaminC", unit: "mg", direction: "minimum", group: "vitamin" },
  { key: "vitaminD", unit: "ug", direction: "minimum", group: "vitamin" },
  { key: "vitaminE", unit: "mg", direction: "minimum", group: "vitamin" },
  { key: "vitaminK", unit: "ug", direction: "minimum", group: "vitamin" },
  { key: "vitaminB6", unit: "mg", direction: "minimum", group: "vitamin" },
  { key: "vitaminB12", unit: "ug", direction: "minimum", group: "vitamin" },
  { key: "folate", unit: "ug", direction: "minimum", group: "vitamin" },
  { key: "caffeine", unit: "mg", direction: "maximum", group: "other" },
  { key: "alcohol", unit: "g", direction: "maximum", group: "other" },
] as const satisfies readonly NutrientDefinition[];

/** A built-in nutrient's key. */
export type BuiltInNutrientKey = (typeof NUTRIENTS)[number]["key"];

export const BUILT_IN_NUTRIENT_KEYS = NUTRIENTS.map((n) => n.key) as BuiltInNutrientKey[];
export const BuiltInNutrientKey = z.enum(
  BUILT_IN_NUTRIENT_KEYS as [BuiltInNutrientKey, ...BuiltInNutrientKey[]],
);

/** The four nutrients a food and a diary entry keep in columns, so reports can sum them in SQL. */
export const COLUMN_NUTRIENTS = [
  "energy",
  "protein",
  "carbs",
  "fat",
] as const satisfies readonly BuiltInNutrientKey[];

/** What a new member sees on Today until they choose: energy, the three macros, fibre, sugars, sodium. */
export const DEFAULT_SHOWN_NUTRIENTS = [
  "energy",
  "protein",
  "carbs",
  "fat",
  "fiber",
  "sugars",
  "sodium",
] as const satisfies readonly BuiltInNutrientKey[];

const BY_KEY = new Map<string, (typeof NUTRIENTS)[number]>(NUTRIENTS.map((n) => [n.key, n]));

/** A built-in nutrient's definition. */
export function nutrient(key: BuiltInNutrientKey): (typeof NUTRIENTS)[number] {
  return BY_KEY.get(key) as (typeof NUTRIENTS)[number];
}

const CUSTOM_PREFIX = "custom:";

/** The key of a member's own nutrient, from its row's ID. */
export function customNutrientKey(id: Id): `custom:${string}` {
  return `${CUSTOM_PREFIX}${id}`;
}

/** True for a built-in key, or `custom:` and an ID. */
export function isNutrientKey(value: string): boolean {
  if (BY_KEY.has(value)) return true;
  return value.startsWith(CUSTOM_PREFIX) && Id.safeParse(value.slice(CUSTOM_PREFIX.length)).success;
}

/** A nutrient's key: built in, or `custom:<id>`. */
export const NutrientKey = z.string().refine(isNutrientKey, "Not a nutrient");
export type NutrientKey = BuiltInNutrientKey | `custom:${string}`;

/**
 * Amounts of nutrients, each in its own unit, as a food states them against
 * its basis or a diary entry sums them. A nutrient that is not known is left
 * out, never stored as zero.
 */
export const NutrientAmounts = z.record(
  NutrientKey,
  z.number().nonnegative("Must not be negative").finite(),
);
export type NutrientAmounts = Partial<Record<NutrientKey, number>>;

/**
 * Kilocalories in a gram of each energy-giving nutrient: the Atwater general
 * factors (FAO, Food energy: methods of analysis and conversion factors,
 * 2003, §3.2). Used to turn macro percentages of the energy target into grams
 * and back. Fibre is not listed: labels differ on whether it counts within
 * carbohydrate, so the app takes a food's stated energy as given.
 */
export const KCAL_PER_GRAM = {
  protein: 4,
  carbs: 4,
  fat: 9,
  alcohol: 7,
} as const satisfies Partial<Record<BuiltInNutrientKey, number>>;
