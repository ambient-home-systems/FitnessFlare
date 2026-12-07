import {
  Food,
  type FoodBasis,
  Id,
  type MealItemInput,
  Meal as MealSchema,
  newId,
  pluralOf,
  type Meal as ServerMeal,
  type UpdateFoodRequest,
} from "@fitnessflare/schema";
import { z } from "zod";
import { foodChoice, markOf, snapshotOf } from "../log/fromLibrary";
import type { EnergyUnit } from "../today/types";
import { draftOf } from "./FoodEditorScreen";
import type { MealDraft } from "./MealEditorScreen";
import { readDraft } from "./meals";
import type { FoodDraft, LibraryFood, Meal, MealItem } from "./types";

/*
 * The library as the Foods place, the food editor and meals draw it (T1.18):
 * the server's foods and meals mapped to the shapes T1.4 drew from fixtures,
 * and the editors' drafts mapped back to what saving sends. Amounts stay in
 * their stored units.
 */

/** A library food as its own screen shows it. A food from a list is in none of the member's meals it knows of. */
export function libraryFood(food: Food, inMyMeals = 0): LibraryFood {
  return {
    ...foodChoice(food),
    mark: markOf(food),
    barcode: food.barcode,
    version: food.version,
    inMyMeals,
  };
}

/** A meal as its screen and editor draw it, inner meals included, each item as it is now. */
export function libraryMeal(meal: ServerMeal): Meal {
  return {
    id: meal.id,
    name: meal.name,
    note: meal.note,
    mark: markOf(meal),
    favourite: meal.favourite,
    version: meal.version,
    items: meal.items.map(
      (item): MealItem =>
        item.kind === "food"
          ? {
              kind: "food",
              id: item.id,
              foodId: item.foodId,
              name: item.name,
              food: item.food ? snapshotOf(item.food) : null,
              quantity: item.quantity,
              measure: item.measure,
            }
          : {
              kind: "meal",
              id: item.id,
              mealId: item.mealId,
              name: item.name,
              meal: item.meal ? libraryMeal(item.meal) : null,
              quantity: item.quantity,
            },
    ),
  };
}

/** The editor's fields for a saved food: a copy of a household food starts from the same, and is the member's. */
export function foodDraftOf(food: Food, energy: EnergyUnit, copy = false): FoodDraft {
  return draftOf(
    food,
    {
      barcode: food.barcode,
      note: food.note,
      // A copy is the household's until the member says otherwise, like any new food.
      private: copy ? false : food.visibility === "private",
      defaultPortion: food.portions.find((p) => p.isDefault)?.id ?? null,
    },
    energy,
  );
}

/** The editor's fields for a saved meal. A copy leaves out what is no longer available: it could not be saved. */
export function mealDraftOf(meal: Meal, copy = false): MealDraft {
  return {
    name: meal.name,
    note: meal.note ?? "",
    private: copy ? false : meal.mark === "private",
    items: copy
      ? meal.items.filter((i) => (i.kind === "food" ? i.food : i.meal) !== null)
      : meal.items,
  };
}

/**
 * The server's IDs for what the editors make: a new portion or item has an
 * ID of the screen's own until it is saved. Each keeps the ID it was first
 * given, so saving again after a dropped answer sends the same.
 */
export function idMaker() {
  const made = new Map<string, string>();
  return (local: string): string => {
    if (Id.safeParse(local).success) return local;
    const known = made.get(local);
    if (known) return known;
    const id = newId();
    made.set(local, id);
    return id;
  };
}

const number = (text: string) => Number(text.trim().replace(",", "."));

/**
 * What saving a food sends, from a draft the editor found valid: nutrients in
 * their stored units, energy in kilocalories, a blank plural saved as the guess.
 */
export function foodFields(
  draft: FoodDraft,
  energy: EnergyUnit,
  idFor: (local: string) => string,
): Omit<UpdateFoodRequest, "version"> {
  const label = draft.basisLabel.trim();
  const basis: FoodBasis =
    draft.basisUnit === "count"
      ? {
          amount: number(draft.basisAmount),
          unit: "count",
          label,
          plural: draft.basisPlural.trim() || pluralOf(label),
        }
      : { amount: number(draft.basisAmount), unit: draft.basisUnit };
  const blank = (text: string) => (text.trim() === "" ? null : text.trim());
  return {
    name: draft.name.trim(),
    brand: blank(draft.brand),
    barcode: blank(draft.barcode),
    basis,
    // Only what was typed: a blank nutrient stays unknown.
    nutrients: Object.fromEntries(
      Object.entries(readDraft(draft, energy).nutrients).filter(([, value]) => value !== undefined),
    ) as Record<string, number>,
    portions: draft.portions.map((p) => ({
      id: idFor(p.id),
      name: p.name.trim(),
      plural: p.plural.trim() || pluralOf(p.name.trim()),
      size: number(p.size),
      isDefault: draft.defaultPortion === p.id,
    })),
    note: blank(draft.note),
    visibility: draft.private ? "private" : "household",
  };
}

/** What saving a meal sends. Two items never share an ID, even one the screen gave twice. */
export function mealFields(draft: MealDraft, idFor: (local: string) => string) {
  const used = new Set<string>();
  const items = draft.items.flatMap((item): MealItemInput[] => {
    // An item with no ID is one the member cannot open in another member's
    // meal; the editors never hold one, and it cannot be sent.
    if ((item.kind === "food" ? item.foodId : item.mealId) === null) return [];
    let id = idFor(item.id);
    if (used.has(id)) id = newId();
    used.add(id);
    return item.kind === "food"
      ? [
          {
            id,
            kind: "food",
            foodId: item.foodId as string,
            quantity: item.quantity,
            measure: item.measure,
          },
        ]
      : [{ id, kind: "meal", mealId: item.mealId as string, quantity: item.quantity }];
  });
  return {
    name: draft.name.trim(),
    note: draft.note.trim() === "" ? null : draft.note.trim(),
    visibility: draft.private ? ("private" as const) : ("household" as const),
    items,
  };
}

/** The food a 409 answer carries: the food as it now stands. */
export const conflictFood = (body: unknown) => {
  const parsed = z.object({ food: Food }).safeParse(body);
  return parsed.success ? parsed.data.food : null;
};

/** The meal a 409 answer carries. */
export const conflictMeal = (body: unknown) => {
  const parsed = z.object({ meal: MealSchema }).safeParse(body);
  return parsed.success ? parsed.data.meal : null;
};
