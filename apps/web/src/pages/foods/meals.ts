import {
  convert,
  KCAL_PER_GRAM,
  type NutrientAmounts,
  type NutrientKey,
} from "@fitnessflare/schema";
import { addAmounts, amountsOf } from "../today/reading";
import type { EnergyUnit, FoodSnapshot } from "../today/types";
import type { FoodDraft, Meal, MealItem } from "./types";

/*
 * The rules behind meals and the food editor that are not drawing, tested on
 * their own (feature spec §8 and §9).
 */

/** Portions on one food (feature spec §1.6). T1.8 moves it into `LIMITS` with the food schema. */
export const PORTIONS_PER_FOOD = 20;

/** A meal may hold meals to a depth of three (feature spec §9.2). */
export const MAX_MEAL_DEPTH = 3;

/** How many levels a meal has: 1 for a meal of foods alone. An unavailable inner meal counts as nothing. */
export function mealDepth(meal: Meal): number {
  let deepest = 0;
  for (const item of meal.items) {
    if (item.kind === "meal" && item.meal) {
      deepest = Math.max(deepest, mealDepth(item.meal));
    }
  }
  return deepest + 1;
}

/** Whether `meal` holds `id`, itself included, at any depth. */
export function holds(meal: Meal, id: string): boolean {
  if (meal.id === id) return true;
  return meal.items.some(
    (item) => item.kind === "meal" && item.meal !== null && holds(item.meal, id),
  );
}

/**
 * Why `candidate` cannot be added to `host`, or null if it can: it is the
 * host, or holds it; or the host would then be more than three deep. `depthAbove`
 * is how many levels sit above the host already, when the host is itself
 * inside meals.
 */
export function cannotAdd(host: Meal, candidate: Meal, depthAbove = 0): "itself" | "depth" | null {
  if (holds(candidate, host.id)) return "itself";
  if (depthAbove + 1 + mealDepth(candidate) > MAX_MEAL_DEPTH) return "depth";
  return null;
}

/** Every food a meal logs, at `servings` of the meal: each food once, inner meals' included, unavailable ones skipped. */
export function mealLeaves(
  meal: Meal,
  servings = 1,
): { item: Extract<MealItem, { kind: "food" }> & { food: FoodSnapshot }; quantity: number }[] {
  const out: ReturnType<typeof mealLeaves> = [];
  for (const item of meal.items) {
    if (item.kind === "food") {
      if (item.food)
        out.push({ item: { ...item, food: item.food }, quantity: item.quantity * servings });
    } else if (item.meal) {
      out.push(...mealLeaves(item.meal, item.quantity * servings));
    }
  }
  return out;
}

/** A meal's totals, worked out from its items as they are now. */
export function mealTotals(meal: Meal, servings = 1): NutrientAmounts {
  return addAmounts(
    mealLeaves(meal, servings).map(({ item, quantity }) =>
      amountsOf(item.food, quantity, item.measure),
    ),
  );
}

/** What one item comes to, at one serving of its meal; empty when it is unavailable. */
export function itemTotals(item: MealItem): NutrientAmounts {
  if (item.kind === "food") {
    return item.food ? amountsOf(item.food, item.quantity, item.measure) : {};
  }
  return item.meal ? mealTotals(item.meal, item.quantity) : {};
}

export function isUnavailable(item: MealItem): boolean {
  return item.kind === "food" ? item.food === null : item.meal === null;
}

/** Whether a meal holds, at any depth, a food its creator marked private. */
export function holdsPrivate(meal: Meal, isPrivate: (item: MealItem) => boolean): boolean {
  return meal.items.some(
    (item) =>
      isPrivate(item) ||
      (item.kind === "meal" && item.meal !== null && holdsPrivate(item.meal, isPrivate)),
  );
}

/**
 * The energy check (feature spec §8): with energy and all three macros
 * typed, the macros' energy at 4, 4 and 9 kcal a gram, when the typed energy
 * differs from it by more than a fifth and by more than 20 kcal. Never blocks
 * saving. Energy in kilocalories.
 */
export function energyCheck(nutrients: NutrientAmounts): number | null {
  const { energy, protein, carbs, fat } = nutrients;
  if (energy === undefined || protein === undefined || carbs === undefined || fat === undefined) {
    return null;
  }
  const fromMacros =
    protein * KCAL_PER_GRAM.protein + carbs * KCAL_PER_GRAM.carbs + fat * KCAL_PER_GRAM.fat;
  const gap = Math.abs(energy - fromMacros);
  return gap > 20 && gap > fromMacros / 5 ? fromMacros : null;
}

export type DraftField =
  | "name"
  | "barcode"
  | "basisAmount"
  | "basisLabel"
  | `nutrient:${string}`
  | `portion:${string}`
  | `portionSize:${string}`;

export type DraftProblem =
  | "required"
  | "notANumber"
  | "negative"
  | "digits"
  | "tooMany"
  | "notMore";

/** A blank field is unknown; anything else must be a number, not negative. */
function readNumber(text: string): number | null | "bad" {
  const trimmed = text.trim().replace(",", ".");
  if (trimmed === "") return null;
  const value = Number(trimmed);
  return Number.isFinite(value) ? value : "bad";
}

/**
 * What is wrong with a food as typed (feature spec §8), field by field, in
 * the order the editor shows them, and the food it would save: nutrients in
 * their stored units, energy in kilocalories, nothing rounded.
 */
export function readDraft(
  draft: FoodDraft,
  energyUnit: EnergyUnit,
): { problems: [DraftField, DraftProblem][]; nutrients: NutrientAmounts } {
  const problems: [DraftField, DraftProblem][] = [];
  if (draft.name.trim() === "") problems.push(["name", "required"]);
  if (draft.barcode.trim() !== "" && !/^\d+$/.test(draft.barcode.trim())) {
    problems.push(["barcode", "digits"]);
  }
  const basis = readNumber(draft.basisAmount);
  if (basis === null) problems.push(["basisAmount", "required"]);
  else if (basis === "bad") problems.push(["basisAmount", "notANumber"]);
  else if (!(basis > 0)) problems.push(["basisAmount", "notMore"]);
  if (draft.basisUnit === "count" && draft.basisLabel.trim() === "") {
    problems.push(["basisLabel", "required"]);
  }
  const nutrients: NutrientAmounts = {};
  for (const [key, text] of Object.entries(draft.nutrients)) {
    const value = readNumber(text);
    if (value === null) {
      if (key === "energy") problems.push(["nutrient:energy", "required"]);
      continue;
    }
    if (value === "bad") problems.push([`nutrient:${key}`, "notANumber"]);
    else if (value < 0) problems.push([`nutrient:${key}`, "negative"]);
    else
      nutrients[key as NutrientKey] = key === "energy" ? convert(value, energyUnit, "kcal") : value;
  }
  if (draft.nutrients.energy === undefined) problems.push(["nutrient:energy", "required"]);
  if (draft.portions.length > PORTIONS_PER_FOOD) {
    problems.push([`portion:${draft.portions[PORTIONS_PER_FOOD]?.id ?? ""}`, "tooMany"]);
  }
  for (const portion of draft.portions) {
    const size = readNumber(portion.size);
    // The name's problem shows on the name, the size's on the size: each can be wrong alone.
    if (portion.name.trim() === "") problems.push([`portion:${portion.id}`, "required"]);
    if (size === null || size === "bad" || !(size > 0))
      problems.push([`portionSize:${portion.id}`, "notMore"]);
  }
  return { problems, nutrients };
}
