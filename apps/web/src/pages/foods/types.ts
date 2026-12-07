import type { LocalDate } from "@fitnessflare/schema";
import type { FoodChoice } from "../log/types";
import type { FoodSnapshot, Measure } from "../today/types";

/*
 * What the Foods place, the food editor and meals are given (T1.4, feature
 * spec §7 to §9). T1.8 and T1.11 fill these from the library. Amounts are in
 * their stored units.
 */

/** Whose a food or meal is (feature spec §1.5). Private is the member's own, seen by nobody else. */
export type LibraryMark = "yours" | "household" | "private";

/** A food in the library, as its own screen shows it. */
export type LibraryFood = FoodChoice & {
  mark: LibraryMark;
  barcode: string | null;
  version: number;
  /** How many of the member's own meals hold it: what deleting it would change. */
  inMyMeals: number;
};

/**
 * One item of a meal: a food at an amount, or a meal at a number of
 * servings. Null when it is no longer available (deleted, or made private by
 * another member); its name stays so the editor can say which. In another
 * member's meal, one the member cannot open has no name and no ID (T1.23).
 */
export type MealItem =
  | {
      kind: "food";
      id: string;
      /** The library food the item is (T1.18); null when it is not the member's to know. */
      foodId: string | null;
      name: string | null;
      food: FoodSnapshot | null;
      quantity: number;
      measure: Measure;
    }
  | {
      kind: "meal";
      id: string;
      /** The meal the item is (T1.18); null when it is not the member's to know. */
      mealId: string | null;
      name: string | null;
      meal: Meal | null;
      quantity: number;
    };

export type Meal = {
  id: string;
  name: string;
  note: string | null;
  mark: LibraryMark;
  favourite: boolean;
  version: number;
  items: MealItem[];
};

/** The food editor's fields as typed: every number is text until it is saved. */
export type FoodDraft = {
  name: string;
  brand: string;
  barcode: string;
  basisAmount: string;
  basisUnit: "g" | "ml" | "count";
  /** For a count basis: what is counted ("bar"), and its plural ("bars"); a blank plural takes the guess. */
  basisLabel: string;
  basisPlural: string;
  /** Energy in the member's energy unit; the rest in each nutrient's own unit. Blank is unknown. */
  nutrients: Record<string, string>;
  /** A blank plural is saved as the guess, `pluralOf(name)` (T1.6). */
  portions: { id: string; name: string; plural: string; size: string }[];
  defaultPortion: string | null;
  note: string;
  private: boolean;
};

/** Where a meal will be logged, and how much of it. */
export type MealLogRequest = { mealId: string; date: LocalDate; servings: number };
