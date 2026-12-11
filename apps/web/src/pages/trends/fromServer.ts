import type { MeasurementCategory, Settings } from "@fitnessflare/schema";
import { kindOf, serverKindOfKey } from "../check-in/fromServer";
import { VITALS, type Vital } from "../check-in/types";
import { nutrientSettings } from "../today/fromDay";
import type { NutrientSetting } from "../today/types";
import type { MeasureChoice } from "./types";

/*
 * Trends' answers mapped to what its screens are given (T2.20). The server's
 * rows a day are already in the shapes of `types.ts`, in stored units; what
 * is left is naming a measurement kind and choosing the nutrients that can
 * be picked.
 */

const isVital = (key: string): key is Vital => (VITALS as readonly string[]).includes(key);

/**
 * A kind as the server names it (`waist`, `restingHeartRate`, `custom:<id>`)
 * as Measurements and vitals' picker lists it; null for a category no longer
 * the member's. Its key is the one the Check-in histories use: a built-in
 * key, a vital's, or a category's ID.
 */
export function measureChoiceOf(
  kind: string,
  categories: readonly MeasurementCategory[],
): MeasureChoice | null {
  if (isVital(kind)) return { key: kind, kind: "vital", vital: kind };
  const measurement = kindOf(kind, [...categories]);
  if (!measurement) return null;
  return {
    key: measurement.kind === "builtIn" ? measurement.key : measurement.category.id,
    kind: "measurement",
    measurement,
  };
}

/** A picker's key back to the kind the server is asked for. */
export const serverKindOf = serverKindOfKey;

/**
 * The nutrients Nutrients' picker offers (§30.2): those the member shows on
 * Today beyond energy and the macros, which Energy and macros already draws,
 * in the order of the nutrient list, custom ones after. A member who shows
 * none is offered every nutrient but those four.
 */
export function nutrientOptions(
  settings: Settings,
  custom: Parameters<typeof nutrientSettings>[1],
): NutrientSetting[] {
  const all = nutrientSettings(settings, custom).filter(
    (n) => n.group !== "energy" && n.group !== "macro",
  );
  const shown = all.filter((n) => settings.shown.includes(n.key));
  return shown.length > 0 ? shown : all;
}
