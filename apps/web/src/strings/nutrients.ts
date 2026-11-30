import type { BuiltInNutrientKey, Unit } from "@fitnessflare/schema";

/**
 * Each built-in nutrient's name, by its key (`NUTRIENTS` in the shared
 * package). The type lists every key, so a nutrient added there without a
 * name here fails the typecheck. A member's own nutrient has the name they
 * gave it.
 */
export const nutrientNames: Record<BuiltInNutrientKey, string> = {
  energy: "Energy",
  protein: "Protein",
  carbs: "Carbs",
  fat: "Fat",
  saturatedFat: "Saturated fat",
  transFat: "Trans fat",
  monounsaturatedFat: "Monounsaturated fat",
  polyunsaturatedFat: "Polyunsaturated fat",
  cholesterol: "Cholesterol",
  fiber: "Fibre",
  sugars: "Sugars",
  addedSugars: "Added sugars",
  sodium: "Sodium",
  potassium: "Potassium",
  calcium: "Calcium",
  iron: "Iron",
  magnesium: "Magnesium",
  zinc: "Zinc",
  vitaminA: "Vitamin A",
  vitaminC: "Vitamin C",
  vitaminD: "Vitamin D",
  vitaminE: "Vitamin E",
  vitaminK: "Vitamin K",
  vitaminB6: "Vitamin B6",
  vitaminB12: "Vitamin B12",
  folate: "Folate",
  caffeine: "Caffeine",
  alcohol: "Alcohol",
};

/** Each unit's symbol, shown after a number formatted by `formatAmount()`. */
export const unitSymbols: Record<Unit, string> = {
  ug: "mcg",
  mg: "mg",
  g: "g",
  kg: "kg",
  oz: "oz",
  lb: "lb",
  st: "st",
  ml: "ml",
  l: "l",
  tsp: "tsp",
  tbsp: "tbsp",
  floz: "fl oz",
  cup: "cup",
  mm: "mm",
  cm: "cm",
  m: "m",
  km: "km",
  in: "in",
  ft: "ft",
  mi: "mi",
  kcal: "kcal",
  kj: "kJ",
};
