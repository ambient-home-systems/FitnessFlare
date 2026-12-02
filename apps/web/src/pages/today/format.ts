import {
  type BuiltInNutrientKey,
  convert,
  countedName,
  formatAmount,
  type NutrientKey,
  type NutrientUnit,
} from "@fitnessflare/schema";
import { strings } from "../../strings";
import { measureSize } from "./reading";
import type { EnergyUnit, FoodSnapshot, Measure, NutrientSetting, WaterUnit } from "./types";

const t = strings.today;

/*
 * Amounts as Today shows them: converted from their stored unit into the
 * member's, rounded only here, with the unit's symbol from the strings.
 */

/** Energy as a number in the member's unit, whole: "1,410". */
export function energyNumber(kcal: number, unit: EnergyUnit): string {
  return formatAmount(convert(kcal, "kcal", unit), unit);
}

/** Energy with its symbol: "1,410 kcal". */
export function energyAmount(kcal: number, unit: EnergyUnit): string {
  return t.amount(energyNumber(kcal, unit), strings.units[unit]);
}

/** Water as a number in the member's water unit: "42.3". */
export function waterNumber(ml: number, unit: WaterUnit): string {
  return formatAmount(convert(ml, "ml", unit), unit);
}

/** Water with its symbol, in the member's water unit: "42.3 fl oz". */
export function waterAmount(ml: number, unit: WaterUnit): string {
  return t.amount(formatAmount(convert(ml, "ml", unit), unit), strings.units[unit]);
}

/** A nutrient's amount with its symbol: "48 g", "400 mg". Energy follows the member's unit. */
export function nutrientAmount(value: number, unit: NutrientUnit, energy: EnergyUnit): string {
  if (unit === "kcal") {
    return energyAmount(value, energy);
  }
  return t.amount(formatAmount(value, unit), strings.units[unit]);
}

/** A nutrient's name: a built-in one's from the strings, a member's own as they named it. */
export function nutrientName(setting: Pick<NutrientSetting, "key" | "name">): string {
  return setting.name ?? strings.nutrients[setting.key as BuiltInNutrientKey] ?? setting.key;
}

export function settingFor(
  nutrients: NutrientSetting[],
  key: NutrientKey,
): NutrientSetting | undefined {
  return nutrients.find((n) => n.key === key);
}

const QUANTITY = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });

/** One measure's name, as the unit picker lists it: "g", "medium (118 g)", "wrap". */
export function measureName(food: FoodSnapshot, measure: Measure): string {
  if (measure.kind === "unit") {
    return strings.units[measure.unit];
  }
  if (measure.kind === "count") {
    return food.basis.unit === "count" ? food.basis.label : "";
  }
  const portion = food.portions.find((p) => p.id === measure.id);
  if (!portion) {
    return "";
  }
  if (food.basis.unit === "count") {
    return portion.name;
  }
  const size = t.amount(
    formatAmount(measureSize(food, measure), food.basis.unit),
    strings.units[food.basis.unit],
  );
  return t.portionWithSize(portion.name, size);
}

/**
 * An amount as logged, under a diary row: "60 g", "1 slice", "2 slices",
 * "½ wrap". A portion or a counted thing is singular for one or less and
 * plural for more (T1.6).
 */
export function amountLabel(food: FoodSnapshot, quantity: number, measure: Measure): string {
  if (measure.kind === "unit") {
    return t.amount(formatAmount(quantity, measure.unit), strings.units[measure.unit]);
  }
  const named =
    measure.kind === "count"
      ? food.basis.unit === "count"
        ? { name: food.basis.label, plural: food.basis.plural }
        : null
      : (food.portions.find((p) => p.id === measure.id) ?? null);
  return t.portion(QUANTITY.format(quantity), named ? countedName(quantity, named) : "");
}

/** A share as a percentage: "90%", "-10%", "+5%". */
export function percent(value: number, signed = false): string {
  const text = new Intl.NumberFormat("en-US", {
    maximumFractionDigits: 1,
    signDisplay: signed ? "exceptZero" : "auto",
  }).format(value);
  return t.breakdown.percent(text.replace("-", "−"));
}
