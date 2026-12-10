import { type NutrientAmounts, newId, type ProviderFood } from "@fitnessflare/schema";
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

// Open Food Facts (implementation plan §8, T1.9): search by name and lookup by
// barcode, no key. Its terms and limits, as read on 2 Dec 2026, are in §8.
//
// The barcode lookup is API v2's product route, whose `nutriments` hold flat
// `<nutrient>_100g` fields: v3 is recommended, but v3.5 changed the nutrition
// structure and marks it as still under development. Text search is
// Search-a-licious (search.openfoodfacts.org, its OpenAPI read on 10 Dec 2026),
// the successor Open Food Facts names for full-text search: the legacy
// `cgi/search.pl` answered 503 to most searches from Workers, whose shared
// addresses meet its 10-searches-a-minute limit per address (T1.24). Its hits
// carry the same flat `_100g` nutriments; `brands` is a list of tagged names.
// Both are asked only when a member asks.

const ORIGIN = "https://world.openfoodfacts.org";
const SEARCH = "https://search.openfoodfacts.org/search";

const FIELDS = [
  "code",
  "product_name",
  "brands",
  "nutriments",
  "serving_quantity",
  "serving_quantity_unit",
  "product_quantity_unit",
].join(",");

/**
 * Each `_100g` field this app maps, its key here and the factor from Open
 * Food Facts' unit (grams for anything weighed, sodium included; kcal for
 * `energy-kcal`) to ours. Alcohol is in % vol there, so it is not mapped.
 */
const NUTRIMENTS: readonly [string, keyof NutrientAmounts, number][] = [
  ["energy-kcal_100g", "energy", 1],
  ["proteins_100g", "protein", 1],
  ["carbohydrates_100g", "carbs", 1],
  ["fat_100g", "fat", 1],
  ["saturated-fat_100g", "saturatedFat", 1],
  ["trans-fat_100g", "transFat", 1],
  ["monounsaturated-fat_100g", "monounsaturatedFat", 1],
  ["polyunsaturated-fat_100g", "polyunsaturatedFat", 1],
  ["cholesterol_100g", "cholesterol", 1000],
  ["fiber_100g", "fiber", 1],
  ["sugars_100g", "sugars", 1],
  ["added-sugars_100g", "addedSugars", 1],
  ["sodium_100g", "sodium", 1000],
  ["potassium_100g", "potassium", 1000],
  ["calcium_100g", "calcium", 1000],
  ["iron_100g", "iron", 1000],
  ["magnesium_100g", "magnesium", 1000],
  ["zinc_100g", "zinc", 1000],
  ["vitamin-a_100g", "vitaminA", 1_000_000],
  ["vitamin-c_100g", "vitaminC", 1000],
  ["vitamin-d_100g", "vitaminD", 1_000_000],
  ["caffeine_100g", "caffeine", 1000],
];

/** kJ in a kcal (the thermochemical calorie), for a product that states energy only in kJ. */
const KJ_PER_KCAL = 4.184;

type Product = Record<string, unknown> & { nutriments?: Record<string, unknown> };

/** One product in this app's shape, or null when it has no barcode or no name. */
export function mapProduct(product: Product): ProviderFood | null {
  const code = text(product.code);
  const name = text(product.product_name);
  if (!code || !name) return null;
  const n = product.nutriments ?? {};
  const nutrients: NutrientAmounts = {};
  for (const [field, key, factor] of NUTRIMENTS) {
    const value = amount(n[field]);
    put(nutrients, key, value === undefined ? undefined : value * factor);
  }
  if (nutrients.energy === undefined) {
    const kj = amount(n["energy-kj_100g"]);
    put(nutrients, "energy", kj === undefined ? undefined : kj / KJ_PER_KCAL);
  }
  // Per 100 g, or per 100 ml for a product its quantities measure in ml.
  const liquid = product.product_quantity_unit === "ml" || product.serving_quantity_unit === "ml";
  const unit = liquid ? "ml" : "g";
  const serving = amount(product.serving_quantity);
  const servingUnit = text(product.serving_quantity_unit) ?? unit;
  return {
    provider: "off",
    sourceId: code,
    name,
    // Open Food Facts lists brands comma-separated; the first is the one on the pack.
    brand: text(product.brands)?.split(",")[0]?.trim() || null,
    barcode: /^\d{8,14}$/.test(code) ? code : null,
    basis: { amount: 100, unit },
    // Cast: the schema types the record by its key strings; the amounts are the same.
    nutrients: nutrients as ProviderFood["nutrients"],
    portions:
      serving !== undefined && serving > 0 && servingUnit === unit
        ? [{ id: newId(), name: "serving", plural: "servings", size: serving, isDefault: true }]
        : [],
  };
}

/** Search-a-licious' hits; an answer with `errors` and no hits is a provider that could not answer. */
function hits(answer: unknown): Product[] {
  if (typeof answer !== "object" || answer === null) throw new ProviderUnavailable();
  const list = (answer as { hits?: unknown }).hits;
  if (!Array.isArray(list)) throw new ProviderUnavailable();
  return list.filter((p): p is Product => typeof p === "object" && p !== null).map(fromHit);
}

/**
 * A hit in the product route's shape: its `brands` is a list of tagged names
 * (`xx:Fieldmill`), the first the one on the pack, and `product_name` may be
 * keyed by language.
 */
function fromHit(hit: Product): Product {
  const brand = Array.isArray(hit.brands) ? hit.brands.find((b) => typeof b === "string") : null;
  const name =
    typeof hit.product_name === "object" && hit.product_name !== null
      ? (hit.product_name as Record<string, unknown>).en
      : hit.product_name;
  return {
    ...hit,
    product_name: name,
    brands: typeof brand === "string" ? brand.replace(/^[a-z]{2}:/, "") : hit.brands,
  };
}

/**
 * What a member typed, as plain words for Search-a-licious, which reads its
 * `q` as a Lucene query: lower case, so AND, OR and NOT are words, and every
 * character Lucene gives a meaning to escaped.
 */
export function plainQuery(text: string): string {
  return text.toLowerCase().replace(/[+\-!(){}[\]^"~*?:\\/&|]/g, (c) => `\\${c}`);
}

export const openFoodFacts: ProviderSource = {
  async search(ctx: ProviderContext, query: string) {
    const url = new URL(SEARCH);
    url.searchParams.set("q", plainQuery(query));
    url.searchParams.set("langs", "en");
    url.searchParams.set("page_size", String(PAGE_SIZE));
    url.searchParams.set("fields", FIELDS);
    const answer = await getJson(ctx, url.toString());
    if (answer === null) return [];
    return hits(answer)
      .map(mapProduct)
      .filter((food) => food !== null);
  },

  async byBarcode(ctx: ProviderContext, code: string) {
    const url = new URL(`/api/v2/product/${encodeURIComponent(code)}`, ORIGIN);
    url.searchParams.set("fields", FIELDS);
    const answer = await getJson(ctx, url.toString());
    if (answer === null || typeof answer !== "object") return [];
    const { status, product } = answer as { status?: unknown; product?: unknown };
    if (status !== 1 || typeof product !== "object" || product === null) return [];
    const food = mapProduct(product as Product);
    return food ? [food] : [];
  },
};
