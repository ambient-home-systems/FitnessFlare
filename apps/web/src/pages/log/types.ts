import type { LocalDate, LocalTime } from "@fitnessflare/schema";
import type { FoodSnapshot, Measure } from "../today/types";

/*
 * What Add food, the log sheet and scanning are given (T1.3, feature spec §4
 * to §6). T1.16 and T1.17 fill these from the library, the providers and the
 * member's recent entries. Amounts are in their stored units.
 */

export type Provider = "openFoodFacts" | "usda";

/** Whose a food is, as a row and the log sheet mark it. A provider's food is not saved yet. */
export type FoodMark = "yours" | "household" | "private" | Provider;

/** A food a list or a search offers. */
export type FoodChoice = {
  kind: "food";
  /** The library's food ID; for a provider's food, the provider's own ID for it. */
  id: string;
  food: FoodSnapshot;
  mark: FoodMark;
  favourite: boolean;
  /** The food's own note, read-only on the log sheet. */
  note: string | null;
  /** The portion the food's editor marked as the default. */
  defaultPortion: string | null;
  /** What the member last logged of it. */
  last: { quantity: number; measure: Measure } | null;
};

/** A meal a list or a search offers. Logging one is T1.4's sheet (feature spec §9.3). */
export type MealChoice = {
  kind: "meal";
  id: string;
  name: string;
  items: number;
  /** Its energy as made, in kilocalories. */
  energy: number;
  mark: "yours" | "household" | "private";
};

export type Choice = FoodChoice | MealChoice;

/** One provider's part of an online search: asking, did not answer, or its results. */
export type ProviderAnswer = "loading" | "failed" | FoodChoice[];

/** A meal type, as Add food offers it, with its usual time. */
export type MealOption = { id: string; name: string; time: LocalTime | null };

/** Where the next food will be logged. */
export type LogTarget = { mealId: string; date: LocalDate };

/** What logging a food sends. */
export type LogRequest = LogTarget & {
  quantity: number;
  measure: Measure;
  note: string | null;
};

/** One source's answer for a barcode, as Other sources compares them. */
export type SourceAnswer = {
  source: FoodMark;
  answer: "failed" | "none" | FoodChoice;
};
