import {
  type CalculationDayResponse,
  CreateCustomNutrientRequest,
  type CustomNutrientResponse,
  type CustomNutrientsResponse,
  type GoalPresetResponse,
  type GoalPresetsResponse,
  type GoalResponse,
  Id,
  LocalDate,
  newId,
  PutCalculationSettingsRequest,
  PutDayGoalRequest,
  PutGoalPresetRequest,
  PutGoalRequest,
  PutWeeklyPlanRequest,
  UpdateCustomNutrientRequest,
  type WeeklyPlanResponse,
} from "@fitnessflare/schema";
import { type Context, Hono } from "hono";
import { z } from "zod";
import type { AppEnv } from "../auth/types";
import {
  adaptiveInputsOn,
  calculationOn,
  createCustomNutrient,
  dayGoalOn,
  deleteCustomNutrient,
  deleteDayGoal,
  deletePreset,
  type GoalRefusal,
  listCustomNutrients,
  ownCustomKeys,
  planOn,
  presetsOn,
  putCalculation,
  putDayGoal,
  putGoal,
  putPlan,
  putPreset,
  updateCustomNutrient,
  usualGoalOn,
  withOwnNutrients,
} from "../data";
import { errorBody, jsonBody, notFound, queryParams } from "../http";
import { profileRoute } from "./profiles";

// Goals (T1.14): the usual goal, a day's goal, presets, the weekly plan,
// calculation settings and custom nutrients, each the member's own. What a
// day uses is dated, so each read names the day (the client's), and the
// server never works out "today" itself.

const DayQuery = z.object({ date: LocalDate }).strict();

const REFUSALS = {
  unknown_nutrient: [422, "That nutrient is not one of yours"],
  no_preset: [422, "That preset is not one of yours"],
  too_many: [422, "You have the most presets there can be"],
  not_offered: [422, "Some choices open at 18"],
  exercise_with_adaptive: [
    422,
    "Exercise is not added to a target worked out from what you eat and weigh",
  ],
} as const;

function refuse(c: Context<AppEnv>, refusal: GoalRefusal) {
  const { refused, ...extra } = refusal;
  const [status, message] = REFUSALS[refused];
  return c.json({ ...errorBody(refused, message), ...extra }, status);
}

type Saved<T> =
  | { created: T }
  | { existing: T }
  | { updated: T }
  | { stale: T }
  | { idTaken: true }
  | GoalRefusal
  | null;

/** The answer to a save, the same for every dated thing: the saved one, a refusal, or the current one when stale. */
function answer<T, K extends string>(c: Context<AppEnv>, key: K, result: Saved<T>) {
  if (result === null) return notFound(c);
  if ("refused" in result) return refuse(c, result);
  if ("idTaken" in result) return c.json(errorBody("id_taken", "That ID is already in use"), 409);
  if ("stale" in result) {
    return c.json(
      { ...errorBody("version_conflict", "This was changed"), [key]: result.stale },
      409,
    );
  }
  const saved =
    "created" in result ? result.created : "updated" in result ? result.updated : result.existing;
  return c.json({ [key]: saved } as Record<K, T>, "created" in result ? 201 : 200);
}

/** `/api/v1/profiles/:profileId/goal`: the usual goal in force on a day, and saving it from a day. */
export const goalRoutes = new Hono<AppEnv>()
  .get("/", profileRoute("goal_sets", "read"), queryParams(DayQuery), async (c) => {
    const scope = c.get("scope");
    const goal = await usualGoalOn(scope, c.req.valid("query").date);
    const own = await ownCustomKeys(scope);
    const body: GoalResponse = {
      goal: goal ? { ...goal, values: withOwnNutrients(goal.values, own) } : null,
    };
    return c.json(body);
  })
  .put("/", profileRoute("goal_sets", "write"), jsonBody(PutGoalRequest), async (c) =>
    answer(c, "goal", await putGoal(c.get("scope"), c.req.valid("json"))),
  );

/** `/api/v1/profiles/:profileId/day-goals/:date`: the goal for one day, which wins over the rest. */
export const dayGoalRoutes = new Hono<AppEnv>()
  .get("/:date", profileRoute("goal_sets", "read"), async (c) => {
    const date = LocalDate.safeParse(c.req.param("date"));
    if (!date.success) return notFound(c);
    const scope = c.get("scope");
    const goal = await dayGoalOn(scope, date.data);
    const own = await ownCustomKeys(scope);
    const body: GoalResponse = {
      goal: goal ? { ...goal, values: withOwnNutrients(goal.values, own) } : null,
    };
    return c.json(body);
  })
  .put("/:date", profileRoute("goal_sets", "write"), jsonBody(PutDayGoalRequest), async (c) => {
    const date = LocalDate.safeParse(c.req.param("date"));
    if (!date.success) return notFound(c);
    return answer(c, "goal", await putDayGoal(c.get("scope"), date.data, c.req.valid("json")));
  })
  .delete("/:date", profileRoute("goal_sets", "write"), async (c) => {
    const date = LocalDate.safeParse(c.req.param("date"));
    if (date.success) await deleteDayGoal(c.get("scope"), date.data);
    return c.body(null, 204);
  });

/** `/api/v1/profiles/:profileId/goal-presets`: presets as they are on a day. */
export const presetRoutes = new Hono<AppEnv>()
  .get("/", profileRoute("goal_presets", "read"), queryParams(DayQuery), async (c) => {
    const scope = c.get("scope");
    const own = await ownCustomKeys(scope);
    const presets = await presetsOn(scope, c.req.valid("query").date);
    const body: GoalPresetsResponse = {
      presets: presets.map((preset) => ({
        ...preset,
        values: withOwnNutrients(preset.values, own),
      })),
    };
    return c.json(body);
  })
  .put(
    "/:presetId",
    profileRoute("goal_presets", "write"),
    jsonBody(PutGoalPresetRequest),
    async (c) => {
      const presetId = c.req.param("presetId");
      if (!Id.safeParse(presetId).success) return notFound(c);
      const result = await putPreset(c.get("scope"), presetId, c.req.valid("json"));
      return answer<GoalPresetResponse["preset"], "preset">(c, "preset", result);
    },
  )
  .delete("/:presetId", profileRoute("goal_presets", "write"), queryParams(DayQuery), async (c) => {
    const presetId = c.req.param("presetId");
    if (Id.safeParse(presetId).success) {
      await deletePreset(c.get("scope"), presetId, c.req.valid("query").date, newId());
    }
    return c.body(null, 204);
  });

/** `/api/v1/profiles/:profileId/weekly-plan`: the plan in force on a day, and saving it from a day. */
export const weeklyPlanRoutes = new Hono<AppEnv>()
  .get("/", profileRoute("weekly_goal_plans", "read"), queryParams(DayQuery), async (c) => {
    const body: WeeklyPlanResponse = {
      plan: await planOn(c.get("scope"), c.req.valid("query").date),
    };
    return c.json(body);
  })
  .put("/", profileRoute("weekly_goal_plans", "write"), jsonBody(PutWeeklyPlanRequest), async (c) =>
    answer(c, "plan", await putPlan(c.get("scope"), c.req.valid("json"))),
  );

/** `/api/v1/profiles/:profileId/calculation-settings`: those in force on a day, and saving them from a day. */
export const calculationRoutes = new Hono<AppEnv>()
  .get("/", profileRoute("calculation_settings", "read"), queryParams(DayQuery), async (c) => {
    const scope = c.get("scope");
    const { date } = c.req.valid("query");
    const [calculation, inputs] = await Promise.all([
      calculationOn(scope, date),
      adaptiveInputsOn(scope, date),
    ]);
    const body: CalculationDayResponse = { calculation, inputs };
    return c.json(body);
  })
  .put(
    "/",
    profileRoute("calculation_settings", "write"),
    jsonBody(PutCalculationSettingsRequest),
    async (c) =>
      answer(c, "calculation", await putCalculation(c.get("scope"), c.req.valid("json"))),
  );

/** `/api/v1/profiles/:profileId/custom-nutrients` (feature spec §13.4). */
export const customNutrientRoutes = new Hono<AppEnv>()
  .get("/", profileRoute("custom_nutrients", "read"), async (c) => {
    const body: CustomNutrientsResponse = { nutrients: await listCustomNutrients(c.get("scope")) };
    return c.json(body);
  })
  .post(
    "/",
    profileRoute("custom_nutrients", "write"),
    jsonBody(CreateCustomNutrientRequest),
    async (c) => {
      const result = await createCustomNutrient(c.get("scope"), c.req.valid("json"));
      if ("tooMany" in result) {
        return c.json(
          errorBody("too_many", "You have the most custom nutrients there can be"),
          422,
        );
      }
      return answer<CustomNutrientResponse["nutrient"], "nutrient">(c, "nutrient", result);
    },
  )
  .patch(
    "/:id",
    profileRoute("custom_nutrients", "write"),
    jsonBody(UpdateCustomNutrientRequest),
    async (c) => {
      const id = c.req.param("id");
      if (!Id.safeParse(id).success) return notFound(c);
      return answer(
        c,
        "nutrient",
        await updateCustomNutrient(c.get("scope"), id, c.req.valid("json")),
      );
    },
  )
  .delete("/:id", profileRoute("custom_nutrients", "write"), async (c) => {
    const id = c.req.param("id");
    if (Id.safeParse(id).success) await deleteCustomNutrient(c.get("scope"), id);
    return c.body(null, 204);
  });
