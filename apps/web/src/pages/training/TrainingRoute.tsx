import { useParams, useSearch } from "@tanstack/react-router";
import { PlanEditorPage, PlanPage } from "./PlanPages";
import { RoutineEditorPage, RoutinePage, RoutinesPage } from "./RoutinePages";
import { CreditsPage, ExerciseSourcesPage } from "./SourcesPages";
import {
  ExerciseEditorPage,
  ExerciseLibraryPage,
  ExercisePage,
  NotYetPage,
  TrainingPlacePage,
  TrainingSettingsPage,
} from "./TrainingPages";

// The routes' components (T3.13): each reads what the route has already checked.

export const TrainingRoute = TrainingPlacePage;
export const ExercisesRoute = ExerciseLibraryPage;

export function ExerciseRoute() {
  const { exerciseRef } = useParams({ from: "/training/exercises/$exerciseRef" });
  return <ExercisePage key={exerciseRef} exerciseRef={exerciseRef} />;
}

export function NewExerciseRoute() {
  const { name, copy } = useSearch({ from: "/training/exercises/new" });
  return <ExerciseEditorPage key={copy ?? "new"} mode="new" name={name} copy={copy} />;
}

export function EditExerciseRoute() {
  const { exerciseRef } = useParams({ from: "/training/exercises/$exerciseRef/edit" });
  return <ExerciseEditorPage key={exerciseRef} mode="edit" exerciseRef={exerciseRef} />;
}

export const RoutinesRoute = RoutinesPage;

export function RoutineRoute() {
  const { routineId } = useParams({ from: "/training/routines/$routineId" });
  return <RoutinePage key={routineId} id={routineId} />;
}

export function NewRoutineRoute() {
  return <RoutineEditorPage id={null} />;
}

export function EditRoutineRoute() {
  const { routineId } = useParams({ from: "/training/routines/$routineId/edit" });
  return <RoutineEditorPage key={routineId} id={routineId} />;
}

export const PlanRoute = PlanPage;
export const EditPlanRoute = PlanEditorPage;

export function TrainingSettingsRoute() {
  const { view } = useSearch({ from: "/training/settings" });
  return <TrainingSettingsPage view={view === "plates" ? "plates" : "main"} />;
}

/** A workout, history, timers and the waiting list: T3.14 and T3.15 connect them. */
export const NotYetRoute = NotYetPage;

export const ExerciseSourcesRoute = ExerciseSourcesPage;
export const CreditsRoute = CreditsPage;
