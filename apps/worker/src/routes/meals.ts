import {
  CreateMealRequest,
  Id,
  LocalDate,
  LogMealRequest,
  type LogMealResponse,
  type MealResponse,
  MealsQuery,
  type MealsResponse,
  newId,
  type RecentMealsResponse,
  UpdateMealRequest,
} from "@fitnessflare/schema";
import { type Context, Hono } from "hono";
import { z } from "zod";
import type { AppEnv } from "../auth/types";
import {
  createMeal,
  deleteMeal,
  getMeal,
  listMeals,
  logMeal,
  recentMeals,
  starMeal,
  unstarMeal,
  updateMeal,
} from "../data";
import { errorBody, jsonBody, notFound, queryParams } from "../http";
import { profileRoute } from "./profiles";

// Meals (T1.11): the household library's meals, read through the member's
// own profile and changed only by their maker, and logging one as grouped
// diary entries. No answer names who made a meal: only whether it is the
// caller's (`mine`).

const REFUSALS = {
  no_item: [422, "An item is not in your library"],
  bad_measure: [422, "An item's amount cannot be counted that way for its food"],
  itself: [422, "A meal cannot hold itself, directly or through another meal"],
  depth: [422, "Meals can hold meals three levels deep at most"],
  no_meal_type: [422, "That meal type is not yours"],
  day_full: [422, "A day holds at most 200 entries"],
  nothing_to_log: [422, "Nothing in this meal is available to log"],
} as const;

function refuse(c: Context<AppEnv>, code: keyof typeof REFUSALS) {
  const [status, message] = REFUSALS[code];
  return c.json(errorBody(code, message), status);
}

/** `/api/v1/profiles/:profileId/meals` */
export const mealRoutes = new Hono<AppEnv>()
  .get("/", profileRoute("meals", "read"), queryParams(MealsQuery), async (c) => {
    const body: MealsResponse = {
      meals: await listMeals(c.get("scope"), c.req.valid("query").whose),
    };
    return c.json(body);
  })
  .post("/", profileRoute("meals", "write"), jsonBody(CreateMealRequest), async (c) => {
    const result = await createMeal(c.get("scope"), c.req.valid("json"));
    if ("refused" in result) return refuse(c, result.refused);
    if ("idTaken" in result) return c.json(errorBody("id_taken", "That ID is already in use"), 409);
    const body: MealResponse = { meal: "created" in result ? result.created : result.existing };
    return c.json(body, "created" in result ? 201 : 200);
  })
  .get(
    "/recent",
    profileRoute("diary_entries", "read"),
    queryParams(z.object({ today: LocalDate }).strict()),
    async (c) => {
      const body: RecentMealsResponse = {
        meals: await recentMeals(c.get("scope"), c.req.valid("query").today),
      };
      return c.json(body);
    },
  )
  .get("/:id", profileRoute("meals", "read"), async (c) => {
    const id = c.req.param("id");
    const meal = Id.safeParse(id).success ? await getMeal(c.get("scope"), id) : null;
    if (!meal) return notFound(c);
    const body: MealResponse = { meal };
    return c.json(body);
  })
  .put("/:id", profileRoute("meals", "write"), jsonBody(UpdateMealRequest), async (c) => {
    const id = c.req.param("id");
    if (!Id.safeParse(id).success) return notFound(c);
    const result = await updateMeal(c.get("scope"), id, c.req.valid("json"));
    if (result === null) return notFound(c);
    if ("refused" in result) return refuse(c, result.refused);
    if ("notMine" in result) {
      return c.json(
        errorBody("not_yours", "Only the member who made this meal can change it"),
        403,
      );
    }
    if ("stale" in result) {
      const body: MealResponse = { meal: result.stale };
      return c.json({ ...errorBody("version_conflict", "This meal was changed"), ...body }, 409);
    }
    const body: MealResponse = { meal: result.updated };
    return c.json(body);
  })
  .delete("/:id", profileRoute("meals", "write"), async (c) => {
    const id = c.req.param("id");
    if (Id.safeParse(id).success) await deleteMeal(c.get("scope"), id);
    return c.body(null, 204);
  })
  .post("/:id/log", profileRoute("diary_entries", "write"), jsonBody(LogMealRequest), async (c) => {
    const id = c.req.param("id");
    if (!Id.safeParse(id).success) return notFound(c);
    const key = c.req.header("Idempotency-Key");
    if (!key || key.length > 200) {
      return c.json(errorBody("idempotency_key_needed", "Send an Idempotency-Key"), 400);
    }
    const result = await logMeal(c.get("scope"), id, c.req.valid("json"), key);
    if (result === null) return notFound(c);
    if ("refused" in result) return refuse(c, result.refused);
    const body: LogMealResponse = result;
    return c.json(body, 201);
  });

/** `/api/v1/profiles/:profileId/meal-favorites/:mealId`: starring a meal the member can see. */
export const mealFavouriteRoutes = new Hono<AppEnv>()
  .put("/:mealId", profileRoute("meal_favorites", "write"), async (c) => {
    const mealId = c.req.param("mealId");
    const starred =
      Id.safeParse(mealId).success && (await starMeal(c.get("scope"), mealId, newId()));
    return starred ? c.body(null, 204) : notFound(c);
  })
  .delete("/:mealId", profileRoute("meal_favorites", "write"), async (c) => {
    const mealId = c.req.param("mealId");
    if (Id.safeParse(mealId).success) await unstarMeal(c.get("scope"), mealId);
    return c.body(null, 204);
  });
