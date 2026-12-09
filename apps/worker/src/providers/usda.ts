import { type NutrientAmounts, newId, type ProviderFood, pluralOf } from "@fitnessflare/schema";
import {
  amount,
  getJson,
  PAGE_SIZE,
  type ProviderContext,
  type ProviderSource,
  ProviderUnavailable,
  put,
  text,
} from "./shared";

// USDA FoodData Central (implementation plan §8, T1.9): search by name, with
// the install's key (a Worker secret). Its terms and limits, as read on
// 2 Dec 2026, are in §8. A search result's nutrient values are per 100 g;
// FoodData Central states this for Foundation foods, and the Branded sample
// read for T1.9 was per 100 g ("calculated from value per serving size").

const SEARCH = "https://api.nal.usda.gov/fdc/v1/foods/search";

/**
 * Nutrients by FoodData Central's `nutrientId`, in the order to try: the
 * first stated wins. Units are FDC's (G, MG, UG, KCAL), which match ours.
 */
const NUTRIENTS: readonly [keyof NutrientAmounts, readonly number[]][] = [
  ["energy", [1008, 2047, 2048]],
  ["protein", [1003]],
  ["carbs", [1005, 1050]],
  ["fat", [1004]],
  ["saturatedFat", [1258]],
  ["cholesterol", [1253]],
  ["fiber", [1079]],
  ["sugars", [2000, 1063]],
  ["sodium", [1093]],
  ["potassium", [1092]],
  ["calcium", [1087]],
  ["iron", [1089]],
  ["vitaminC", [1162]],
  ["caffeine", [1057]],
  ["alcohol", [1018]],
];

/** The units each nutrient must arrive in, or it is not mapped. */
const UNITS: Partial<Record<keyof NutrientAmounts, string>> = {
  energy: "KCAL",
  sodium: "MG",
  potassium: "MG",
  calcium: "MG",
  iron: "MG",
  cholesterol: "MG",
  vitaminC: "MG",
  caffeine: "MG",
};

type UsdaFood = Record<string, unknown> & { foodNutrients?: unknown };

/** One FoodData Central food in this app's shape, or null without an ID or a name. */
export function mapUsdaFood(food: UsdaFood): ProviderFood | null {
  const id =
    typeof food.fdcId === "number" || typeof food.fdcId === "string" ? String(food.fdcId) : null;
  const name = text(food.description);
  if (!id || !name) return null;
  const values = new Map<number, { value: number; unit: string }>();
  if (Array.isArray(food.foodNutrients)) {
    for (const item of food.foodNutrients as Record<string, unknown>[]) {
      const nutrientId = Number(item?.nutrientId);
      const value = amount(item?.value);
      if (Number.isInteger(nutrientId) && value !== undefined && !values.has(nutrientId)) {
        values.set(nutrientId, { value, unit: String(item?.unitName ?? "").toUpperCase() });
      }
    }
  }
  const nutrients: NutrientAmounts = {};
  for (const [key, ids] of NUTRIENTS) {
    const found = ids.map((n) => values.get(n)).find((v) => v !== undefined);
    if (!found) continue;
    const expected = UNITS[key] ?? "G";
    put(nutrients, key, found.unit === expected ? found.value : undefined);
  }
  const servingUnit = String(food.servingSizeUnit ?? "").toLowerCase();
  const unit = servingUnit === "ml" || servingUnit === "mlt" ? "ml" : "g";
  const serving = amount(food.servingSize);
  const gtin = text(food.gtinUpc);
  return {
    provider: "usda",
    sourceId: id,
    name,
    brand: text(food.brandName) ?? text(food.brandOwner),
    barcode: gtin && /^\d{8,14}$/.test(gtin) ? gtin : null,
    basis: { amount: 100, unit },
    // Cast: the schema types the record by its key strings; the amounts are the same.
    nutrients: nutrients as ProviderFood["nutrients"],
    portions:
      // A serving in the basis's own unit only: grams for a mass basis, ml for a volume one.
      serving !== undefined && serving > 0 && (servingUnit === "g" || unit === "ml")
        ? [servingOf(text(food.householdServingFullText) ?? "serving", serving)]
        : [],
  };
}

function foods(answer: unknown): UsdaFood[] {
  if (typeof answer !== "object" || answer === null) throw new ProviderUnavailable();
  const list = (answer as { foods?: unknown }).foods;
  if (!Array.isArray(list)) throw new ProviderUnavailable();
  return list.filter((f): f is UsdaFood => typeof f === "object" && f !== null);
}

async function search(ctx: ProviderContext, query: string): Promise<ProviderFood[]> {
  // No key, no USDA: the install's owner adds one (docs/operations.md).
  if (!ctx.usdaKey) throw new ProviderUnavailable("no key");
  const url = new URL(SEARCH);
  url.searchParams.set("query", query);
  url.searchParams.set("pageSize", String(PAGE_SIZE));
  url.searchParams.set("dataType", "Branded,Foundation,SR Legacy");
  const answer = await getJson(ctx, url.toString(), { "X-Api-Key": ctx.usdaKey });
  if (answer === null) return [];
  return foods(answer)
    .map(mapUsdaFood)
    .filter((food) => food !== null);
}

/** Digits with leading zeros dropped, so a UPC-A and its EAN-13 form compare equal. */
const digits = (code: string) => code.replace(/^0+/, "");

export const usda: ProviderSource = {
  search,
  // FoodData Central has no barcode lookup; a GTIN is searched as text, and
  // only foods whose GTIN is the barcode are kept.
  async byBarcode(ctx, code) {
    const found = await search(ctx, code);
    return found.filter((food) => food.barcode !== null && digits(food.barcode) === digits(code));
  },
};

/** The provider's serving as a portion; its plural is the guess, which the member may correct once it is saved. */
function servingOf(name: string, size: number) {
  return { id: newId(), name, plural: pluralOf(name), size, isDefault: true };
}
