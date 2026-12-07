import { fixtureId } from "@fitnessflare/schema/fixtures";
import type { LibraryFood, Meal, MealItem } from "../pages/foods/types";
import type { FoodChoice } from "../pages/log/types";
import type { Measure } from "../pages/today/types";
import { CHOICES } from "./log";
import { FOODS } from "./today";

/*
 * Invented foods and meals for the Foods place's mock (T1.4): Alex's own,
 * the household's, a private one, and meals that hold meals. The names and
 * numbers are made up for review.
 */

/** ID groups for the mock meals and items, past Add food's own. */
const MEAL_GROUP = 0x66;
const ITEM_GROUP = 0x67;

function library(choice: FoodChoice, fields: Partial<LibraryFood> = {}): LibraryFood {
  const mark = choice.mark === "openFoodFacts" || choice.mark === "usda" ? "yours" : choice.mark;
  return { ...choice, mark, barcode: null, version: 3, inMyMeals: 0, ...fields };
}

export const LIBRARY = {
  oats: library(CHOICES.oats, { barcode: "5012345678917", inMyMeals: 2 }),
  milk: library(CHOICES.milk, { inMyMeals: 1 }),
  banana: library(CHOICES.banana),
  coffee: library(CHOICES.coffee),
  wrap: library(CHOICES.wrap),
  yoghurt: library(CHOICES.yoghurt, { inMyMeals: 1 }),
  nuts: library(CHOICES.nuts),
  oatMilk: library(CHOICES.oatMilk, { barcode: "5012345678900" }),
  oatcakes: library(CHOICES.oatcakes, { inMyMeals: 1 }),
};

export const LIBRARY_FOODS: LibraryFood[] = Object.values(LIBRARY);

let itemNumber = 0;
const grams = (g: number): { quantity: number; measure: Measure } => ({
  quantity: g,
  measure: { kind: "unit", unit: "g" },
});
function food(
  f: LibraryFood | null,
  name: string,
  amount: { quantity: number; measure: Measure },
): MealItem {
  itemNumber += 1;
  return {
    kind: "food",
    id: fixtureId(ITEM_GROUP, itemNumber),
    foodId: f?.id ?? fixtureId(ITEM_GROUP, 100 + itemNumber),
    name,
    food: f?.food ?? null,
    ...amount,
  };
}
function inner(meal: Meal | null, name: string, quantity = 1): MealItem {
  itemNumber += 1;
  return {
    kind: "meal",
    id: fixtureId(ITEM_GROUP, itemNumber),
    mealId: meal?.id ?? fixtureId(ITEM_GROUP, 100 + itemNumber),
    name,
    meal,
    quantity,
  };
}
function meal(n: number, fields: Omit<Meal, "id" | "version" | "favourite"> & Partial<Meal>): Meal {
  return { id: fixtureId(MEAL_GROUP, n), version: 2, favourite: false, ...fields };
}

const chicken = library({ ...CHOICES.nuts, food: FOODS.chicken, id: fixtureId(ITEM_GROUP, 200) });
const rice = library({ ...CHOICES.nuts, food: FOODS.rice, id: fixtureId(ITEM_GROUP, 201) });
const vegetables = library({
  ...CHOICES.nuts,
  food: FOODS.vegetables,
  id: fixtureId(ITEM_GROUP, 202),
});

/** Alex's own: three foods. */
export const STIR_FRY = meal(1, {
  name: "Chicken stir-fry",
  note: "Rice weighed cooked.",
  mark: "yours",
  favourite: true,
  items: [
    food(chicken, "Chicken breast", grams(150)),
    food(rice, "Boiled rice", grams(180)),
    food(vegetables, "Stir-fry vegetables", grams(150)),
  ],
});

/** The household's, made by someone else: Alex can copy it, not change it. */
export const OVERNIGHT_OATS = meal(2, {
  name: "Overnight oats",
  note: "Make the night before.",
  mark: "household",
  items: [
    food(LIBRARY.oats, "Porridge oats", grams(50)),
    food(LIBRARY.milk, "Semi-skimmed milk", {
      quantity: 150,
      measure: { kind: "unit", unit: "ml" },
    }),
    food(LIBRARY.yoghurt, "Greek yoghurt", grams(100)),
    food(LIBRARY.banana, "Banana", {
      quantity: 1,
      measure: { kind: "portion", id: "banana-medium" },
    }),
  ],
});

/**
 * Someone else's household meal holding a food Alex cannot open: the server
 * gives that item no name and no ID (T1.23).
 */
export const PICNIC_BOX = meal(7, {
  name: "Picnic box",
  note: null,
  mark: "household",
  items: [
    food(LIBRARY.banana, "Banana", {
      quantity: 1,
      measure: { kind: "portion", id: "banana-medium" },
    }),
    {
      kind: "food",
      id: fixtureId(ITEM_GROUP, 300),
      foodId: null,
      name: null,
      food: null,
      ...grams(80),
    },
  ],
});

/** A meal holding a meal: two levels. */
export const SUNDAY_BRUNCH = meal(3, {
  name: "Sunday brunch",
  note: null,
  mark: "yours",
  items: [
    inner(OVERNIGHT_OATS, "Overnight oats"),
    food(LIBRARY.coffee, "Coffee with milk", { quantity: 1, measure: { kind: "count" } }),
  ],
});

/** Three levels: nothing more can go inside it, and it cannot go inside anything that holds a meal. */
export const BRUNCH_FOR_TWO = meal(4, {
  name: "Brunch for two",
  note: null,
  mark: "yours",
  items: [inner(SUNDAY_BRUNCH, "Sunday brunch", 2)],
});

/** Private, holding a private food, and one food that is no longer available. */
export const LUNCHBOX = meal(5, {
  name: "Work lunchbox",
  note: null,
  mark: "private",
  items: [
    food(LIBRARY.wrap, "Chicken wrap", { quantity: 1, measure: { kind: "count" } }),
    food(LIBRARY.oatcakes, "Rough oatcakes", { quantity: 2, measure: { kind: "count" } }),
    food(null, "Granola bar", { quantity: 1, measure: { kind: "count" } }),
  ],
});

/** A household meal of Alex's that holds Alex's private oatcakes. */
export const SNACK_PLATE = meal(6, {
  name: "Snack plate",
  note: null,
  mark: "yours",
  items: [
    food(LIBRARY.oatcakes, "Rough oatcakes", { quantity: 3, measure: { kind: "count" } }),
    food(LIBRARY.nuts, "Mixed nuts", grams(30)),
  ],
});

export const MEALS: Meal[] = [
  STIR_FRY,
  OVERNIGHT_OATS,
  SUNDAY_BRUNCH,
  BRUNCH_FOR_TWO,
  LUNCHBOX,
  SNACK_PLATE,
];

/** Whether an item is a food Alex marked private. */
export const isPrivateFood = (item: MealItem) =>
  item.kind === "food" && item.food !== null && item.food === LIBRARY.oatcakes.food;
