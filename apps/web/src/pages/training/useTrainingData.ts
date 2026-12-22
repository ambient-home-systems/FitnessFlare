import { DEFAULT_SETTINGS, type LocalDate } from "@fitnessflare/schema";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useMemo } from "react";
import { refreshAfterWrite } from "../../api/queries";
import { useSettings } from "../../api/today";
import {
  useCatalog,
  useExerciseSettings,
  useExercises,
  useRecentWorkouts,
  useRoutines,
  useTrainingPlans,
} from "../../api/training";
import { libraryItems, settingsByRef, trainingUnitsOf } from "./fromServer";
import type { ExerciseListItem } from "./types";

/**
 * What most of Training's pages read (T3.13): the member's settings and
 * units, the catalog's short form, their own exercises and the household's,
 * their settings for each exercise, routines, plans and the last seven days
 * of workouts. Every one is kept on the phone (T3.8), so the pages draw with
 * no connection what was read with one.
 */
export function useTrainingData(profileId: string, today: LocalDate) {
  const settings = useSettings(profileId);
  const catalog = useCatalog(profileId);
  const exercises = useExercises(profileId);
  const exerciseSettings = useExerciseSettings(profileId);
  const routines = useRoutines(profileId);
  const plans = useTrainingPlans(profileId);
  const workouts = useRecentWorkouts(profileId, today);

  const units = trainingUnitsOf(settings.data?.settings ?? DEFAULT_SETTINGS);
  const byRef = useMemo(
    () => settingsByRef(exerciseSettings.data?.settings ?? []),
    [exerciseSettings.data],
  );

  /** The library's rows, or why there are none yet. A catalog not set up is an empty one. */
  const library: ExerciseListItem[] | "loading" | "failed" = useMemo(() => {
    if (!exercises.data) return exercises.isError ? "failed" : "loading";
    if (!catalog.data && !catalog.isError) return "loading";
    return libraryItems(catalog.data?.exercises ?? [], exercises.data.exercises, byRef);
  }, [catalog.data, catalog.isError, exercises.data, exercises.isError, byRef]);

  /** The exercises used most lately, newest first: the chooser lists them before anything is typed. */
  const recent = useMemo(() => {
    const list = [...(workouts.data?.workouts ?? [])]
      .filter((w) => w.workout.deletedAt === null)
      .sort((a, b) => (a.workout.startedAt < b.workout.startedAt ? 1 : -1));
    const refs: string[] = [];
    for (const workout of list) {
      for (const exercise of workout.exercises) {
        if (exercise.deletedAt === null && !refs.includes(exercise.exerciseRef)) {
          refs.push(exercise.exerciseRef);
        }
      }
    }
    return refs;
  }, [workouts.data]);

  return {
    settings,
    units,
    catalog,
    exercises,
    exerciseSettings,
    byRef,
    routines,
    plans,
    workouts,
    library,
    recent,
    // The catalog is set up once any of it has been brought in; unknown is not "not set up".
    catalogSetUp: catalog.data ? catalog.data.exercises.length > 0 : true,
  };
}

/** After a change: everything of the member's again, but an online search. */
export function useTrainingRefresh(profileId: string) {
  const queryClient = useQueryClient();
  return useCallback(
    () => refreshAfterWrite(queryClient, profileId, (key) => key[1] !== "providerSearch"),
    [queryClient, profileId],
  );
}
