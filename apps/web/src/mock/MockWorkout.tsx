import { addDays, type LocalDate, type Muscle, startTimer } from "@fitnessflare/schema";
import { sam } from "@fitnessflare/schema/fixtures";
import { PersonStanding } from "lucide-react";
import { type ReactNode, useState } from "react";
import { TodayScreen, todayTitle } from "../pages/today/TodayScreen";
import type { AlertOffer, NoAlert } from "../pages/training/AlertParts";
import { ExerciseChooserSheet } from "../pages/training/library/ExerciseChooserSheet";
import { MuscleDiagram } from "../pages/training/MuscleDiagram";
import { STARTING_SHAPES, TimerPanel } from "../pages/training/TimerScreens";
import { ExerciseRecords } from "../pages/training/workout/ExerciseRecords";
import { GuideScreen, type GuideStep } from "../pages/training/workout/GuideScreen";
import { WorkoutHistoryScreen } from "../pages/training/workout/HistoryScreen";
import { PlatesSheet } from "../pages/training/workout/PlatesSheet";
import { type StartBlock, StartSheet } from "../pages/training/workout/StartSheet";
import { SummaryScreen } from "../pages/training/workout/SummaryScreen";
import { TrainingCard, type TrainingDay } from "../pages/training/workout/TrainingCard";
import type {
  ExerciseView,
  RestView,
  WorkoutSummary,
  WorkoutView,
} from "../pages/training/workout/types";
import { WaitingScreen } from "../pages/training/workout/WaitingScreen";
import {
  type WorkoutActions,
  WorkoutScreen,
  type WorkoutSheet,
} from "../pages/training/workout/WorkoutScreen";
import { AppShell } from "../shell/AppShell";
import { strings } from "../strings";
import { workoutMockNotes } from "../strings/mockWorkout";
import type { Target } from "../ui/AppLink";
import { me, shellLinks } from "./data";
import { NOTHING, TODAY_ACTIONS, TRENDS, todayLinks, useScene } from "./MockCheckIn";
import { MockControls } from "./MockControls";
import type { MockScreen, SceneOf } from "./scenes";
import { MOCK_DAYS } from "./today";
import { LIBRARY, RECENT } from "./training";
import {
  addedWorkout,
  BAR,
  BARS,
  EXERCISE_HISTORY,
  FINISHED,
  finishedWorkout,
  HISTORY,
  KG_UNITS,
  lb,
  MOCK_NOW,
  MOCK_TODAY,
  MOCK_ZONE,
  PLANK_STEPS,
  PLANNED_ROUTINE,
  PLATES,
  ROUTINES,
  SQUAT_STEPS,
  STARTED,
  SUMMARIES,
  suggestionWorkout,
  UNITS,
  WORKOUTS,
  waitingList,
  warmUpWorkout,
} from "./workout";

/*
 * T3.10's mock screens: a workout (feature spec §43 to §47), the rest timer
 * (§44), suggestions (§45), warm-ups and plates (§46), finishing (§43.7),
 * the guide (§52), history (§48), an exercise's records (§47), Training on
 * Today and the start sheet (§40, §42), and logging with no connection
 * (§53). The clock is the mock's fixed now: 12:40 on Monday 30 November.
 */

const w = strings.workout;

const TODAY_PATH = "/mock/training/today";
const START_PATH = "/mock/training/start";
const WORKOUT_PATH = "/mock/training/workout";
const REST_PATH = "/mock/training/workout/rest";
const SUGGESTIONS_PATH = "/mock/training/workout/suggestions";
const PLATES_PATH = "/mock/training/workout/plates";
const FINISH_PATH = "/mock/training/workout/finish";
const SYNC_PATH = "/mock/training/workout/sync";
const GUIDE_PATH = "/mock/training/guide";
const HISTORY_PATH = "/mock/training/history";
const RECORDS_PATH = "/mock/training/exercise-records";
const WAITING_PATH = "/mock/training/waiting";

const TRAINING_BACK = { label: w.today.place, target: { to: "/mock/training" } };
const HISTORY_BACK = { label: w.history.title, target: { to: HISTORY_PATH } };

/** A moment this many seconds after the mock's now. */
const fromNow = (seconds: number) => new Date(Date.parse(MOCK_NOW) + seconds * 1000).toISOString();

/** A training screen in the shell: under More in the placement the owner chose, with a back link. */
function Frame({
  scene,
  title,
  back = TRAINING_BACK,
  offline = false,
  signInAgain = false,
  children,
}: {
  scene: string;
  title: string;
  back?: { label: string; target: Target };
  offline?: boolean;
  signInAgain?: boolean;
  children: ReactNode;
}) {
  return (
    <AppShell
      key={scene}
      place="more"
      title={title}
      back={back}
      me={{ name: me.member.displayName }}
      links={{ ...shellLinks({}), today: { to: TODAY_PATH } }}
      trends={TRENDS}
      offline={offline}
      offlineMessage={w.offlineBand}
      signInAgain={signInAgain ? "/mock/sign-in" : undefined}
    >
      {children}
    </AppShell>
  );
}

/** Every press of the workout screen, each doing nothing but closing what is open. */
function workoutActions(close: () => void, extra: Partial<WorkoutActions> = {}): WorkoutActions {
  return {
    onSheet: (sheet) => (sheet === null ? close() : undefined),
    onTick: NOTHING,
    onStart: NOTHING,
    onAddSet: NOTHING,
    onAddExercise: NOTHING,
    onFinish: NOTHING,
    onFinishWithout: close,
    onDiscard: close,
    onWarmUps: NOTHING,
    onPlates: NOTHING,
    onGuide: NOTHING,
    onRestLess: NOTHING,
    onRestMore: NOTHING,
    onRestSkip: NOTHING,
    onUndo: close,
    onPutBack: NOTHING,
    onLetGo: NOTHING,
    onEdit: NOTHING,
    onDoneEditing: NOTHING,
    onAgain: NOTHING,
    onSaveRoutine: NOTHING,
    onDelete: NOTHING,
    onField: NOTHING,
    onSign: NOTHING,
    onRename: close,
    onNote: close,
    onRest: close,
    onSuperset: close,
    onLeaveSuperset: close,
    onMove: close,
    onReplace: () => (extra.onAddExercise ?? NOTHING)(),
    onRemoveExercise: close,
    onSetKind: close,
    onRemoveSet: close,
    onTimes: NOTHING,
    ...extra,
  };
}

/** The workout screen in its frame, with its mock controls under it. */
function Workout<S extends MockScreen>({
  screen,
  scene,
  path,
  workout,
  mode = "live",
  units = UNITS,
  effortOn = false,
  rest = null,
  sound = true,
  next = null,
  sheet = null,
  undo = null,
  offline = false,
  signInAgain = false,
  timer,
  editDay,
  back,
  actions,
  extra,
  restAlert,
}: {
  screen: S;
  scene: SceneOf<S>;
  path: string;
  workout: WorkoutView;
  mode?: "live" | "record" | "edit";
  units?: typeof UNITS;
  effortOn?: boolean;
  rest?: RestView | null;
  sound?: boolean;
  next?: string | null;
  sheet?: WorkoutSheet | null;
  undo?: string | null;
  offline?: boolean;
  signInAgain?: boolean;
  timer?: ReactNode;
  editDay?: boolean;
  back?: { label: string; target: Target };
  actions: WorkoutActions;
  extra?: ReactNode;
  restAlert?: { offer?: AlertOffer; noAlert?: NoAlert };
}) {
  return (
    <Frame
      scene={scene}
      title={workout.name}
      back={back}
      offline={offline}
      signInAgain={signInAgain}
    >
      <WorkoutScreen
        workout={workout}
        mode={mode}
        units={units}
        now={MOCK_NOW}
        timeZone={MOCK_ZONE}
        effortOn={effortOn}
        rest={rest}
        restAlert={restAlert}
        sound={sound}
        next={next}
        sheet={sheet}
        undo={undo}
        offline={offline}
        routineTimer={workout.routineName ? workoutMockNotes.timerName : undefined}
        timer={timer}
        editDay={editDay}
        actions={actions}
      />
      {extra}
      <MockControls screen={screen} scene={scene} path={path} />
    </Frame>
  );
}

/** The id of a set: the exercise's, and its place. */
function setId(workout: WorkoutView, exerciseId: string, index: number): string {
  return workout.exercises.find((e) => e.id === exerciseId)?.sets[index]?.id ?? "";
}

// A workout (§43).

export function MockWorkout() {
  const { scene, go } = useScene("workout", WORKOUT_PATH);
  const [choosing, setChoosing] = useState(false);
  const actions = workoutActions(() => go("part-way"), {
    onAddExercise: () => setChoosing(true),
    onSheet: (sheet) => {
      if (sheet === null) go("part-way");
      else if (sheet.kind === "menu") go("menu");
      else if (sheet.kind === "card") go("card-menu");
      else if (sheet.kind === "set") go("set-menu");
    },
    onTick: () => go("part-way"),
    onFinish: () => go("part-way"),
  });

  const workout = (() => {
    switch (scene) {
      case "empty":
        return WORKOUTS.empty();
      case "from-routine":
        return WORKOUTS.fromRoutine();
      case "kinds":
        return WORKOUTS.kinds();
      case "recordings":
        return WORKOUTS.recordings();
      case "weighted":
        return WORKOUTS.weighted();
      case "superset":
        return WORKOUTS.superset();
      case "records":
        return WORKOUTS.records();
      case "fifteen":
        return WORKOUTS.fifteen();
      case "no-last":
        return WORKOUTS.noLast();
      case "missing":
        return WORKOUTS.missing();
      case "effort":
        return WORKOUTS.effort();
      case "replaced":
        return WORKOUTS.replaced();
      case "notes":
      case "note":
        return WORKOUTS.notes();
      case "retired":
        return WORKOUTS.retired();
      case "caps":
        return WORKOUTS.caps();
      default:
        return WORKOUTS.partWay();
    }
  })();

  const sheet = ((): WorkoutSheet | null => {
    switch (scene) {
      case "menu":
        return { kind: "menu" };
      case "card-menu":
        return { kind: "card", exerciseId: "squat" };
      case "set-menu":
        return { kind: "set", setId: setId(workout, "bench", 1) };
      case "superset-choose":
        return { kind: "superset", exerciseId: "bench" };
      case "rest":
        return { kind: "rest", exerciseId: "bench" };
      case "note":
        return { kind: "note", exerciseId: "squat" };
      case "still-going":
        return { kind: "stillGoing", lastChange: workoutMockNotes.lastChange };
      case "discard":
        return { kind: "discard" };
      default:
        return null;
    }
  })();

  const next =
    scene === "superset"
      ? setId(workout, "pull-up", 1)
      : scene === "kinds"
        ? setId(workout, "squat", 4)
        : scene === "from-routine"
          ? setId(workout, "squat", 0)
          : [
                "part-way",
                "routine-timer",
                "menu",
                "card-menu",
                "set-menu",
                "rest",
                "superset-choose",
              ].includes(scene)
            ? setId(workout, "bench", 1)
            : null;

  return (
    <Workout
      screen="workout"
      scene={scene}
      path={WORKOUT_PATH}
      workout={workout}
      effortOn={scene === "effort"}
      next={next}
      sheet={sheet}
      undo={scene === "removed" ? w.history.removed : null}
      offline={scene === "offline"}
      timer={scene === "routine-timer" ? routineTimerPanel() : undefined}
      actions={actions}
      extra={
        choosing ? (
          <ExerciseChooserSheet
            exercises={LIBRARY}
            recent={RECENT}
            onAdd={() => setChoosing(false)}
            onClose={() => setChoosing(false)}
          />
        ) : null
      }
    />
  );
}

// The rest timer (§44).

export function MockWorkoutRest() {
  const { scene, go } = useScene("workoutRest", REST_PATH);
  const rest = ((): RestView | null => {
    switch (scene) {
      case "added":
        return { endsAt: fromNow(114) };
      case "zero":
        return { endsAt: fromNow(0) };
      case "over":
        return { endsAt: fromNow(-62) };
      case "locked-before":
        return { endsAt: fromNow(40) };
      case "locked-after":
        return { endsAt: fromNow(-95), endedUnseen: true };
      case "turned-off":
        return null;
      default:
        return { endsAt: fromNow(84) };
    }
  })();
  const workout = WORKOUTS.partWay();
  return (
    <Workout
      screen="workoutRest"
      scene={scene}
      path={REST_PATH}
      workout={workout}
      rest={rest}
      sound={scene !== "silent"}
      next={setId(workout, "bench", 1)}
      actions={workoutActions(() => go("running"), {
        onRestMore: () => go("added"),
        onRestSkip: () => go("turned-off"),
      })}
    />
  );
}

/**
 * The rest band with alerts on a locked phone (T3.33), for the alerts mock:
 * the first rest with the one-time offer, or a rest with no alert.
 */
export function AlertRestScene({
  scene,
  path,
  restAlert,
  onDone,
}: {
  scene: SceneOf<"lockedAlerts">;
  path: string;
  restAlert: { offer?: AlertOffer; noAlert?: NoAlert };
  onDone: () => void;
}) {
  const workout = WORKOUTS.partWay();
  return (
    <Workout
      screen="lockedAlerts"
      scene={scene}
      path={path}
      workout={workout}
      rest={{ endsAt: fromNow(84) }}
      restAlert={restAlert}
      next={setId(workout, "bench", 1)}
      actions={workoutActions(onDone)}
    />
  );
}

// Suggestions (§45).

export function MockWorkoutSuggestions() {
  const { scene, go } = useScene("workoutSuggestions", SUGGESTIONS_PATH);
  const workout = suggestionWorkout();
  if (scene === "past-day") {
    return (
      <Workout
        screen="workoutSuggestions"
        scene={scene}
        path={SUGGESTIONS_PATH}
        workout={{ ...addedWorkout(), endedAt: null }}
        mode="edit"
        editDay
        back={HISTORY_BACK}
        actions={workoutActions(() => go("all"))}
      />
    );
  }
  return (
    <Workout
      screen="workoutSuggestions"
      scene={scene}
      path={SUGGESTIONS_PATH}
      workout={workout}
      units={scene === "kilograms" ? KG_UNITS : UNITS}
      actions={workoutActions(() => go("all"))}
    />
  );
}

// Warm-ups and plates (§46).

export function MockWorkoutPlates() {
  const { scene, go } = useScene("workoutPlates", PLATES_PATH);
  const close = () => go("exact");
  if (scene.startsWith("warm-ups")) {
    const state =
      scene === "warm-ups-added"
        ? "added"
        : scene === "warm-ups-replaced"
          ? "replaced"
          : scene === "warm-ups-merged"
            ? "merged"
            : scene === "warm-ups-bodyweight"
              ? "bodyweight"
              : "offered";
    const workout = warmUpWorkout(state);
    const menuOpen = state === "offered" || state === "bodyweight";
    return (
      <Workout
        screen="workoutPlates"
        scene={scene}
        path={PLATES_PATH}
        workout={workout}
        sheet={menuOpen ? { kind: "card", exerciseId: workout.exercises[0]?.id ?? "" } : null}
        actions={workoutActions(() => go("warm-ups-added"), {
          onWarmUps: () => go("warm-ups-added"),
          onPlates: () => go("exact"),
        })}
      />
    );
  }
  const targetLb =
    scene === "under" ? 182 : scene === "over" ? 183 : scene === "lighter" ? 35 : 225;
  const plateUnit = scene === "plate-unit" ? "kg" : "lb";
  const stock =
    scene === "plate-unit" ? [20, 15, 10, 5, 2.5, 1.25].map((kg) => ({ kg, pairs: null })) : PLATES;
  const barKg = scene === "other-bar" ? lb(35) : scene === "plate-unit" ? 20 : BAR;
  return (
    <Workout
      screen="workoutPlates"
      scene={scene}
      path={PLATES_PATH}
      workout={WORKOUTS.partWay()}
      actions={workoutActions(close)}
      extra={
        <PlatesSheet
          targetKg={lb(targetLb)}
          barKg={barKg}
          bars={scene === "plate-unit" ? [20, 15, 10] : BARS}
          stock={stock}
          plateUnit={plateUnit}
          units={UNITS}
          setUp={scene !== "not-set-up"}
          settings={{ to: "/mock/training/settings" }}
          onUse={close}
          onBar={() => go("other-bar")}
          onClose={close}
        />
      }
    />
  );
}

// Finishing (§43.7).

export function MockWorkoutFinish() {
  const { scene, go } = useScene("workoutFinish", FINISH_PATH);
  if (scene === "sets-left" || scene === "nothing") {
    return (
      <Workout
        screen="workoutFinish"
        scene={scene}
        path={FINISH_PATH}
        workout={scene === "nothing" ? WORKOUTS.fromRoutine() : WORKOUTS.partWay()}
        sheet={{ kind: scene === "nothing" ? "finishNothing" : "finishLeft" }}
        actions={workoutActions(() => go("sets-left"), {
          onFinishWithout: () => go("summary"),
        })}
      />
    );
  }
  const summary =
    scene === "summary-records"
      ? SUMMARIES.records
      : scene === "update-routine" || scene === "update-offline"
        ? SUMMARIES.routine
        : SUMMARIES.plain;
  const offline = scene === "update-offline";
  return (
    <Frame scene={scene} title={w.summary.title} offline={offline}>
      <SummaryScreen
        summary={summary}
        routineName="Upper and lower"
        units={UNITS}
        offline={offline}
        onUpdateRoutine={NOTHING}
        onDone={() => go("summary")}
      />
      <MockControls screen="workoutFinish" scene={scene} path={FINISH_PATH} />
    </Frame>
  );
}

// No connection (§53).

export function MockWorkoutSync() {
  const { scene, go } = useScene("workoutSync", SYNC_PATH);
  const finished = scene === "kept-finished" || scene.startsWith("refused");
  const base = finished ? finishedWorkout() : WORKOUTS.partWay();
  const sync: WorkoutView["sync"] =
    scene === "sending"
      ? { kind: "sending" }
      : scene === "sign-in"
        ? { kind: "signIn" }
        : scene === "refused-big"
          ? { kind: "refused", reason: "too_big" }
          : scene === "refused-day"
            ? { kind: "refused", reason: "bad_day" }
            : scene === "changed" || scene === "deleted"
              ? { kind: "sent" }
              : { kind: "kept" };
  const workout: WorkoutView = {
    ...base,
    sync,
    changedElsewhere: scene === "changed",
    deletedElsewhere: scene === "deleted",
  };
  return (
    <Workout
      screen="workoutSync"
      scene={scene}
      path={SYNC_PATH}
      workout={workout}
      mode={finished ? "record" : "live"}
      next={finished ? null : setId(workout, "bench", 1)}
      offline={scene === "kept-open" || scene === "kept-finished"}
      signInAgain={scene === "sign-in"}
      back={finished ? HISTORY_BACK : undefined}
      actions={workoutActions(() => go("kept-open"), {
        onPutBack: () => go("kept-open"),
        onLetGo: () => go("kept-open"),
      })}
    />
  );
}

// Guide me (§52).

/** A stand-in for an exercise's picture: the real ones come from the library's sources (T3.13). */
function MockPicture({ name }: { name: string }) {
  return (
    <div
      role="img"
      aria-label={workoutMockNotes.picture(name)}
      className="grid aspect-[4/3] place-items-center bg-surface-sunk text-ink-secondary"
    >
      <PersonStanding aria-hidden="true" size={72} strokeWidth={1.5} />
      <span className="text-footnote">{workoutMockNotes.pictureNote}</span>
    </div>
  );
}

/** A stand-in for the muscle diagram, which T3.9 draws. */
/** The muscle diagram (T3.9), drawn where an exercise has no picture. */
function MockDiagram({ primary, secondary = [] }: { primary: Muscle[]; secondary?: Muscle[] }) {
  return (
    <div className="bg-surface-sunk py-4">
      <MuscleDiagram primary={primary} secondary={secondary} />
    </div>
  );
}

export function MockGuide() {
  const { scene, go } = useScene("guide", GUIDE_PATH);
  const workout = WORKOUTS.recordings(scene === "counting");
  const squat = WORKOUTS.kinds().exercises[0] as ExerciseView;
  const plank = workout.exercises.find((e) => e.id === "plank") as ExerciseView;
  const superset = WORKOUTS.superset();
  const bench = WORKOUTS.partWay().exercises.find((e) => e.id === "bench") as ExerciseView;

  const step = ((): GuideStep => {
    switch (scene) {
      case "rest":
        return { kind: "rest", endsAt: fromNow(84), next: w.guide.nextSet(2, 3) };
      case "last-done":
        return { kind: "done" };
      case "timed":
      case "counting":
        return {
          kind: "set",
          exercise: plank,
          set: plank.sets[1] as ExerciseView["sets"][number],
          number: 2,
          of: 2,
          visual: <MockDiagram primary={["abdominals"]} secondary={["lower_back"]} />,
          instructions: PLANK_STEPS,
          instructionsOpen: false,
        };
      case "warm-up":
        return {
          kind: "set",
          exercise: squat,
          set: { ...(squat.sets[0] as ExerciseView["sets"][number]), done: false },
          number: 0,
          of: 3,
          visual: <MockPicture name={squat.name} />,
          instructions: SQUAT_STEPS,
          instructionsOpen: false,
        };
      case "superset": {
        const pullUp = superset.exercises[1] as ExerciseView;
        return {
          kind: "set",
          exercise: pullUp,
          set: pullUp.sets[1] as ExerciseView["sets"][number],
          number: 2,
          of: 3,
          visual: <MockDiagram primary={["lats"]} secondary={["biceps", "middle_back"]} />,
          instructions: [],
          instructionsOpen: false,
          round: { letter: "A", at: 2, of: 2 },
        };
      }
      case "diagram":
        return {
          kind: "set",
          exercise: bench,
          set: bench.sets[1] as ExerciseView["sets"][number],
          number: 2,
          of: 3,
          visual: <MockDiagram primary={["chest"]} secondary={["triceps", "shoulders"]} />,
          instructions: [],
          instructionsOpen: false,
        };
      default: {
        const offline = scene === "offline";
        const set = squat.sets[4] as ExerciseView["sets"][number];
        return {
          kind: "set",
          exercise: squat,
          set: scene === "changed" ? { ...set, reps: 6 } : set,
          number: 3,
          of: 3,
          visual: offline ? (
            <MockDiagram primary={["quadriceps", "glutes"]} secondary={["hamstrings"]} />
          ) : (
            <MockPicture name={squat.name} />
          ),
          instructions: SQUAT_STEPS,
          instructionsOpen: scene === "instructions",
        };
      }
    }
  })();

  return (
    <Frame
      scene={scene}
      title={w.guide.title}
      back={{ label: w.guide.backShort, target: { to: WORKOUT_PATH } }}
      offline={scene === "offline"}
    >
      {scene === "offline" ? (
        <p className="px-1 text-footnote text-ink-secondary">{w.guide.offlinePicture}</p>
      ) : null}
      <GuideScreen
        step={step}
        units={UNITS}
        now={MOCK_NOW}
        actions={{
          onDone: () => go("rest"),
          onStart: () => go(scene === "timed" ? "counting" : "timed"),
          onSkipSet: () => go("diagram"),
          onSkipExercise: () => go("timed"),
          onBack: NOTHING,
          onMoreInstructions: () => go("instructions"),
          onRestMore: NOTHING,
          onRestSkip: () => go("found-again"),
          onFinish: NOTHING,
        }}
      />
      <MockControls screen="guide" scene={scene} path={GUIDE_PATH} />
    </Frame>
  );
}

// History (§48).

export function MockWorkoutHistory() {
  const { scene, go } = useScene("workoutHistory", HISTORY_PATH);
  if (["finished", "finished-offline", "edit", "set-removed", "delete", "add"].includes(scene)) {
    const workout = scene === "add" ? addedWorkout() : finishedWorkout();
    const editing = scene === "edit" || scene === "set-removed" || scene === "add";
    return (
      <Workout
        screen="workoutHistory"
        scene={scene}
        path={HISTORY_PATH}
        workout={workout}
        mode={editing ? "edit" : "record"}
        editDay={scene === "add"}
        sheet={scene === "delete" ? { kind: "delete" } : null}
        undo={scene === "set-removed" ? w.history.removed : null}
        offline={scene === "finished-offline"}
        back={HISTORY_BACK}
        actions={workoutActions(() => go("finished"), {
          onEdit: () => go("edit"),
          onDoneEditing: () => go("finished"),
          onDelete: () => go("full"),
        })}
      />
    );
  }
  const workouts: WorkoutSummary[] =
    scene === "empty"
      ? []
      : scene === "one"
        ? [FINISHED.lower]
        : scene === "waiting"
          ? [{ ...FINISHED.upper, sync: { kind: "kept" } }, ...HISTORY.slice(1)]
          : [FINISHED.upper, TIMED, ...HISTORY.slice(1)];
  return (
    <Frame scene={scene} title={w.history.title} offline={scene === "older-offline"}>
      <WorkoutHistoryScreen
        workouts={workouts}
        older={
          scene === "loading" ? "loading" : scene === "older-offline" ? "needsConnection" : "more"
        }
        units={UNITS}
        onAdd={() => go("add")}
        onRetry={() => go("full")}
      />
      <MockControls screen="workoutHistory" scene={scene} path={HISTORY_PATH} />
    </Frame>
  );
}

/** A timed workout logged from Timers (§51): its result in place of its sets. */
const TIMED: WorkoutSummary = {
  ...FINISHED.morning,
  id: "w-timed",
  name: "Intervals",
  durationS: 24 * 60,
  setsDone: 0,
  volumeKg: 0,
  result: { kind: "rounds", rounds: 8, reps: null },
};

// An exercise's records (§47).

export function MockExerciseRecords() {
  const { scene } = useScene("exerciseRecords", RECORDS_PATH);
  const history =
    scene === "loading"
      ? "loading"
      : scene === "error"
        ? "failed"
        : scene === "offline"
          ? "offline"
          : scene === "brzycki"
            ? {
                ...EXERCISE_HISTORY.weight,
                formula: "brzycki" as const,
                held: EXERCISE_HISTORY.weight.held.map((record) =>
                  record.kind === "one_rep" ? { ...record, value: lb(266.2) } : record,
                ),
              }
            : EXERCISE_HISTORY[
                scene as "weight" | "reps" | "added" | "assisted" | "time" | "distance" | "none"
              ];
  const name = typeof history === "object" ? history.name : EXERCISE_HISTORY.weight.name;
  return (
    <Frame scene={scene} title={name} offline={scene === "offline"}>
      <p className="px-1 text-footnote text-ink-secondary">{workoutMockNotes.recordsSlot}</p>
      <ExerciseRecords history={history} units={UNITS} />
      <MockControls screen="exerciseRecords" scene={scene} path={RECORDS_PATH} />
    </Frame>
  );
}

// Waiting to be sent (§53.3, §53.5).

export function MockWaiting() {
  const { scene, go } = useScene("waiting", WAITING_PATH);
  const workouts =
    scene === "none"
      ? []
      : scene === "twenty"
        ? waitingList(20)
        : scene === "several"
          ? [
              ...waitingList(1),
              ...waitingList(1, { kind: "signIn" }).map((x) => ({
                ...x,
                id: "w-b",
                name: "Lower body",
              })),
              ...waitingList(1, { kind: "refused", reason: "bad_day" }).map((x) => ({
                ...x,
                id: "w-c",
                name: "Push day",
              })),
            ]
          : scene === "sending"
            ? waitingList(2, { kind: "sending" })
            : waitingList(1);
  return (
    <Frame scene={scene} title={w.waiting.title} offline={scene === "offline"}>
      <WaitingScreen
        workouts={workouts}
        sending={scene === "sending"}
        offline={scene === "offline"}
        storageLine={scene === "storage"}
        discarding={scene === "discard" ? (workouts[0] ?? null) : null}
        onSend={() => go("sending")}
        onDiscard={() => go("discard")}
        onConfirmDiscard={() => go("none")}
        onCancelDiscard={() => go("one")}
      />
      <MockControls screen="waiting" scene={scene} path={WAITING_PATH} />
    </Frame>
  );
}

// Training on Today (§40) and the start sheet (§42).

const OPEN = { name: "Upper and lower", startedAt: STARTED, link: { to: WORKOUT_PATH } };

function trainingDay(scene: SceneOf<"trainingToday">): TrainingDay | null {
  const today = (fields: Partial<TrainingDay>): TrainingDay => ({
    date: MOCK_TODAY,
    today: MOCK_TODAY,
    planned: null,
    open: null,
    workouts: [],
    ...fields,
  });
  const yesterday = addDays(MOCK_TODAY, -1);
  const tomorrow = addDays(MOCK_TODAY, 1);
  switch (scene) {
    case "planned":
      return today({ planned: "Upper and lower" });
    case "open":
      return today({ open: OPEN });
    case "one":
      return today({ workouts: [FINISHED.upper] });
    case "two":
      return today({ workouts: [FINISHED.morning, FINISHED.upper] });
    case "timed":
      return today({ workouts: [TIMED] });
    case "beside":
      return today({ planned: "Upper and lower", workouts: [FINISHED.morning] });
    case "kept":
      return today({ workouts: [{ ...FINISHED.upper, sync: { kind: "kept" } }] });
    case "sending":
      return today({ workouts: [{ ...FINISHED.upper, sync: { kind: "sending" } }] });
    case "refused":
      return today({
        workouts: [{ ...FINISHED.upper, sync: { kind: "refused", reason: "too_big" } }],
      });
    case "past-with":
      return today({ date: yesterday, workouts: [FINISHED.lower] });
    case "past-without":
      return today({ date: yesterday });
    case "future-with":
      return today({ date: tomorrow, planned: "Lower body" });
    case "future-without":
      return today({ date: tomorrow });
    case "off":
      return null;
    case "off-with-workout":
      return today({ workouts: [FINISHED.upper] });
    case "failed":
      return today({ failed: true, workouts: [{ ...FINISHED.upper, sync: { kind: "kept" } }] });
    case "offline":
      return today({ planned: "Upper and lower" });
    case "no-food":
      return today({ planned: "Upper and lower", workouts: [FINISHED.morning] });
    default:
      return today({});
  }
}

/** Today with its Training card, in the shell, as the owner chose to place it. */
function TodayWithTraining({
  scene,
  day,
  date,
  offline = false,
  under18Name,
  food = true,
  onStart,
  children,
}: {
  scene: string;
  /** False for a member who does not track food (T3.12): Training in the tab bar, no food on Today. */
  food?: boolean;
  day: TrainingDay | null;
  date: LocalDate;
  offline?: boolean;
  under18Name?: string;
  onStart: () => void;
  children: ReactNode;
}) {
  const today =
    date === MOCK_TODAY ? MOCK_DAYS.midday : date < MOCK_TODAY ? MOCK_DAYS.past : MOCK_DAYS.future;
  return (
    <AppShell
      key={scene}
      place="today"
      title={todayTitle(date, MOCK_TODAY)}
      me={{ name: under18Name ?? me.member.displayName }}
      links={{ ...shellLinks({}), today: { to: TODAY_PATH } }}
      trends={TRENDS}
      training={food ? undefined : { to: "/mock/training" }}
      food={food}
      offline={offline}
    >
      <TodayScreen
        day={today}
        food={food}
        offline={offline}
        sheet={null}
        undo={null}
        links={todayLinks({ to: "/mock/goals" })}
        actions={TODAY_ACTIONS}
        training={
          day ? (
            <TrainingCard
              day={day}
              now={MOCK_NOW}
              links={{ training: { to: HISTORY_PATH } }}
              onStart={onStart}
              onAdd={NOTHING}
              onRetry={NOTHING}
            />
          ) : null
        }
      />
      {children}
    </AppShell>
  );
}

export function MockTrainingToday() {
  const { scene } = useScene("trainingToday", TODAY_PATH);
  const day = trainingDay(scene);
  return (
    <TodayWithTraining
      scene={scene}
      day={day}
      date={day?.date ?? MOCK_TODAY}
      offline={scene === "offline"}
      under18Name={scene === "another-member" ? sam.displayName : undefined}
      food={scene !== "no-food"}
      onStart={NOTHING}
    >
      <MockControls screen="trainingToday" scene={scene} path={TODAY_PATH} />
    </TodayWithTraining>
  );
}

export function MockStartWorkout() {
  const { scene, go } = useScene("startWorkout", START_PATH);
  const routines =
    scene === "none"
      ? []
      : scene === "routines"
        ? ROUTINES
        : [PLANNED_ROUTINE, ...ROUTINES.slice(1)];
  const block: StartBlock | null =
    scene === "never-online" ? "neverOnline" : scene === "twenty-waiting" ? "tooManyWaiting" : null;
  return (
    <TodayWithTraining
      scene={scene}
      day={{
        date: MOCK_TODAY,
        today: MOCK_TODAY,
        planned: scene === "planned" ? "Upper and lower" : null,
        open: scene === "open" ? OPEN : null,
        workouts: [],
      }}
      date={MOCK_TODAY}
      offline={scene === "offline" || scene === "never-online"}
      onStart={() => go("planned")}
    >
      <StartSheet
        routines={routines}
        open={scene === "open" ? OPEN.name : null}
        block={block}
        links={{ timers: { to: "/mock/training/timers" }, waiting: { to: WAITING_PATH } }}
        onStart={NOTHING}
        onEmpty={NOTHING}
        onResume={NOTHING}
        onFinishAndStart={NOTHING}
        onClose={NOTHING}
      />
      <MockControls screen="startWorkout" scene={scene} path={START_PATH} />
    </TodayWithTraining>
  );
}

// A routine's timer above its exercises (§51), drawn with T3.11's panel.

export function routineTimerPanel() {
  const now = Date.parse(MOCK_NOW);
  const record = startTimer(STARTING_SHAPES.intervals, now - 200_000, false);
  return (
    <TimerPanel record={record} now={now} onPause={NOTHING} onResume={NOTHING} onEnd={NOTHING} />
  );
}
