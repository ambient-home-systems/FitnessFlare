import { z } from "zod";
import { LocalDate, LocalTime } from "./dates";
import { FoodBasis, Measure, Portion } from "./food";
import { CustomNutrient, DayGoal } from "./goals";
import { Id } from "./id";
import { NutrientAmounts } from "./nutrients";
import { LIMITS, Name, Note, Timestamp } from "./primitives";
import { WaterContainer, WaterEntry } from "./water";

/*
 * Meal types, diary entries and the day (implementation plan §6.2 and §6.4,
 * feature spec §3; built in T1.10).
 */

/** The four meal types every member has; they can be hidden, not renamed or deleted. */
export const SystemMealType = z.enum(["breakfast", "lunch", "dinner", "snack"]);
export type SystemMealType = z.infer<typeof SystemMealType>;

/** A new member's four, in order, with their usual times (feature spec §4.1, Default). */
export const DEFAULT_MEAL_TYPES: readonly {
  key: SystemMealType;
  name: string;
  time: string | null;
}[] = [
  { key: "breakfast", name: "Breakfast", time: "06:00" },
  { key: "lunch", name: "Lunch", time: "11:00" },
  { key: "dinner", name: "Dinner", time: "17:00" },
  { key: "snack", name: "Snack", time: null },
];

export const MealType = z.object({
  id: Id,
  name: z.string(),
  systemKey: SystemMealType.nullable(),
  defaultTime: LocalTime.nullable(),
  sort: z.number().int(),
  hidden: z.boolean(),
  version: z.number().int(),
  createdAt: Timestamp,
  updatedAt: Timestamp,
});
export type MealType = z.infer<typeof MealType>;

export const MealTypesResponse = z.object({ mealTypes: z.array(MealType) });
export type MealTypesResponse = z.infer<typeof MealTypesResponse>;

/** One meal type: what creating or changing one answers, and a conflict's current row. */
export const MealTypeResponse = z.object({ mealType: MealType });
export type MealTypeResponse = z.infer<typeof MealTypeResponse>;

/** `GET /meal-types/:id/entries`: how many entries name it, for the question before deleting it. */
export const MealTypeEntriesResponse = z.object({ entries: z.number().int().nonnegative() });
export type MealTypeEntriesResponse = z.infer<typeof MealTypeEntriesResponse>;

export const CreateMealTypeRequest = z
  .object({ id: Id, name: Name, defaultTime: LocalTime.nullable(), sort: z.number().int() })
  .strict();
export type CreateMealTypeRequest = z.infer<typeof CreateMealTypeRequest>;

/** `PATCH /meal-types/:id`. A built-in one's name cannot change. */
export const UpdateMealTypeRequest = z
  .object({
    version: z.number().int().positive(),
    name: Name.optional(),
    defaultTime: LocalTime.nullable().optional(),
    sort: z.number().int().optional(),
    hidden: z.boolean().optional(),
  })
  .strict();
export type UpdateMealTypeRequest = z.infer<typeof UpdateMealTypeRequest>;

/**
 * `DELETE /meal-types/:id?entries=move&to=<id>` or `?entries=delete`. A meal
 * type with entries needs one of the two; built-in ones cannot be deleted.
 */
export const DeleteMealTypeQuery = z
  .object({ entries: z.enum(["move", "delete"]).optional(), to: Id.optional() })
  .strict()
  .refine((q) => q.entries !== "move" || q.to !== undefined, {
    message: "Moving needs a meal type to move to",
    path: ["to"],
  });
export type DeleteMealTypeQuery = z.infer<typeof DeleteMealTypeQuery>;

/** What an entry copied from its food when it was logged: the food as it was. */
export const EntrySnapshot = z.object({
  basis: FoodBasis,
  nutrients: NutrientAmounts,
  portions: z.array(Portion),
});
export type EntrySnapshot = z.infer<typeof EntrySnapshot>;

/**
 * A diary entry (feature spec §3.4 and §3.5): a snapshot of what was eaten.
 * Its totals are worked out from its own snapshot, never from the food as it
 * is now; editing or deleting the food changes no entry.
 */
export const DiaryEntry = z.object({
  id: Id,
  localDate: LocalDate,
  mealTypeId: Id,
  sort: z.number().int(),
  /** The food it was logged from, while it exists. */
  foodId: Id.nullable(),
  /** The logged meal it belongs to, for its rows to show together (T1.11). */
  mealLogId: Id.nullable(),
  /**
   * The meal it was logged from (T1.11): its ID while it exists, its name and
   * how many servings were logged, as they were then. Null for a food logged alone.
   */
  meal: z.object({ id: Id.nullable(), name: z.string(), servings: z.number() }).nullable(),
  name: z.string(),
  brand: z.string().nullable(),
  quantity: z.number(),
  measure: Measure,
  /** How many of the snapshot's basis this is. */
  factor: z.number(),
  snapshot: EntrySnapshot,
  /** What it comes to; a nutrient the food did not state is left out. */
  totals: NutrientAmounts,
  note: z.string().nullable(),
  loggedAt: Timestamp,
  version: z.number().int(),
  createdAt: Timestamp,
  updatedAt: Timestamp,
});
export type DiaryEntry = z.infer<typeof DiaryEntry>;

const Quantity = z.number().positive("Must be more than 0").max(LIMITS.loggedAmount);

/** `POST /diary-entries`: a food from the library, logged by the client's ID. */
export const CreateDiaryEntryRequest = z
  .object({
    id: Id,
    localDate: LocalDate,
    mealTypeId: Id,
    foodId: Id,
    quantity: Quantity,
    measure: Measure,
    note: Note.nullable().default(null),
  })
  .strict();
export type CreateDiaryEntryRequest = z.infer<typeof CreateDiaryEntryRequest>;

/** `PATCH /diary-entries/:id`: what the entry sheet changes, recomputed from the entry's own snapshot. */
export const UpdateDiaryEntryRequest = z
  .object({
    version: z.number().int().positive(),
    localDate: LocalDate.optional(),
    mealTypeId: Id.optional(),
    quantity: Quantity.optional(),
    measure: Measure.optional(),
    note: Note.nullable().optional(),
  })
  .strict();
export type UpdateDiaryEntryRequest = z.infer<typeof UpdateDiaryEntryRequest>;

export const DiaryEntryResponse = z.object({ entry: DiaryEntry });
export type DiaryEntryResponse = z.infer<typeof DiaryEntryResponse>;

/**
 * `POST /diary-entries/restore`: Undo after a delete (feature spec §3.5). The
 * entries go back as they were, each with its own ID, snapshot, logged meal
 * and note, so Undo never reads the food as it is now. Sending it again
 * changes nothing. A food or meal the member can no longer see is not linked
 * again; the entry keeps its name.
 */
export const RestoreDiaryEntry = z
  .object({
    id: Id,
    localDate: LocalDate,
    mealTypeId: Id,
    sort: z
      .number()
      .int()
      .min(0)
      .max(LIMITS.entriesPerDay * 10),
    foodId: Id.nullable(),
    mealLogId: Id.nullable(),
    meal: z
      .object({
        id: Id.nullable(),
        name: Name,
        servings: z.number().positive().max(LIMITS.loggedAmount),
      })
      .strict()
      .nullable(),
    name: Name,
    brand: Name.nullable(),
    quantity: Quantity,
    measure: Measure,
    snapshot: EntrySnapshot,
    note: Note.nullable(),
    loggedAt: Timestamp,
  })
  .strict();
export type RestoreDiaryEntry = z.infer<typeof RestoreDiaryEntry>;

export const RestoreDiaryEntriesRequest = z
  .object({ entries: z.array(RestoreDiaryEntry).min(1).max(LIMITS.entriesPerDay) })
  .strict();
export type RestoreDiaryEntriesRequest = z.infer<typeof RestoreDiaryEntriesRequest>;

export const DiaryEntriesResponse = z.object({ entries: z.array(DiaryEntry) });
export type DiaryEntriesResponse = z.infer<typeof DiaryEntriesResponse>;

/**
 * `GET /days/:date` (§6.4): the meal types, the day's entries, its water with
 * the member's containers, the totals of every nutrient, and the day's goal
 * with its energy target.
 */
export const DayResponse = z.object({
  date: LocalDate,
  mealTypes: z.array(MealType),
  entries: z.array(DiaryEntry),
  /** The day's water, and the member's containers in their order for the quick-add buttons (T1.12). */
  water: z.object({
    entries: z.array(WaterEntry),
    totalMl: z.number(),
    containers: z.array(WaterContainer),
  }),
  totals: NutrientAmounts,
  /** The day's goal, where it came from, the energy target and the macros in grams (T1.14). */
  goal: DayGoal,
  /** The member's own nutrients, to name the custom keys in the totals and the goal. */
  customNutrients: z.array(CustomNutrient),
});
export type DayResponse = z.infer<typeof DayResponse>;

/**
 * `POST /days/:date/copy` with an `Idempotency-Key`: adds the entries of
 * another day's meals to this day, with their notes. It adds and never
 * replaces; water is not copied (feature spec §3.8).
 */
export const CopyDayRequest = z
  .object({ from: LocalDate, mealTypeIds: z.array(Id).max(LIMITS.mealTypes).optional() })
  .strict();
export type CopyDayRequest = z.infer<typeof CopyDayRequest>;

export const CopyDayResponse = z.object({ entries: z.array(DiaryEntry) });
export type CopyDayResponse = z.infer<typeof CopyDayResponse>;
