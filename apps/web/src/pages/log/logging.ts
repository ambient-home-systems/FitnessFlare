import type { LocalTime, NutrientAmounts, NutrientKey } from "@fitnessflare/schema";
import type { Measure } from "../today/types";
import type { FoodChoice, MealOption } from "./types";

/*
 * The rules behind Add food that are not drawing, tested on their own.
 */

/**
 * The meal Add food suggests (feature spec §4.1): the one whose usual time is
 * the latest not after now; before the earliest, the earliest. A meal type
 * with no usual time is never suggested. With none timed, the first.
 */
export function suggestedMeal(meals: MealOption[], now: LocalTime): string | undefined {
  const timed = meals
    .filter((meal): meal is MealOption & { time: LocalTime } => meal.time !== null)
    .sort((a, b) => a.time.localeCompare(b.time));
  if (timed.length === 0) {
    return meals[0]?.id;
  }
  const passed = timed.filter((meal) => meal.time <= now);
  return (passed[passed.length - 1] ?? timed[0])?.id;
}

/**
 * The amount the log sheet opens with (feature spec §5): what was last
 * logged; else one of the default portion; else the basis amount.
 */
export function firstAmount(choice: FoodChoice): { quantity: number; measure: Measure } {
  if (choice.last) {
    return choice.last;
  }
  const portion = choice.food.portions.find((p) => p.id === choice.defaultPortion);
  if (portion) {
    return { quantity: 1, measure: { kind: "portion", id: portion.id } };
  }
  const basis = choice.food.basis;
  return basis.unit === "count"
    ? { quantity: basis.amount, measure: { kind: "count" } }
    : { quantity: basis.amount, measure: { kind: "unit", unit: basis.unit } };
}

/**
 * A food's nutrients as Other sources compares them (feature spec §6): per
 * 100 g or 100 ml where the basis is a mass or a volume; otherwise per its
 * own basis. A nutrient the source does not state stays unknown.
 */
export function comparable(choice: FoodChoice): {
  per: "100g" | "100ml" | "basis";
  nutrients: NutrientAmounts;
} {
  const basis = choice.food.basis;
  if (basis.unit === "count") {
    return { per: "basis", nutrients: choice.food.nutrients };
  }
  const scale = 100 / basis.amount;
  const nutrients: NutrientAmounts = {};
  for (const [key, value] of Object.entries(choice.food.nutrients) as [NutrientKey, number][]) {
    nutrients[key] = value * scale;
  }
  return { per: basis.unit === "g" ? "100g" : "100ml", nutrients };
}

/** The barcodes found on food: EAN-13, EAN-8, UPC-A (12 digits) and UPC-E (8). */
export function isFoodBarcode(digits: string): boolean {
  return /^(\d{8}|\d{12}|\d{13})$/.test(digits);
}

/**
 * A barcode as it is printed under the bars: "0 12345 67890 5" for UPC-A,
 * "5 012345 678900" for EAN-13, "1234 5670" for EAN-8. Anything else as typed.
 */
export function formatBarcode(digits: string): string {
  if (/^\d{12}$/.test(digits)) {
    return `${digits.slice(0, 1)} ${digits.slice(1, 6)} ${digits.slice(6, 11)} ${digits.slice(11)}`;
  }
  if (/^\d{13}$/.test(digits)) {
    return `${digits.slice(0, 1)} ${digits.slice(1, 7)} ${digits.slice(7)}`;
  }
  if (/^\d{8}$/.test(digits)) {
    return `${digits.slice(0, 4)} ${digits.slice(4)}`;
  }
  return digits;
}

/** Searching the library starts at two characters (feature spec §4.3). */
export const MIN_SEARCH = 2;

/**
 * A UPC-E barcode widened to the UPC-A it stands for, so it is looked up
 * as the 12 digits a food's barcode is stored in; null when it is not a
 * UPC-E (8 digits, number system 0 or 1). The rule is the GS1 one: the
 * sixth digit says where the zeros go.
 */
export function upcEToA(digits: string): string | null {
  if (!/^[01]\d{7}$/.test(digits)) return null;
  const ns = digits[0];
  const [d1, d2, d3, d4, d5, d6] = digits.slice(1, 7);
  const check = digits[7];
  const body =
    d6 === "0" || d6 === "1" || d6 === "2"
      ? `${d1}${d2}${d6}0000${d3}${d4}${d5}`
      : d6 === "3"
        ? `${d1}${d2}${d3}00000${d4}${d5}`
        : d6 === "4"
          ? `${d1}${d2}${d3}${d4}00000${d5}`
          : `${d1}${d2}${d3}${d4}${d5}0000${d6}`;
  return `${ns}${body}${check}`;
}
