import {
  CopyDayRequest,
  type CopyDayResponse,
  CreateDiaryEntryRequest,
  CreateMealTypeRequest,
  type DayResponse,
  DeleteMealTypeQuery,
  type DiaryEntriesResponse,
  type DiaryEntryResponse,
  Id,
  LocalDate,
  type MealTypeEntriesResponse,
  type MealTypesResponse,
  RestoreDiaryEntriesRequest,
  UpdateDiaryEntryRequest,
  UpdateMealTypeRequest,
} from "@fitnessflare/schema";
import type { Context } from "hono";
import { Hono } from "hono";
import type { AppEnv } from "../auth/types";
import {
  copyDay,
  createDiaryEntry,
  createMealType,
  dayView,
  deleteDiaryEntry,
  deleteMealType,
  listMealTypes,
  mealTypeEntryCount,
  restoreDiaryEntries,
  updateDiaryEntry,
  updateMealType,
} from "../data";
import { errorBody, jsonBody, notFound, queryParams } from "../http";
import { profileRoute } from "./profiles";

// The diary (T1.10): the day, entries, copying a day, and meal types.

const REFUSALS = {
  no_food: [404, "That food is not in your library"],
  no_meal_type: [422, "That meal type is not yours"],
  bad_measure: [422, "That amount cannot be counted that way for this food"],
  day_full: [422, "A day holds at most 200 entries"],
  too_many: [422, "You have the most meal types there can be"],
  built_in: [409, "A built-in meal type can be hidden, not renamed or deleted"],
  in_use: [409, "Entries are logged to this meal type: move them or delete them too"],
} as const;

function refuse(c: Context<AppEnv>, code: keyof typeof REFUSALS, extra: object = {}) {
  const [status, message] = REFUSALS[code];
  return c.json({ ...errorBody(code, message), ...extra }, status);
}

/** `/api/v1/profiles/:profileId/days/:date` */
export const dayRoutes = new Hono<AppEnv>()
  .get("/:date", profileRoute("diary_entries", "read"), async (c) => {
    const date = LocalDate.safeParse(c.req.param("date"));
    if (!date.success) return notFound(c);
    const day = await dayView(c.get("scope"), date.data);
    // Cast: the schema types the totals by their key strings; the amounts are the same.
    const body: DayResponse = { ...day, totals: day.totals as DayResponse["totals"] };
    return c.json(body);
  })
  .post(
    "/:date/copy",
    profileRoute("diary_entries", "write"),
    jsonBody(CopyDayRequest),
    async (c) => {
      const date = LocalDate.safeParse(c.req.param("date"));
      if (!date.success) return notFound(c);
      const key = c.req.header("Idempotency-Key");
      if (!key || key.length > 200) {
        return c.json(errorBody("idempotency_key_needed", "Send an Idempotency-Key"), 400);
      }
      const { from, mealTypeIds } = c.req.valid("json");
      const result = await copyDay(c.get("scope"), date.data, from, mealTypeIds, key);
      if ("refused" in result) return refuse(c, result.refused);
      const body: CopyDayResponse = result;
      return c.json(body);
    },
  );

/** `/api/v1/profiles/:profileId/diary-entries` */
export const diaryEntryRoutes = new Hono<AppEnv>()
  .post(
    "/",
    profileRoute("diary_entries", "write"),
    jsonBody(CreateDiaryEntryRequest),
    async (c) => {
      const result = await createDiaryEntry(c.get("scope"), c.req.valid("json"));
      if ("refused" in result) return refuse(c, result.refused);
      if ("idTaken" in result)
        return c.json(errorBody("id_taken", "That ID is already in use"), 409);
      const body: DiaryEntryResponse = {
        entry: "created" in result ? result.created : result.existing,
      };
      return c.json(body, "created" in result ? 201 : 200);
    },
  )
  .post(
    "/restore",
    profileRoute("diary_entries", "write"),
    jsonBody(RestoreDiaryEntriesRequest),
    async (c) => {
      const result = await restoreDiaryEntries(c.get("scope"), c.req.valid("json").entries);
      if ("refused" in result) return refuse(c, result.refused);
      const body: DiaryEntriesResponse = { entries: result };
      return c.json(body);
    },
  )
  .patch(
    "/:id",
    profileRoute("diary_entries", "write"),
    jsonBody(UpdateDiaryEntryRequest),
    async (c) => {
      const id = c.req.param("id");
      if (!Id.safeParse(id).success) return notFound(c);
      const result = await updateDiaryEntry(c.get("scope"), id, c.req.valid("json"));
      if (result === null) return notFound(c);
      if ("refused" in result) return refuse(c, result.refused);
      if ("stale" in result) {
        const body: DiaryEntryResponse = { entry: result.stale };
        return c.json({ ...errorBody("version_conflict", "This entry was changed"), ...body }, 409);
      }
      const body: DiaryEntryResponse = { entry: result.updated };
      return c.json(body);
    },
  )
  .delete("/:id", profileRoute("diary_entries", "write"), async (c) => {
    const id = c.req.param("id");
    if (Id.safeParse(id).success) await deleteDiaryEntry(c.get("scope"), id);
    return c.body(null, 204);
  });

/** `/api/v1/profiles/:profileId/meal-types` */
export const mealTypeRoutes = new Hono<AppEnv>()
  .get("/", profileRoute("meal_types", "read"), async (c) => {
    const body: MealTypesResponse = { mealTypes: await listMealTypes(c.get("scope")) };
    return c.json(body);
  })
  .post("/", profileRoute("meal_types", "write"), jsonBody(CreateMealTypeRequest), async (c) => {
    const result = await createMealType(c.get("scope"), c.req.valid("json"));
    if ("refused" in result) return refuse(c, result.refused);
    if ("idTaken" in result) return c.json(errorBody("id_taken", "That ID is already in use"), 409);
    const mealType = "created" in result ? result.created : result.existing;
    return c.json({ mealType }, "created" in result ? 201 : 200);
  })
  // How many entries a meal type has, asked before deleting it.
  .get("/:mealTypeId/entries", profileRoute("diary_entries", "read"), async (c) => {
    const id = c.req.param("mealTypeId");
    if (!Id.safeParse(id).success) return notFound(c);
    const entries = await mealTypeEntryCount(c.get("scope"), id);
    if (entries === null) return notFound(c);
    const body: MealTypeEntriesResponse = { entries };
    return c.json(body);
  })
  .patch(
    "/:id",
    profileRoute("meal_types", "write"),
    jsonBody(UpdateMealTypeRequest),
    async (c) => {
      const id = c.req.param("id");
      if (!Id.safeParse(id).success) return notFound(c);
      const result = await updateMealType(c.get("scope"), id, c.req.valid("json"));
      if (result === null) return notFound(c);
      if ("refused" in result) return refuse(c, result.refused);
      if ("stale" in result) {
        return c.json(
          {
            ...errorBody("version_conflict", "This meal type was changed"),
            mealType: result.stale,
          },
          409,
        );
      }
      return c.json({ mealType: result.updated });
    },
  )
  .delete(
    "/:id",
    profileRoute("meal_types", "write"),
    queryParams(DeleteMealTypeQuery),
    async (c) => {
      const id = c.req.param("id");
      if (!Id.safeParse(id).success) return c.body(null, 204);
      const result = await deleteMealType(c.get("scope"), id, c.req.valid("query"));
      if (result === null) return refuse(c, "no_meal_type");
      if ("refused" in result) return refuse(c, result.refused, { entries: result.entries });
      return c.body(null, 204);
    },
  );
