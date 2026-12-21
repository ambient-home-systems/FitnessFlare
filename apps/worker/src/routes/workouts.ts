import {
  ExerciseHistoryQuery,
  ExerciseRef,
  Id,
  LastSetsQuery,
  PutWorkoutRequest,
  type WorkoutResponse,
  WorkoutsQuery,
  type WorkoutsResponse,
} from "@fitnessflare/schema";
import { Hono } from "hono";
import type { AppEnv } from "../auth/types";
import {
  exerciseHistory,
  exerciseRecords,
  getWorkout,
  lastSets,
  listWorkouts,
  type PutWorkoutRefusal,
  putWorkout,
} from "../data";
import { errorBody, jsonBody, notFound, queryParams } from "../http";
import { profileRoute } from "./profiles";

// Workouts (T3.7, Phase 3 plan §6 and §7.3): the one write, `PUT
// /workouts/:id`, which a phone sends with a connection and without alike;
// a range of days' workouts; one workout; and an exercise's history, its
// records and its last workouts. A workout the caller does not have answers
// 404, as one that does not exist.

const REFUSALS: Record<PutWorkoutRefusal, string> = {
  ahead: "Nothing is logged for a day ahead",
  too_many: "A workout holds at most 40 exercises and 400 sets",
  no_exercise: "A set names an exercise that is not in this workout",
  set_problem: "A set does not fit what its exercise records",
};

/** `/api/v1/profiles/:profileId/workouts` */
export const workoutRoutes = new Hono<AppEnv>()
  .get("/", profileRoute("workouts", "read"), queryParams(WorkoutsQuery), async (c) => {
    const { from, to } = c.req.valid("query");
    const body: WorkoutsResponse = { workouts: await listWorkouts(c.get("scope"), from, to) };
    return c.json(body);
  })
  .get("/:id", profileRoute("workouts", "read"), async (c) => {
    const id = c.req.param("id");
    const workout = Id.safeParse(id).success ? await getWorkout(c.get("scope"), id) : null;
    if (!workout) return notFound(c);
    const body: WorkoutResponse = workout;
    return c.json(body);
  })
  .put("/:id", profileRoute("workouts", "write"), jsonBody(PutWorkoutRequest), async (c) => {
    const request = c.req.valid("json");
    if (request.workout.id !== c.req.param("id")) {
      return c.json(errorBody("wrong_id", "The workout's ID is not the one in the address"), 422);
    }
    const result = await putWorkout(c.get("scope"), request, new Date());
    if ("idTaken" in result) {
      return c.json(errorBody("id_taken", "That ID is already in use"), 409);
    }
    if ("refused" in result) {
      return c.json(errorBody(result.refused, REFUSALS[result.refused]), 422);
    }
    const body: WorkoutResponse = result.workout;
    return c.json(body);
  });

/** `/api/v1/profiles/:profileId/exercise-history`, each exercise by its reference. */
export const exerciseHistoryRoutes = new Hono<AppEnv>()
  .get("/", profileRoute("workout_sets", "read"), queryParams(LastSetsQuery), async (c) => {
    return c.json(await lastSets(c.get("scope"), c.req.valid("query").refs));
  })
  .get(
    "/:ref",
    profileRoute("workout_sets", "read"),
    queryParams(ExerciseHistoryQuery),
    async (c) => {
      const ref = c.req.param("ref");
      if (!ExerciseRef.safeParse(ref).success) return notFound(c);
      return c.json(await exerciseHistory(c.get("scope"), ref, c.req.valid("query").before));
    },
  )
  .get("/:ref/records", profileRoute("workout_sets", "read"), async (c) => {
    const ref = c.req.param("ref");
    if (!ExerciseRef.safeParse(ref).success) return notFound(c);
    return c.json(await exerciseRecords(c.get("scope"), ref));
  });
