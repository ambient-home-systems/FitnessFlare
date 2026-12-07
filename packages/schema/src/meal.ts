import { z } from "zod";
import { LocalDate } from "./dates";
import { DiaryEntry } from "./diary";
import { Food, Measure, Visibility } from "./food";
import { Id } from "./id";
import { LIMITS, Name, Note, Timestamp } from "./primitives";

/*
 * Meals (implementation plan §6.2, feature spec §9; built in T1.11): a named
 * group of foods a member eats together, logged in one go. A meal may hold
 * other meals, to three levels and never itself. Like a food, a new meal is
 * the household's unless its maker marks it private, and only its maker
 * changes it.
 */

const Quantity = z.number().positive("Must be more than 0").max(LIMITS.loggedAmount);
const Servings = z.number().positive("Must be more than 0").max(LIMITS.mealServings);

/** An item as the member sends it: a food at an amount, or a meal at a number of servings. */
export const MealItemInput = z.discriminatedUnion("kind", [
  z
    .object({ id: Id, kind: z.literal("food"), foodId: Id, quantity: Quantity, measure: Measure })
    .strict(),
  z.object({ id: Id, kind: z.literal("meal"), mealId: Id, quantity: Servings }).strict(),
]);
export type MealItemInput = z.infer<typeof MealItemInput>;

/**
 * An item as the API gives it: the input, with the name it had when last
 * saved, and the food or the meal as it is now. `food` or `meal` is null when
 * the item is no longer available: deleted, or made private by another
 * member. It then adds nothing and is skipped when the meal is logged.
 *
 * In a meal another member made, an item the caller cannot open is given
 * with no name and no ID (`name`, and `foodId` or `mealId`, null): a private
 * food's name stays its maker's, also when it was made private after it went
 * into a household meal (the owner's decision of 7 Dec 2026, T1.23).
 */
export type MealItem =
  | (Omit<Extract<MealItemInput, { kind: "food" }>, "foodId"> & {
      foodId: string | null;
      name: string | null;
      food: Food | null;
    })
  | (Omit<Extract<MealItemInput, { kind: "meal" }>, "mealId"> & {
      mealId: string | null;
      name: string | null;
      meal: Meal | null;
    });

/** A meal as the API gives it. It never names who made it, only whether it is the caller's own. */
export type Meal = {
  id: string;
  mine: boolean;
  visibility: Visibility;
  name: string;
  note: string | null;
  items: MealItem[];
  favourite: boolean;
  version: number;
  createdAt: string;
  updatedAt: string;
};

export const MealItem: z.ZodType<MealItem> = z.lazy(() =>
  z.union([
    z.object({
      id: Id,
      kind: z.literal("food"),
      foodId: Id.nullable(),
      quantity: z.number(),
      measure: Measure,
      name: z.string().nullable(),
      food: Food.nullable(),
    }),
    z.object({
      id: Id,
      kind: z.literal("meal"),
      mealId: Id.nullable(),
      quantity: z.number(),
      name: z.string().nullable(),
      meal: Meal.nullable(),
    }),
  ]),
);

export const Meal: z.ZodType<Meal> = z.lazy(() =>
  z.object({
    id: Id,
    mine: z.boolean(),
    visibility: Visibility,
    name: z.string(),
    note: z.string().nullable(),
    items: z.array(MealItem),
    favourite: z.boolean(),
    version: z.number().int(),
    createdAt: Timestamp,
    updatedAt: Timestamp,
  }),
);

/** Each item's ID once in a meal. */
const distinctItems = (body: { items: MealItemInput[] }) =>
  new Set(body.items.map((item) => item.id)).size === body.items.length;

const MealFields = {
  name: Name,
  note: Note.nullable(),
  visibility: Visibility,
  items: z.array(MealItemInput).max(LIMITS.mealItems),
};

/** `POST /meals`: a meal with the client's ID. Sending it again answers the meal already made. */
export const CreateMealRequest = z
  .object({ id: Id, ...MealFields })
  .strict()
  .refine(distinctItems, { message: "Each item once", path: ["items"] });
export type CreateMealRequest = z.infer<typeof CreateMealRequest>;

/** `PUT /meals/:id`: the whole meal, naming the version read. Only its maker may. */
export const UpdateMealRequest = z
  .object({ version: z.number().int().positive(), ...MealFields })
  .strict()
  .refine(distinctItems, { message: "Each item once", path: ["items"] });
export type UpdateMealRequest = z.infer<typeof UpdateMealRequest>;

/** `GET /meals?whose=`: the member's meals and the household's, by name. */
export const MealsQuery = z
  .object({ whose: z.enum(["all", "mine", "household", "favourites"]).default("all") })
  .strict();
export type MealsQuery = z.infer<typeof MealsQuery>;

export const MealsResponse = z.object({ meals: z.array(Meal) });
export type MealsResponse = z.infer<typeof MealsResponse>;

export const MealResponse = z.object({ meal: Meal });
export type MealResponse = z.infer<typeof MealResponse>;

/** `GET /meals/recent?today=`: meals logged in the 30 days to the client's today, with the servings last logged. */
export const RecentMealsResponse = z.object({
  meals: z.array(
    z.object({ meal: Meal, last: z.object({ servings: z.number(), loggedAt: Timestamp }) }),
  ),
});
export type RecentMealsResponse = z.infer<typeof RecentMealsResponse>;

/**
 * `POST /meals/:id/log` with an `Idempotency-Key` (feature spec §9.3): one
 * entry per food, every food inside an inner meal included, each at its
 * amount times the servings. All are logged in one batch or none is, and
 * sending it again logs once.
 */
export const LogMealRequest = z
  .object({ localDate: LocalDate, mealTypeId: Id, servings: Servings })
  .strict();
export type LogMealRequest = z.infer<typeof LogMealRequest>;

export const LogMealResponse = z.object({ entries: z.array(DiaryEntry) });
export type LogMealResponse = z.infer<typeof LogMealResponse>;
