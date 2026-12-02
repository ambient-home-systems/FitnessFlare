import {
  CreateFoodRequest,
  FoodBarcode,
  type FoodResponse,
  FoodsQuery,
  type FoodsResponse,
  Id,
  LocalDate,
  newId,
  type RecentFoodsResponse,
  UpdateFoodRequest,
} from "@fitnessflare/schema";
import { type Context, Hono } from "hono";
import { z } from "zod";
import type { AppEnv } from "../auth/types";
import {
  createFood,
  deleteFood,
  foodsByBarcode,
  getFood,
  listFoods,
  mealsHoldingFood,
  recentFoods,
  starFood,
  unstarFood,
  updateFood,
} from "../data";
import { errorBody, jsonBody, notFound, queryParams } from "../http";
import { profileRoute } from "./profiles";

// The household library's foods (T1.8). A member reads their own foods and
// the household's through their own profile, and changes only their own. No
// answer names who made a food: only whether it is the caller's (`mine`).

/** A food named a custom nutrient that is not the member's own (feature spec §13.4). */
function unknownNutrient(c: Context<AppEnv>, keys: string[]) {
  return c.json(
    { ...errorBody("unknown_nutrient", "That nutrient is not one of yours"), keys },
    422,
  );
}

/** `/api/v1/profiles/:profileId/foods` */
export const foodRoutes = new Hono<AppEnv>()
  .get("/", profileRoute("foods", "read"), queryParams(FoodsQuery), async (c) => {
    const { q, whose } = c.req.valid("query");
    const body: FoodsResponse = { foods: await listFoods(c.get("scope"), { q, whose }) };
    return c.json(body);
  })
  .post("/", profileRoute("foods", "write"), jsonBody(CreateFoodRequest), async (c) => {
    const result = await createFood(c.get("scope"), c.req.valid("json"));
    if ("idTaken" in result) return c.json(errorBody("id_taken", "That ID is already in use"), 409);
    if ("unknownNutrient" in result) return unknownNutrient(c, result.unknownNutrient);
    const body: FoodResponse = { food: "created" in result ? result.created : result.existing };
    return c.json(body, "created" in result ? 201 : 200);
  })
  .get(
    "/recent",
    profileRoute("diary_entries", "read"),
    queryParams(z.object({ today: LocalDate }).strict()),
    async (c) => {
      const body: RecentFoodsResponse = {
        foods: await recentFoods(c.get("scope"), c.req.valid("query").today),
      };
      return c.json(body);
    },
  )
  .get("/by-barcode/:code", profileRoute("foods", "read"), async (c) => {
    const code = FoodBarcode.safeParse(c.req.param("code"));
    if (!code.success) return c.json(errorBody("bad_barcode", "Not a food barcode"), 400);
    const body: FoodsResponse = { foods: await foodsByBarcode(c.get("scope"), code.data) };
    return c.json(body);
  })
  .get("/:id", profileRoute("foods", "read"), async (c) => {
    const id = c.req.param("id");
    const food = Id.safeParse(id).success ? await getFood(c.get("scope"), id) : null;
    if (!food) return notFound(c);
    // What deleting it would change: how many of the member's own meals hold it (T1.11).
    const body: FoodResponse = { food, inMyMeals: await mealsHoldingFood(c.get("scope"), id) };
    return c.json(body);
  })
  .put("/:id", profileRoute("foods", "write"), jsonBody(UpdateFoodRequest), async (c) => {
    const id = c.req.param("id");
    if (!Id.safeParse(id).success) return notFound(c);
    const result = await updateFood(c.get("scope"), id, c.req.valid("json"));
    if (result === null) return notFound(c);
    if ("notMine" in result) {
      return c.json(
        errorBody("not_yours", "Only the member who made this food can change it"),
        403,
      );
    }
    if ("unknownNutrient" in result) return unknownNutrient(c, result.unknownNutrient);
    if ("stale" in result) {
      const body: FoodResponse = { food: result.stale };
      return c.json({ ...errorBody("version_conflict", "This food was changed"), ...body }, 409);
    }
    const body: FoodResponse = { food: result.updated };
    return c.json(body);
  })
  .delete("/:id", profileRoute("foods", "write"), async (c) => {
    const id = c.req.param("id");
    if (Id.safeParse(id).success) await deleteFood(c.get("scope"), id);
    return c.body(null, 204);
  });

/** `/api/v1/profiles/:profileId/favorites/:foodId`: starring a food the member can see. */
export const favouriteRoutes = new Hono<AppEnv>()
  .put("/:foodId", profileRoute("favorites", "write"), async (c) => {
    const foodId = c.req.param("foodId");
    const starred =
      Id.safeParse(foodId).success && (await starFood(c.get("scope"), foodId, newId()));
    return starred ? c.body(null, 204) : notFound(c);
  })
  .delete("/:foodId", profileRoute("favorites", "write"), async (c) => {
    const foodId = c.req.param("foodId");
    if (Id.safeParse(foodId).success) await unstarFood(c.get("scope"), foodId);
    return c.body(null, 204);
  });
