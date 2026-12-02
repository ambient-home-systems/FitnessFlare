import { fixtureId } from "@fitnessflare/schema/fixtures";
import type { Choice, FoodChoice, MealOption, SourceAnswer } from "../pages/log/types";
import type { FoodSnapshot, TodayUnits } from "../pages/today/types";
import { FOODS, MEAL_IDS, MOCK_TODAY, STIR_FRY_ID } from "./today";

/*
 * Invented foods for Add food's mock (T1.3): Alex's recent foods and
 * favourites, the household's meals, a search for "oat", and what two online
 * providers might answer. The products, brands, barcodes and numbers are made
 * up for review; none is a real provider's answer.
 */

/** ID groups for the mock library, past Today's own. */
const FOOD_GROUP = 0x64;
const MEAL_GROUP = 0x65;

export const LOG_UNITS: TodayUnits = {
  energy: "kcal",
  water: "floz",
  weight: "lb",
  height: "ftin",
};

/** A new member's four meal types and their usual times (feature spec §4.1). */
export const MEAL_OPTIONS: MealOption[] = [
  { id: MEAL_IDS.breakfast, name: "Breakfast", time: "06:00" },
  { id: MEAL_IDS.lunch, name: "Lunch", time: "11:00" },
  { id: MEAL_IDS.dinner, name: "Dinner", time: "17:00" },
  { id: MEAL_IDS.snack, name: "Snack", time: null },
];

/** Monday's lunch, as the Log button suggests it at half past twelve. */
export const LOG_TARGET = { mealId: MEAL_IDS.lunch, date: MOCK_TODAY };

let n = 0;
function choice(
  food: FoodSnapshot,
  fields: Partial<Omit<FoodChoice, "kind" | "food">> = {},
): FoodChoice {
  n += 1;
  return {
    kind: "food",
    id: fixtureId(FOOD_GROUP, n),
    food,
    mark: "yours",
    favourite: false,
    note: null,
    defaultPortion: null,
    last: null,
    ...fields,
  };
}

const OAT_MILK: FoodSnapshot = {
  name: "Oat milk",
  brand: "Glen Farm",
  basis: { amount: 100, unit: "ml" },
  nutrients: { energy: 46, protein: 1, carbs: 6.7, fat: 1.5, fiber: 0.8, sugars: 3.2, sodium: 40 },
  portions: [{ id: "oat-milk-glass", name: "glass", plural: "glasses", size: 250 }],
};

const OATCAKES: FoodSnapshot = {
  name: "Rough oatcakes",
  brand: "Hillside",
  basis: { amount: 1, unit: "count", label: "oatcake", plural: "oatcakes" },
  nutrients: {
    energy: 45,
    protein: 1.1,
    carbs: 5.6,
    fat: 1.9,
    fiber: 0.9,
    sugars: 0.1,
    sodium: 48,
  },
  portions: [{ id: "oatcakes-pack", name: "pack", plural: "packs", size: 10 }],
};

const BARISTA: FoodSnapshot = {
  name: "Oat drink barista",
  brand: "Field Mill",
  basis: { amount: 100, unit: "ml" },
  // As a provider might state it: no fibre, sugars or sodium.
  nutrients: { energy: 59, protein: 1, carbs: 6.6, fat: 3 },
  portions: [],
};

export const CHOICES = {
  oats: choice(FOODS.oats, {
    favourite: true,
    last: { quantity: 60, measure: { kind: "unit", unit: "g" } },
  }),
  milk: choice(FOODS.milk, { last: { quantity: 200, measure: { kind: "unit", unit: "ml" } } }),
  banana: choice(FOODS.banana, {
    mark: "household",
    defaultPortion: "banana-medium",
    last: { quantity: 1, measure: { kind: "portion", id: "banana-medium" } },
  }),
  coffee: choice(FOODS.coffee, { last: { quantity: 1, measure: { kind: "count" } } }),
  wrap: choice(FOODS.wrap, {
    mark: "household",
    note: "From the deli on the corner. The label is per wrap.",
    last: { quantity: 1, measure: { kind: "count" } },
  }),
  yoghurt: choice(FOODS.yoghurt, {
    favourite: true,
    defaultPortion: "yoghurt-pot",
    last: { quantity: 250, measure: { kind: "unit", unit: "g" } },
  }),
  /** A food with only a basis: it opens at 100 g. */
  nuts: choice(FOODS.nuts),
  oatMilk: choice(OAT_MILK, {
    mark: "household",
    defaultPortion: "oat-milk-glass",
    note: "Shake before pouring.",
  }),
  oatcakes: choice(OATCAKES, { mark: "private" }),
  barista: choice(BARISTA, { id: "off-5012345678900", mark: "openFoodFacts" }),
  baristaUsda: choice(
    {
      name: "Oat milk, barista style",
      brand: null,
      basis: { amount: 240, unit: "ml" },
      nutrients: { energy: 140, protein: 2, carbs: 16, fat: 7, fiber: 2, sugars: 7, sodium: 100 },
      portions: [{ id: "usda-cup", name: "cup", plural: "cups", size: 240 }],
    },
    { id: "usda-2650001", mark: "usda" },
  ),
  unsweetened: choice(
    {
      name: "Oat milk unsweetened",
      brand: "Brookside",
      basis: { amount: 100, unit: "ml" },
      nutrients: { energy: 40, protein: 0.3, carbs: 6.5, fat: 1.4, sugars: 0, sodium: 38 },
      portions: [],
    },
    { id: "off-5098765432109", mark: "openFoodFacts" },
  ),
} satisfies Record<string, FoodChoice>;

const meal = (k: number, fields: Omit<Extract<Choice, { kind: "meal" }>, "kind" | "id">) => ({
  kind: "meal" as const,
  id: fixtureId(MEAL_GROUP, k),
  ...fields,
});

const MEALS: Choice[] = [
  { kind: "meal", id: STIR_FRY_ID, name: "Chicken stir-fry", items: 3, energy: 534, mark: "yours" },
  meal(1, { name: "Overnight oats", items: 4, energy: 412, mark: "household" }),
  meal(2, { name: "Work lunchbox", items: 3, energy: 640, mark: "private" }),
];

export const LISTS = {
  recent: [
    CHOICES.yoghurt,
    CHOICES.wrap,
    MEALS[0] as Choice,
    CHOICES.coffee,
    CHOICES.banana,
    CHOICES.milk,
    CHOICES.oats,
  ] as Choice[],
  favourites: [CHOICES.yoghurt, CHOICES.oats] as Choice[],
  meals: MEALS,
};

/** "oat" in the library: the member's own first, then the household's, with a meal that matches. */
export const OAT_LIBRARY: Choice[] = [
  CHOICES.oats,
  CHOICES.oatcakes,
  CHOICES.oatMilk,
  MEALS[1] as Choice,
];

/** "oat milk" online. */
export const OAT_ONLINE = {
  openFoodFacts: [CHOICES.barista, CHOICES.unsweetened],
  usda: [CHOICES.baristaUsda],
};

/** The barcode scanned: the household's oat milk has it, and so does Open Food Facts. */
export const SCANNED = "5012345678900";
/** A barcode nobody has: the spec's own example. */
export const UNKNOWN_CODE = "012345678905";

export const SCAN_SOURCES: SourceAnswer[] = [
  { source: "household", answer: CHOICES.oatMilk },
  { source: "openFoodFacts", answer: CHOICES.barista },
  { source: "usda", answer: "failed" },
];

/** Two of the library's foods with the scanned barcode. */
export const SEVERAL: Choice[] = [
  {
    ...CHOICES.oatMilk,
    food: { ...OAT_MILK, name: "Oat milk, barista" },
    id: fixtureId(FOOD_GROUP, 90),
    mark: "yours",
  },
  CHOICES.oatMilk,
];
