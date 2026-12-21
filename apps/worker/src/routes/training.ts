import {
  CreateExerciseRequest,
  CreatePlanRequest,
  CreateRoutineRequest,
  ExerciseRef,
  type ExerciseResponse,
  type ExerciseSettingsListResponse,
  type ExerciseSettingsResponse,
  ExercisesQuery,
  type ExercisesResponse,
  Id,
  LocalDate,
  newId,
  type PlanOnDayResponse,
  PutExerciseSettingsRequest,
  type RoutineResponse,
  type RoutinesResponse,
  type TrainingPlanResponse,
  type TrainingPlansResponse,
  UpdateExerciseRequest,
  UpdatePlanRequest,
  UpdateRoutineRequest,
} from "@fitnessflare/schema";
import { Hono } from "hono";
import type { AppEnv } from "../auth/types";
import {
  archiveExercise,
  createExercise,
  createRoutine,
  createTrainingPlan,
  deleteExerciseSettings,
  deleteRoutine,
  deleteTrainingPlan,
  getExercise,
  getRoutine,
  getTrainingPlan,
  listExerciseSettings,
  listExercises,
  listRoutines,
  listTrainingPlans,
  putExerciseSettings,
  trainingPlanOn,
  updateExercise,
  updateRoutine,
  updateTrainingPlan,
} from "../data";
import { errorBody, jsonBody, notFound, queryParams } from "../http";
import { profileRoute } from "./profiles";

// Training's library and plans (T3.6, Phase 3 plan §4.1, §5 and §6.5): a
// member's own exercises in the household library, their settings for an
// exercise, their routines and their plans. No answer names who made an
// exercise: only whether it is the caller's (`mine`). An ID the caller
// cannot see answers as one that does not exist.

const idTaken = (c: Parameters<typeof notFound>[0]) =>
  c.json(errorBody("id_taken", "That ID is already in use"), 409);

/** `/api/v1/profiles/:profileId/exercises` */
export const exerciseRoutes = new Hono<AppEnv>()
  .get("/", profileRoute("exercises", "read"), queryParams(ExercisesQuery), async (c) => {
    const body: ExercisesResponse = {
      exercises: await listExercises(c.get("scope"), c.req.valid("query").whose),
    };
    return c.json(body);
  })
  .post("/", profileRoute("exercises", "write"), jsonBody(CreateExerciseRequest), async (c) => {
    const result = await createExercise(c.get("scope"), c.req.valid("json"));
    if ("tooMany" in result) {
      return c.json(errorBody("too_many", "You have the most exercises there can be"), 422);
    }
    if ("idTaken" in result) return idTaken(c);
    const body: ExerciseResponse = {
      exercise: "created" in result ? result.created : result.existing,
    };
    return c.json(body, "created" in result ? 201 : 200);
  })
  .get("/:id", profileRoute("exercises", "read"), async (c) => {
    const id = c.req.param("id");
    const exercise = Id.safeParse(id).success ? await getExercise(c.get("scope"), id) : null;
    if (!exercise) return notFound(c);
    const body: ExerciseResponse = { exercise };
    return c.json(body);
  })
  .put("/:id", profileRoute("exercises", "write"), jsonBody(UpdateExerciseRequest), async (c) => {
    const id = c.req.param("id");
    if (!Id.safeParse(id).success) return notFound(c);
    const result = await updateExercise(c.get("scope"), id, c.req.valid("json"));
    if (result === null) return notFound(c);
    if ("notMine" in result) {
      return c.json(
        errorBody("not_yours", "Only the member who made this exercise can change it"),
        403,
      );
    }
    if ("stale" in result) {
      const body: ExerciseResponse = { exercise: result.stale };
      return c.json(
        { ...errorBody("version_conflict", "This exercise was changed"), ...body },
        409,
      );
    }
    const body: ExerciseResponse = { exercise: result.updated };
    return c.json(body);
  })
  // "Delete" archives the member's own exercise (feature spec §41.4).
  .delete("/:id", profileRoute("exercises", "write"), async (c) => {
    const id = c.req.param("id");
    if (Id.safeParse(id).success) await archiveExercise(c.get("scope"), id);
    return c.body(null, 204);
  });

/** `/api/v1/profiles/:profileId/exercise-settings`, each by its exercise's reference. */
export const exerciseSettingsRoutes = new Hono<AppEnv>()
  .get("/", profileRoute("exercise_settings", "read"), async (c) => {
    const body: ExerciseSettingsListResponse = {
      settings: await listExerciseSettings(c.get("scope")),
    };
    return c.json(body);
  })
  .put(
    "/:ref",
    profileRoute("exercise_settings", "write"),
    jsonBody(PutExerciseSettingsRequest),
    async (c) => {
      const ref = c.req.param("ref");
      if (!ExerciseRef.safeParse(ref).success) return notFound(c);
      const result = await putExerciseSettings(c.get("scope"), ref, c.req.valid("json"), newId());
      if (result === null) return notFound(c);
      if ("stale" in result) {
        const body: ExerciseSettingsResponse = { settings: result.stale };
        return c.json(
          { ...errorBody("version_conflict", "These settings were changed"), ...body },
          409,
        );
      }
      const body: ExerciseSettingsResponse = { settings: result.saved };
      return c.json(body, result.made ? 201 : 200);
    },
  )
  .delete("/:ref", profileRoute("exercise_settings", "write"), async (c) => {
    const ref = c.req.param("ref");
    if (ExerciseRef.safeParse(ref).success) await deleteExerciseSettings(c.get("scope"), ref);
    return c.body(null, 204);
  });

/** `/api/v1/profiles/:profileId/routines` */
export const routineRoutes = new Hono<AppEnv>()
  .get("/", profileRoute("routines", "read"), async (c) => {
    const body: RoutinesResponse = { routines: await listRoutines(c.get("scope")) };
    return c.json(body);
  })
  .post("/", profileRoute("routines", "write"), jsonBody(CreateRoutineRequest), async (c) => {
    const result = await createRoutine(c.get("scope"), c.req.valid("json"));
    if ("tooMany" in result) {
      return c.json(errorBody("too_many", "You have the most routines there can be"), 422);
    }
    if ("refused" in result) {
      return c.json(errorBody("no_exercise", "An exercise is not in your library"), 422);
    }
    if ("idTaken" in result) return idTaken(c);
    const body: RoutineResponse = {
      routine: "created" in result ? result.created : result.existing,
    };
    return c.json(body, "created" in result ? 201 : 200);
  })
  .get("/:id", profileRoute("routines", "read"), async (c) => {
    const id = c.req.param("id");
    const routine = Id.safeParse(id).success ? await getRoutine(c.get("scope"), id) : null;
    if (!routine) return notFound(c);
    const body: RoutineResponse = { routine };
    return c.json(body);
  })
  .put("/:id", profileRoute("routines", "write"), jsonBody(UpdateRoutineRequest), async (c) => {
    const id = c.req.param("id");
    if (!Id.safeParse(id).success) return notFound(c);
    const result = await updateRoutine(c.get("scope"), id, c.req.valid("json"));
    if (result === null) return notFound(c);
    if ("refused" in result) {
      return c.json(errorBody("no_exercise", "An exercise is not in your library"), 422);
    }
    if ("stale" in result) {
      const body: RoutineResponse = { routine: result.stale };
      return c.json({ ...errorBody("version_conflict", "This routine was changed"), ...body }, 409);
    }
    const body: RoutineResponse = { routine: result.updated };
    return c.json(body);
  })
  .delete("/:id", profileRoute("routines", "write"), async (c) => {
    const id = c.req.param("id");
    if (Id.safeParse(id).success) await deleteRoutine(c.get("scope"), id);
    return c.body(null, 204);
  });

/** `/api/v1/profiles/:profileId/training-plans` */
export const trainingPlanRoutes = new Hono<AppEnv>()
  .get("/", profileRoute("training_plans", "read"), async (c) => {
    const body: TrainingPlansResponse = { plans: await listTrainingPlans(c.get("scope")) };
    return c.json(body);
  })
  .post("/", profileRoute("training_plans", "write"), jsonBody(CreatePlanRequest), async (c) => {
    const result = await createTrainingPlan(c.get("scope"), c.req.valid("json"));
    if ("refused" in result) {
      return c.json(errorBody("no_routine", "A routine on this plan is not yours"), 422);
    }
    if ("idTaken" in result) return idTaken(c);
    const body: TrainingPlanResponse = {
      plan: "created" in result ? result.created : result.existing,
    };
    return c.json(body, "created" in result ? 201 : 200);
  })
  .get("/on/:date", profileRoute("training_plans", "read"), async (c) => {
    const date = LocalDate.safeParse(c.req.param("date"));
    if (!date.success) return notFound(c);
    const body: PlanOnDayResponse = await trainingPlanOn(c.get("scope"), date.data);
    return c.json(body);
  })
  .get("/:id", profileRoute("training_plans", "read"), async (c) => {
    const id = c.req.param("id");
    const plan = Id.safeParse(id).success ? await getTrainingPlan(c.get("scope"), id) : null;
    if (!plan) return notFound(c);
    const body: TrainingPlanResponse = { plan };
    return c.json(body);
  })
  .put("/:id", profileRoute("training_plans", "write"), jsonBody(UpdatePlanRequest), async (c) => {
    const id = c.req.param("id");
    if (!Id.safeParse(id).success) return notFound(c);
    const result = await updateTrainingPlan(c.get("scope"), id, c.req.valid("json"));
    if (result === null) return notFound(c);
    if ("refused" in result) {
      return c.json(errorBody("no_routine", "A routine on this plan is not yours"), 422);
    }
    if ("stale" in result) {
      const body: TrainingPlanResponse = { plan: result.stale };
      return c.json({ ...errorBody("version_conflict", "This plan was changed"), ...body }, 409);
    }
    const body: TrainingPlanResponse = { plan: result.updated };
    return c.json(body);
  })
  .delete("/:id", profileRoute("training_plans", "write"), async (c) => {
    const id = c.req.param("id");
    if (Id.safeParse(id).success) await deleteTrainingPlan(c.get("scope"), id);
    return c.body(null, 204);
  });
