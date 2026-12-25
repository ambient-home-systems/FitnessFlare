import {
  addDays,
  CatalogExerciseResponse,
  CatalogExercisesResponse,
  CatalogImportsResponse,
  CatalogImportView,
  CatalogSourcesResponse,
  type CreateExerciseRequest,
  type CreatePlanRequest,
  type CreateRoutineRequest,
  ExerciseHistoryResponse,
  ExerciseRecordsResponse,
  ExerciseResponse,
  ExerciseSettingsListResponse,
  ExerciseSettingsResponse,
  ExercisesResponse,
  LastSetsResponse,
  LIMITS,
  type LocalDate,
  type PutExerciseSettingsRequest,
  type Routine,
  RoutineResponse,
  RoutinesResponse,
  TrainingPlanResponse,
  TrainingPlansResponse,
  type UpdateExerciseRequest,
  type UpdatePlanRequest,
  type UpdateRoutineRequest,
  type Workout,
  WorkoutResponse,
  WorkoutsResponse,
} from "@fitnessflare/schema";
import { type QueryClient, queryOptions, useQuery } from "@tanstack/react-query";
import { ApiError, api } from "./client";
import { keys } from "./queries";

/*
 * Training's reads (T3.8): what the phone keeps so that a workout can be
 * started, logged and finished with no connection (the plan's §7.2, feature
 * spec §53.1): the catalog's short form, the member's own and the household's
 * exercises, their settings for an exercise, their routines and plans, the
 * last seven days of workouts, and for each routine the last workouts and
 * bests of its exercises. Every key begins with the member's ID and every
 * one is kept on the phone (`KEPT_KINDS` in `persist.ts`). The screens that
 * read them are connected after the design gate (T3.13, T3.14); this file is
 * what they are given.
 */

const base = (profileId: string) => `/profiles/${encodeURIComponent(profileId)}`;

/** The days of workouts the phone keeps: today and the six before (the plan's §7.1). */
export const KEPT_WORKOUT_DAYS = 7;

/** The catalog's short form, for the library and its search with no connection. */
export function catalogQuery(profileId: string) {
  return queryOptions({
    queryKey: keys.catalog(profileId),
    queryFn: ({ signal }) =>
      api(`${base(profileId)}/catalog/exercises`, { schema: CatalogExercisesResponse, signal }),
    // The catalog changes only when an import is run: asked again an hour after.
    staleTime: 60 * 60 * 1000,
  });
}

/** The member's own exercises and the household's. */
export function exercisesQuery(profileId: string) {
  return queryOptions({
    queryKey: keys.exercises(profileId),
    queryFn: ({ signal }) =>
      api(`${base(profileId)}/exercises`, { schema: ExercisesResponse, signal }),
  });
}

/** The member's settings for each exercise: its step, its bar, its note. */
export function exerciseSettingsQuery(profileId: string) {
  return queryOptions({
    queryKey: keys.exerciseSettings(profileId),
    queryFn: ({ signal }) =>
      api(`${base(profileId)}/exercise-settings`, {
        schema: ExerciseSettingsListResponse,
        signal,
      }),
  });
}

export function routinesQuery(profileId: string) {
  return queryOptions({
    queryKey: keys.routines(profileId),
    queryFn: ({ signal }) =>
      api(`${base(profileId)}/routines`, { schema: RoutinesResponse, signal }),
  });
}

/** Every plan: the one in force on a day is worked out on the phone, with `planInForce()`. */
export function trainingPlansQuery(profileId: string) {
  return queryOptions({
    queryKey: keys.trainingPlans(profileId),
    queryFn: ({ signal }) =>
      api(`${base(profileId)}/training-plans`, { schema: TrainingPlansResponse, signal }),
  });
}

/** The workouts of a range of days, at most `LIMITS.workoutRangeDays`. */
export function workoutsQuery(profileId: string, from: LocalDate, to: LocalDate) {
  return queryOptions({
    queryKey: keys.workouts(profileId, from, to),
    queryFn: ({ signal }) =>
      api(
        `${base(profileId)}/workouts?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`,
        { schema: WorkoutsResponse, signal },
      ),
  });
}

/** The phone's seven days of workouts, to `today`. */
export function recentWorkoutsQuery(profileId: string, today: LocalDate) {
  return workoutsQuery(profileId, addDays(today, -(KEPT_WORKOUT_DAYS - 1)), today);
}

/**
 * The exercises a routine names, each once, in order: the references one
 * `lastSets` request asks for, at most `LIMITS.lastSetsExercises`.
 */
export function routineRefs(routine: Pick<Routine, "items">): string[] {
  return [...new Set(routine.items.map((item) => item.exerciseRef))].slice(
    0,
    LIMITS.lastSetsExercises,
  );
}

/** The last finished workouts and bests of some exercises: "Last time", suggestions and records. */
export function lastSetsQuery(profileId: string, refs: readonly string[]) {
  const list = refs.join(",");
  return queryOptions({
    queryKey: keys.lastSets(profileId, list),
    queryFn: ({ signal }) =>
      api(`${base(profileId)}/exercise-history?refs=${encodeURIComponent(list)}`, {
        schema: LastSetsResponse,
        signal,
      }),
  });
}

/** An exercise's records, worked out by the server when read (§47). */
export function useExerciseRecords(profileId: string, ref: string) {
  return useQuery({
    queryKey: keys.exerciseRecords(profileId, ref),
    queryFn: ({ signal }) =>
      api(`${base(profileId)}/exercise-history/${encodeURIComponent(ref)}/records`, {
        schema: ExerciseRecordsResponse,
        signal,
      }),
  });
}

/** An exercise's latest workouts, its first page (§41.2). */
export function useExerciseHistory(profileId: string, ref: string) {
  return useQuery({
    queryKey: keys.exerciseHistory(profileId, ref),
    queryFn: ({ signal }) =>
      api(`${base(profileId)}/exercise-history/${encodeURIComponent(ref)}`, {
        schema: ExerciseHistoryResponse,
        signal,
      }),
  });
}

/**
 * Asks for everything a workout needs with no connection, so that the phone
 * keeps it: what Training does when it is opened with one (feature spec
 * §42, §53.1). A failure leaves what was kept before.
 */
export async function keepTrainingOnPhone(
  queryClient: QueryClient,
  profileId: string,
  today: LocalDate,
): Promise<void> {
  const [, , , routines] = await Promise.allSettled([
    queryClient.fetchQuery(catalogQuery(profileId)),
    queryClient.fetchQuery(exercisesQuery(profileId)),
    queryClient.fetchQuery(exerciseSettingsQuery(profileId)),
    queryClient.fetchQuery(routinesQuery(profileId)),
    queryClient.fetchQuery(trainingPlansQuery(profileId)),
    queryClient.fetchQuery(recentWorkoutsQuery(profileId, today)),
  ]);
  if (routines.status !== "fulfilled") return;
  await Promise.allSettled(
    routines.value.routines
      .map(routineRefs)
      .filter((refs) => refs.length > 0)
      .map((refs) => queryClient.fetchQuery(lastSetsQuery(profileId, refs))),
  );
}

/**
 * Whether the phone holds enough to start a workout with no connection: the
 * library and the member's routines (feature spec §42: "a phone that has never
 * opened Training with a connection cannot start a workout without one").
 * The member's units come with the settings, which Today already keeps.
 */
export function trainingOnPhone(queryClient: QueryClient, profileId: string): boolean {
  return (
    queryClient.getQueryData(keys.catalog(profileId)) !== undefined &&
    queryClient.getQueryData(keys.exercises(profileId)) !== undefined &&
    queryClient.getQueryData(keys.routines(profileId)) !== undefined
  );
}

// ---------------------------------------------------------------------------
// The library, routines and plans on real data (T3.13): the hooks the pages
// read, and every write they send. Each path names the signed-in member's
// own profile, and each key begins with their ID.

export function useCatalog(profileId: string) {
  return useQuery(catalogQuery(profileId));
}

export function useExercises(profileId: string) {
  return useQuery(exercisesQuery(profileId));
}

export function useExerciseSettings(profileId: string) {
  return useQuery(exerciseSettingsQuery(profileId));
}

export function useRoutines(profileId: string) {
  return useQuery(routinesQuery(profileId));
}

export function useTrainingPlans(profileId: string) {
  return useQuery(trainingPlansQuery(profileId));
}

export function useRecentWorkouts(profileId: string, today: LocalDate) {
  return useQuery(recentWorkoutsQuery(profileId, today));
}

/** Asks for something that may no longer be there: null when the server says it is not (404). */
async function orGone<T>(request: Promise<T>): Promise<T | null> {
  try {
    return await request;
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
}

/** A catalog exercise whole, with its pictures' credits; null when the catalog has no such one. */
export function useCatalogExercise(profileId: string, id: string, enabled = true) {
  return useQuery({
    enabled,
    queryKey: keys.catalogExercise(profileId, id),
    queryFn: ({ signal }) =>
      orGone(
        api(`${base(profileId)}/catalog/exercises/${encodeURIComponent(id)}`, {
          schema: CatalogExerciseResponse,
          signal,
        }),
      ),
    // The catalog changes only when an import is run.
    staleTime: 60 * 60 * 1000,
  });
}

/** A member's own exercise or a household one; null when it is gone or not theirs to see. */
export function useOwnExercise(profileId: string, id: string, enabled = true) {
  return useQuery({
    enabled,
    queryKey: keys.exercise(profileId, id),
    queryFn: ({ signal }) =>
      orGone(
        api(`${base(profileId)}/exercises/${encodeURIComponent(id)}`, {
          schema: ExerciseResponse,
          signal,
        }),
      ),
  });
}

/** A stored picture's address: served by the API to a signed-in member, never kept by the service worker. */
export function catalogImageUrl(profileId: string, imageId: string): string {
  return `/api/v1${base(profileId)}/catalog/images/${encodeURIComponent(imageId)}`;
}

export function createExercise(profileId: string, body: CreateExerciseRequest) {
  return api(`${base(profileId)}/exercises`, { method: "POST", body, schema: ExerciseResponse });
}

export function updateExercise(profileId: string, id: string, body: UpdateExerciseRequest) {
  return api(`${base(profileId)}/exercises/${encodeURIComponent(id)}`, {
    method: "PUT",
    body,
    schema: ExerciseResponse,
  });
}

/** "Delete" on the member's own exercise: the server archives it. */
export function archiveExercise(profileId: string, id: string) {
  return api(`${base(profileId)}/exercises/${encodeURIComponent(id)}`, { method: "DELETE" });
}

export function putExerciseSettings(
  profileId: string,
  ref: string,
  body: PutExerciseSettingsRequest,
) {
  return api(`${base(profileId)}/exercise-settings/${encodeURIComponent(ref)}`, {
    method: "PUT",
    body,
    schema: ExerciseSettingsResponse,
  });
}

export function createRoutine(profileId: string, body: CreateRoutineRequest) {
  return api(`${base(profileId)}/routines`, { method: "POST", body, schema: RoutineResponse });
}

export function updateRoutine(profileId: string, id: string, body: UpdateRoutineRequest) {
  return api(`${base(profileId)}/routines/${encodeURIComponent(id)}`, {
    method: "PUT",
    body,
    schema: RoutineResponse,
  });
}

export function deleteRoutine(profileId: string, id: string) {
  return api(`${base(profileId)}/routines/${encodeURIComponent(id)}`, { method: "DELETE" });
}

export function createPlan(profileId: string, body: CreatePlanRequest) {
  return api(`${base(profileId)}/training-plans`, {
    method: "POST",
    body,
    schema: TrainingPlanResponse,
  });
}

export function updatePlan(profileId: string, id: string, body: UpdatePlanRequest) {
  return api(`${base(profileId)}/training-plans/${encodeURIComponent(id)}`, {
    method: "PUT",
    body,
    schema: TrainingPlanResponse,
  });
}

export function deletePlan(profileId: string, id: string) {
  return api(`${base(profileId)}/training-plans/${encodeURIComponent(id)}`, { method: "DELETE" });
}

/** Each source of the catalog and what it has given, for Credits. */
export function useCatalogSources(profileId: string) {
  return useQuery({
    queryKey: keys.catalogSources(profileId),
    queryFn: ({ signal }) =>
      api(`${base(profileId)}/catalog/sources`, { schema: CatalogSourcesResponse, signal }),
  });
}

/** Asked again every two seconds while an import works, as an import of a file is. */
export const CATALOG_POLL_MS = 2000;

/** The import the owner or an admin last ran, and the sources: Exercise library. */
export function useCatalogImports(profileId: string, enabled = true) {
  return useQuery({
    enabled,
    queryKey: keys.catalogImports(profileId),
    queryFn: ({ signal }) =>
      api(`${base(profileId)}/catalog/imports`, { schema: CatalogImportsResponse, signal }),
    refetchInterval: (query) =>
      query.state.data?.import?.status === "working" ? CATALOG_POLL_MS : false,
  });
}

export function startCatalogImport(profileId: string, id: string) {
  return api(`${base(profileId)}/catalog/imports`, {
    method: "POST",
    body: { id },
    schema: CatalogImportView,
  });
}

/** "Try again" on a failed import: it goes on from the stage that failed. */
export function retryCatalogImport(profileId: string, id: string) {
  return api(`${base(profileId)}/catalog/imports/${encodeURIComponent(id)}/retry`, {
    method: "POST",
    schema: CatalogImportView,
  });
}

/** Stops an import, as every job is stopped. */
export function cancelCatalogImport(profileId: string, id: string) {
  return api(`${base(profileId)}/jobs/${encodeURIComponent(id)}/cancel`, { method: "POST" });
}

/** One workout as the server holds it, deleted rows too (T3.14): a past one opened, or one from another device. */
export function workoutQuery(profileId: string, id: string) {
  return queryOptions({
    // Under "workouts", so a sent workout asks for it again (`workoutSender.ts`).
    queryKey: [profileId, "workouts", "one", id] as const,
    queryFn: ({ signal }) =>
      api(`${base(profileId)}/workouts/${encodeURIComponent(id)}`, {
        schema: WorkoutResponse,
        signal,
      }),
  });
}

/** A workout the phone was given in a list of days, while the server is not reached (§53.1). */
export function workoutFromLists(
  queryClient: QueryClient,
  profileId: string,
  id: string,
): Workout | undefined {
  for (const query of queryClient.getQueryCache().findAll({ queryKey: [profileId, "workouts"] })) {
    const data = query.state.data as { workouts?: Workout[] } | undefined;
    const found = data?.workouts?.find((w) => w.workout.id === id);
    if (found) return found;
  }
  return undefined;
}
