import { ProgramKey, programOf, SessionKey, sessionPlace, TestKind } from "@fitnessflare/schema";
import { Navigate, useParams, useSearch } from "@tanstack/react-router";
import {
  ActivityEditorPage,
  ActivityPage,
  AddActivityPage,
  ReviewPage,
} from "./activities/ActivityPages";
import {
  MapSettingsPage,
  ShoeEditorPage,
  ShoePage,
  ShoesPage,
  WeatherSettingsPage,
  ZonesPage,
} from "./activities/SettingsPages";
import { forSessionOf } from "./links";
import { PlanEditorPage, PlanPage } from "./PlanPages";
import { ProgramPage, ProgramsPage, SessionPage } from "./programs/ProgramPages";
import { RoutineEditorPage, RoutinePage, RoutinesPage } from "./RoutinePages";
import { CreditsPage, ExerciseSourcesPage } from "./SourcesPages";
import { TimersPage } from "./TimerPages";
import {
  ExerciseEditorPage,
  ExerciseLibraryPage,
  ExercisePage,
  TrainingPlacePage,
  TrainingSettingsPage,
} from "./TrainingPages";
import { TestPage, TestsPage } from "./tests/TestPages";
import { WorkoutPage } from "./workout/WorkoutPage";
import { StartPage, WaitingPage, WorkoutHistoryPage } from "./workout/WorkoutPages";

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

/** Timers (T3.15): the kinds, one set up, or the timer kept on the phone. */
export function TimersRoute() {
  const { kind } = useSearch({ from: "/training/timers" });
  return <TimersPage kind={kind} />;
}

// A workout, history and the waiting list (T3.14).

export function WorkoutRoute() {
  const { workoutId } = useParams({ from: "/training/workout/$workoutId" });
  const { from, added, guide } = useSearch({ from: "/training/workout/$workoutId" });
  return (
    <WorkoutPage
      key={workoutId}
      id={workoutId}
      from={from}
      added={added === "1"}
      guide={guide === "1"}
    />
  );
}

export function StartRoute() {
  const { from, routine } = useSearch({ from: "/training/start" });
  return <StartPage key={routine ?? "sheet"} from={from ?? "training"} routine={routine} />;
}

export const WorkoutHistoryRoute = WorkoutHistoryPage;
export const WaitingRoute = WaitingPage;

export const ExerciseSourcesRoute = ExerciseSourcesPage;
export const CreditsRoute = CreditsPage;

// Activities, shoes, zones and the map (T3.24).

export function AddActivityRoute() {
  const search = useSearch({ from: "/training/activities/new" });
  const forSession = forSessionOf(search);
  return (
    <AddActivityPage
      key={search.typed ?? "sheet"}
      from={search.from ?? "history"}
      typed={search.typed === "1"}
      forSession={search.typed === "1" ? forSession : null}
    />
  );
}

export function ReviewRoute() {
  const { fileId } = useParams({ from: "/training/activities/review/$fileId" });
  return <ReviewPage key={fileId} fileId={fileId} />;
}

export function ActivityRoute() {
  const { activityId } = useParams({ from: "/training/activities/$activityId" });
  return <ActivityPage key={activityId} id={activityId} />;
}

export function EditActivityRoute() {
  const { activityId } = useParams({ from: "/training/activities/$activityId/edit" });
  return <ActivityEditorPage key={activityId} id={activityId} />;
}

export const ZonesRoute = ZonesPage;
export const ShoesRoute = ShoesPage;

export function NewShoeRoute() {
  return <ShoeEditorPage id={null} />;
}

export function ShoeRoute() {
  const { shoeId } = useParams({ from: "/training/shoes/$shoeId" });
  return <ShoePage key={shoeId} id={shoeId} />;
}

export function EditShoeRoute() {
  const { shoeId } = useParams({ from: "/training/shoes/$shoeId/edit" });
  return <ShoeEditorPage key={shoeId} id={shoeId} />;
}

export const MapSettingsRoute = MapSettingsPage;
export const WeatherSettingsRoute = WeatherSettingsPage;

// Fitness tests (T3.25).

export const TestsRoute = TestsPage;

export function TestRoute() {
  const { kind } = useParams({ from: "/training/tests/$kind" });
  const { exercise } = useSearch({ from: "/training/tests/$kind" });
  const parsed = TestKind.safeParse(kind);
  if (!parsed.success) return <Navigate to="/training/tests" replace />;
  return <TestPage key={`${kind}:${exercise ?? ""}`} kind={parsed.data} exercise={exercise} />;
}

// Run programs (T3.25).

export const ProgramsRoute = ProgramsPage;

export function ProgramRoute() {
  const { programKey } = useParams({ from: "/training/programs/$programKey" });
  const parsed = ProgramKey.safeParse(programKey);
  if (!parsed.success) return <Navigate to="/training/programs" replace />;
  return <ProgramPage key={parsed.data} programKey={parsed.data} />;
}

export function ProgramSessionRoute() {
  const { programKey, session } = useParams({
    from: "/training/programs/$programKey/session/$session",
  });
  const { timer } = useSearch({ from: "/training/programs/$programKey/session/$session" });
  const key = ProgramKey.safeParse(programKey);
  const sessionKey = SessionKey.safeParse(session);
  if (!key.success) return <Navigate to="/training/programs" replace />;
  if (!sessionKey.success || sessionPlace(programOf(key.data), sessionKey.data) === null) {
    return (
      <Navigate to="/training/programs/$programKey" params={{ programKey: key.data }} replace />
    );
  }
  return (
    <SessionPage
      key={`${key.data} ${sessionKey.data}`}
      programKey={key.data}
      session={sessionKey.data}
      timer={timer === "1"}
    />
  );
}
