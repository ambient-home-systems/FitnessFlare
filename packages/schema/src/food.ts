import { z } from "zod";
import { Id } from "./id";
import { type NutrientAmounts, NutrientAmounts as NutrientAmountsSchema } from "./nutrients";
import { pluralOf } from "./plural";
import { LIMITS, Name, Note, Timestamp } from "./primitives";
import { convert } from "./units";

/*
 * Foods in the household library (implementation plan §6.2, feature spec §7
 * and §8; built in T1.8), and the arithmetic of an amount of one, which the
 * server uses to snapshot a diary entry and the web app to show what an amount
 * comes to. Amounts are in stored units: grams, millilitres, kilocalories.
 */

/** Where a food came from: typed by a member, or saved from a provider. */
export const FoodSource = z.enum(["custom", "off", "usda"]);
export type FoodSource = z.infer<typeof FoodSource>;

/** Who sees a food: the whole household (the default), or its maker alone. */
export const Visibility = z.enum(["household", "private"]);
export type Visibility = z.infer<typeof Visibility>;

/** The units an amount can be logged in, beside a food's portions (feature spec §5). */
export const MASS_UNITS = ["g", "oz"] as const;
export const VOLUME_UNITS = ["ml", "floz", "cup", "tbsp", "tsp"] as const;
export const MeasureUnit = z.enum([...MASS_UNITS, ...VOLUME_UNITS]);
export type MeasureUnit = z.infer<typeof MeasureUnit>;

const Amount = z.number().positive("Must be more than 0").max(LIMITS.basisAmount);

/** What a food's nutrients are stated against: an amount of grams, of millilitres, or of something counted. */
export const FoodBasis = z.discriminatedUnion("unit", [
  z.object({ amount: Amount, unit: z.enum(["g", "ml"]) }).strict(),
  z.object({ amount: Amount, unit: z.literal("count"), label: Name, plural: Name }).strict(),
]);
export type FoodBasis = z.infer<typeof FoodBasis>;

/**
 * A named amount of a food: "packet" is 150 of a 100 g basis. Its size is in
 * the basis unit. `plural` is the name for more than one ("packets"): stored,
 * not worked out, so the member can correct the guess (T1.6).
 */
export const Portion = z
  .object({ id: Id, name: Name, plural: Name, size: Amount, isDefault: z.boolean() })
  .strict();
export type Portion = z.infer<typeof Portion>;

/** What an amount is counted in: a unit, one of the food's portions, or a counted food's own basis. */
export const Measure = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("unit"), unit: MeasureUnit }).strict(),
  z.object({ kind: z.literal("portion"), id: Id }).strict(),
  z.object({ kind: z.literal("count") }).strict(),
]);
export type Measure = z.infer<typeof Measure>;

/**
 * A food's nutrients per basis. Energy is required; any other nutrient may be
 * unknown, which is left out, never zero (feature spec §1.3).
 */
const FoodNutrients = NutrientAmountsSchema.refine(
  (amounts) => typeof amounts.energy === "number",
  "Energy is needed",
).refine(
  (amounts) => Object.values(amounts).every((value) => value <= LIMITS.nutrientAmount),
  "That is more than any food has",
);

/** A food as the API gives it. It never names who made it, only whether it is the caller's own. */
export const Food = z.object({
  id: Id,
  mine: z.boolean(),
  visibility: Visibility,
  name: z.string(),
  brand: z.string().nullable(),
  barcode: z.string().nullable(),
  source: FoodSource,
  sourceId: z.string().nullable(),
  basis: FoodBasis,
  nutrients: NutrientAmountsSchema,
  portions: z.array(Portion),
  note: z.string().nullable(),
  favourite: z.boolean(),
  version: z.number().int(),
  createdAt: Timestamp,
  updatedAt: Timestamp,
});
export type Food = z.infer<typeof Food>;

const Barcode = z.string().regex(/^\d+$/, "Digits only").max(LIMITS.barcodeDigits);

const FoodFields = {
  name: Name,
  brand: Name.nullable(),
  barcode: Barcode.nullable(),
  basis: FoodBasis,
  nutrients: FoodNutrients,
  portions: z.array(Portion).max(LIMITS.portionsPerFood),
  note: Note.nullable(),
  visibility: Visibility,
};

/** At most one portion is the default. */
const oneDefault = (body: { portions: Portion[] }) =>
  body.portions.filter((portion) => portion.isDefault).length <= 1;

/**
 * `POST /foods`. A provider's food carries its source and the provider's own
 * ID: saving the same product again answers the food already saved.
 */
export const CreateFoodRequest = z
  .object({
    id: Id,
    ...FoodFields,
    source: FoodSource,
    sourceId: z.string().min(1).max(100).nullable(),
  })
  .strict()
  .refine(oneDefault, { message: "One default portion at most", path: ["portions"] })
  .refine((body) => (body.source === "custom") === (body.sourceId === null), {
    message: "A provider's food names its ID there; a member's own does not",
    path: ["sourceId"],
  });
export type CreateFoodRequest = z.infer<typeof CreateFoodRequest>;

/** `PUT /foods/:id`: the whole food, naming the version read. Only its maker may. */
export const UpdateFoodRequest = z
  .object({ version: z.number().int().positive(), ...FoodFields })
  .strict()
  .refine(oneDefault, { message: "One default portion at most", path: ["portions"] });
export type UpdateFoodRequest = z.infer<typeof UpdateFoodRequest>;

/** `GET /foods?q=&whose=`: a search (two characters at least) or the library by name. */
export const FoodsQuery = z
  .object({
    q: z.string().trim().max(LIMITS.searchLength).optional(),
    whose: z.enum(["all", "mine", "household", "favourites"]).default("all"),
  })
  .strict();
export type FoodsQuery = z.infer<typeof FoodsQuery>;

export const FoodsResponse = z.object({ foods: z.array(Food) });
export type FoodsResponse = z.infer<typeof FoodsResponse>;

/** One food. `GET /foods/:id` adds how many of the member's own meals hold it: what deleting it would change (T1.11). */
export const FoodResponse = z.object({ food: Food, inMyMeals: z.number().int().optional() });
export type FoodResponse = z.infer<typeof FoodResponse>;

/** `GET /foods/recent`: foods logged in the last 30 days, most recent first, with the amount last logged. */
export const RecentFood = z.object({
  food: Food,
  /** The amount last logged, and when, so Recent can put foods and meals in one order (T1.16). */
  last: z.object({ quantity: z.number(), measure: Measure, loggedAt: Timestamp }),
});
export const RecentFoodsResponse = z.object({ foods: z.array(RecentFood) });
export type RecentFoodsResponse = z.infer<typeof RecentFoodsResponse>;

/** `GET /foods/recent?today=`: the client's today, which the 30 days count back from. */
export const RecentFoodsQuery = z.object({ today: z.string() }).strict();

/** A portion as stored before plurals (T1.6), which may lack one. */
type StoredPortion = Omit<Portion, "plural"> & { plural?: string | null };

/** Stored portions with a plural each: one saved before T1.6 is read with the guess. */
export function withPlurals(portions: readonly StoredPortion[]): Portion[] {
  return portions.map((portion) => ({
    ...portion,
    plural: portion.plural ? portion.plural : pluralOf(portion.name),
  }));
}

/** A stored basis with its plural: a counted one saved before T1.6 is read with the guess. */
export function basisWithPlural(
  basis:
    | { amount: number; unit: "g" | "ml" }
    | { amount: number; unit: "count"; label: string; plural?: string | null },
): FoodBasis {
  if (basis.unit !== "count") return { amount: basis.amount, unit: basis.unit };
  return { ...basis, plural: basis.plural ? basis.plural : pluralOf(basis.label) };
}

/** One of the measure's units, in the food's basis unit. NaN when the measure does not fit the food. */
export function measureSize(
  basis: FoodBasis,
  portions: readonly Pick<Portion, "id" | "size">[],
  measure: Measure,
): number {
  if (measure.kind === "portion") {
    return portions.find((portion) => portion.id === measure.id)?.size ?? Number.NaN;
  }
  if (measure.kind === "count") {
    return basis.unit === "count" ? 1 : Number.NaN;
  }
  if (basis.unit === "g") {
    return (MASS_UNITS as readonly string[]).includes(measure.unit)
      ? convert(1, measure.unit as (typeof MASS_UNITS)[number], "g")
      : Number.NaN;
  }
  if (basis.unit === "ml") {
    return (VOLUME_UNITS as readonly string[]).includes(measure.unit)
      ? convert(1, measure.unit as (typeof VOLUME_UNITS)[number], "ml")
      : Number.NaN;
  }
  return Number.NaN;
}

/**
 * How many of the food's basis `quantity` of `measure` is: the factor a
 * diary entry stores. NaN when the measure does not fit the food (mass never
 * becomes volume: the app knows no densities).
 */
export function basisFactor(
  basis: FoodBasis,
  portions: readonly Pick<Portion, "id" | "size">[],
  quantity: number,
  measure: Measure,
): number {
  return (quantity * measureSize(basis, portions, measure)) / basis.amount;
}

/** Nutrients per basis times a factor. A nutrient left out stays left out. */
export function scaleNutrients(nutrients: NutrientAmounts, factor: number): NutrientAmounts {
  const out: NutrientAmounts = {};
  for (const [key, value] of Object.entries(nutrients) as [keyof NutrientAmounts, number][]) {
    out[key] = value * factor;
  }
  return out;
}

/** A food provider (implementation plan §8). */
export const Provider = z.enum(["off", "usda"]);
export type Provider = z.infer<typeof Provider>;

/**
 * A food as a provider gives it, mapped to this app's shape: what could not
 * be mapped is left out, never guessed, so energy too may be unknown. Looking
 * saves nothing; `POST /foods` with its source and ID saves it.
 */
export const ProviderFood = z.object({
  provider: Provider,
  sourceId: z.string(),
  name: z.string(),
  brand: z.string().nullable(),
  barcode: z.string().nullable(),
  basis: FoodBasis,
  nutrients: NutrientAmountsSchema,
  portions: z.array(Portion),
});
export type ProviderFood = z.infer<typeof ProviderFood>;

/** `GET /api/v1/providers/foods/search?provider=&q=` */
export const ProviderSearchQuery = z
  .object({ provider: Provider, q: z.string().trim().min(2).max(LIMITS.searchLength) })
  .strict();
export type ProviderSearchQuery = z.infer<typeof ProviderSearchQuery>;

/** One provider's answer: its foods, or that it did not answer (each provider fails alone). */
export const ProviderFoodsResponse = z.object({
  provider: Provider,
  status: z.enum(["ok", "unavailable"]),
  foods: z.array(ProviderFood),
});
export type ProviderFoodsResponse = z.infer<typeof ProviderFoodsResponse>;

/** A barcode as looked up: 8, 12 or 13 digits (EAN-8, UPC-A, EAN-13); UPC-E is widened first. */
export const FoodBarcode = z.string().regex(/^(\d{8}|\d{12}|\d{13})$/, "Not a food barcode");

/**
 * `GET /api/v1/admin/providers`: what the owner and admins see of the food
 * providers' settings. The USDA key is never sent back: whether one is set
 * in the app, and its last four characters when it can
 * be read. `unreadable` is a key stored under another `AUTH_SECRET`.
 */
export const ProviderSettingsResponse = z.object({
  usdaKey: z.object({
    state: z.enum(["none", "app", "unreadable"]),
    last4: z.string().nullable(),
  }),
  contact: z.string().nullable(),
  updatedAt: Timestamp.nullable(),
});
export type ProviderSettingsResponse = z.infer<typeof ProviderSettingsResponse>;

/**
 * `PUT /api/v1/admin/providers`: a field left out is unchanged; null removes
 * it. A USDA key is letters and digits, as api.data.gov issues them.
 */
export const PutProviderSettingsRequest = z
  .object({
    usdaKey: z
      .string()
      .trim()
      .regex(/^[A-Za-z0-9]{20,64}$/, "Not a FoodData Central key")
      .nullable()
      .optional(),
    contact: z.email().max(LIMITS.emailLength).nullable().optional(),
  })
  .strict();
export type PutProviderSettingsRequest = z.infer<typeof PutProviderSettingsRequest>;
