import { DEFAULT_MAP_CREDIT } from "@fitnessflare/schema";
import type { ReactNode } from "react";
import { useState } from "react";
import { MoreScreen } from "../pages/account/MoreScreen";
import { AddFoodScreen } from "../pages/log/AddFoodScreen";
import { filterExercises } from "../pages/training/format";
import { ExerciseChooserSheet } from "../pages/training/library/ExerciseChooserSheet";
import { ExerciseEditorScreen } from "../pages/training/library/ExerciseEditorScreen";
import { ExerciseScreen } from "../pages/training/library/ExerciseScreen";
import { type FilterKind, LibraryScreen } from "../pages/training/library/LibraryScreen";
import { CreditsScreen, SourcesScreen } from "../pages/training/more/SourcesScreens";
import { PlanEditorScreen, PlanScreen } from "../pages/training/plans/PlanScreens";
import {
  type ItemDraft,
  itemDrafts,
  type RoutineDraft,
  RoutineEditorScreen,
} from "../pages/training/routines/RoutineEditorScreen";
import { RoutineScreen, RoutinesScreen } from "../pages/training/routines/RoutineScreens";
import { TrainingScreen } from "../pages/training/TrainingScreen";
import type {
  CatalogImport,
  ExerciseDetail,
  ExerciseListItem,
  LibraryFilters,
  PlanView,
  RoutineView,
} from "../pages/training/types";
import { ExerciseRecords } from "../pages/training/workout/ExerciseRecords";
import { AppShell } from "../shell/AppShell";
import { strings } from "../strings";
import type { Target } from "../ui/AppLink";
import { me, shellLinks } from "./data";
import { LISTS, LOG_TARGET, LOG_UNITS, MEAL_OPTIONS } from "./log";
import { MORE_LINKS, NOTHING, TRENDS, useScene } from "./MockCheckIn";
import { MockControls } from "./MockControls";
import type { SceneOf } from "./scenes";
import { MOCK_TODAY } from "./today";
import {
  AHEAD,
  BALL_SLAM_DETAIL,
  BENCH_DETAIL,
  DELETED,
  DOORWAY_DETAIL,
  FOUR_WEEK_DRAFT,
  FOUR_WEEKS,
  INTERVALS,
  LIBRARY,
  NEW_DRAFT,
  ONE_WEEK,
  ONE_WEEK_DRAFT,
  OWN_ONLY,
  PLAN_ROUTINES,
  RECENT,
  RETIRED_DETAIL,
  ROUTINES,
  ROUTINES_AT_CAP,
  SANDBAG_DETAIL,
  SANDBAG_DRAFT,
  SOURCES_BROUGHT,
  SOURCES_NEVER,
  SQUAT_DETAIL,
  STRENGTH_A,
  STRENGTH_B,
  TAKEN_NAMES,
  THIRTY_ITEMS,
  TIMERS,
  TRAINING_UNITS,
  TWENTY_SETS,
} from "./training";
import { EXERCISE_HISTORY, UNITS as WORKOUT_UNITS } from "./workout";

const t = strings.training;

const PLACE = "/mock/training";
const EXERCISES = "/mock/training/exercises";
const EXERCISE = "/mock/training/exercise";
const EXERCISE_EDITOR = "/mock/training/exercise-editor";
const ROUTINES_PATH = "/mock/training/routines";
const ROUTINE = "/mock/training/routine";
const ROUTINE_EDITOR = "/mock/training/routine-editor";
const PLAN = "/mock/training/plan";
const PLAN_EDITOR = "/mock/training/plan-editor";
const SOURCES = "/mock/more/exercise-library";
const CREDITS = "/mock/more/credits";
const PLACEMENT = "/mock/training/placement";
/** The workout screens are T3.10's, under this address. */
const WORKOUT: Target = { to: "/mock/training/workout" };

/** Where the tab bar leads from Training's mock screens: placement (a), with Phase 2's bar. */
const LINKS = {
  ...shellLinks({}),
  today: { to: "/mock/today" },
  foods: { to: "/mock/foods" },
  log: { to: PLACEMENT },
  more: { to: PLACEMENT, search: { scene: "a-more" } },
};

const PLACE_BACK = { label: t.place.back, target: { to: PLACE } };
const MORE_BACK = {
  label: strings.more.title,
  target: { to: PLACEMENT, search: { scene: "a-more" } },
};

/** The band while a workout is open on the phone (§39). */
const BAND = { minutes: t.minutes(24), resume: WORKOUT };

/** The shell around a Training screen, under More in placement (a). */
function Frame({
  title,
  back,
  offline = false,
  workout,
  children,
}: {
  title: string;
  back?: { label: string; target: Target };
  offline?: boolean;
  workout?: { minutes: string; resume: Target };
  children: ReactNode;
}) {
  return (
    <AppShell
      place="more"
      title={title}
      back={back}
      me={{ name: me.member.displayName }}
      links={LINKS}
      offline={offline}
      workout={workout}
      trends={TRENDS}
    >
      {children}
    </AppShell>
  );
}

const TRAINING_LINKS = {
  start: WORKOUT,
  waiting: WORKOUT,
  routines: { to: ROUTINES_PATH },
  plan: { to: PLAN },
  history: WORKOUT,
  exercises: { to: EXERCISES },
  timers: { to: "/mock/training/timers" },
  settings: { to: "/mock/training/settings" },
  programs: { to: "/mock/training/programs" },
  tests: { to: "/mock/training/tests" },
  shoes: { to: "/mock/training/shoes" },
};

// The Training place (§39).

export function MockTrainingPlace() {
  const { scene } = useScene("training", PLACE);
  return (
    <Frame
      title={t.place.title}
      back={MORE_BACK}
      offline={scene === "offline"}
      workout={scene === "open" ? BAND : undefined}
    >
      <TrainingScreen
        open={
          scene === "open"
            ? { name: STRENGTH_A.name, minutes: t.minutes(24), resume: WORKOUT }
            : null
        }
        planToday={scene === "plan" ? { name: STRENGTH_A.name, start: WORKOUT } : null}
        waiting={scene === "waiting" ? 2 : 0}
        links={TRAINING_LINKS}
        toReview={
          scene === "to-review"
            ? {
                count: 2,
                target: { to: "/mock/training/activities/history", search: { scene: "to-review" } },
              }
            : null
        }
      />
      <MockControls screen="training" scene={scene} path={PLACE} />
    </Frame>
  );
}

// The library (§41.1).

const ALL: LibraryFilters = { muscle: null, equipment: null, whose: "all" };

function libraryStart(scene: SceneOf<"exercises">): {
  query: string;
  filters: LibraryFilters;
  sheet: FilterKind | null;
} {
  switch (scene) {
    case "search":
      return { query: "squat", filters: ALL, sheet: null };
    case "accents":
      return { query: "plie", filters: ALL, sheet: null };
    case "search-none":
      return { query: "sled push", filters: ALL, sheet: null };
    case "filtered":
      return { query: "", filters: { ...ALL, muscle: "chest" }, sheet: null };
    case "filter-sheet":
      return { query: "", filters: ALL, sheet: "muscle" };
    case "starred":
      return { query: "", filters: { ...ALL, whose: "starred" }, sheet: null };
    default:
      return { query: "", filters: ALL, sheet: null };
  }
}

export function MockExercises() {
  const { scene } = useScene("exercises", EXERCISES);
  return <ExercisesScene key={scene} scene={scene} />;
}

function ExercisesScene({ scene }: { scene: SceneOf<"exercises"> }) {
  const start = libraryStart(scene);
  const [query, setQuery] = useState(start.query);
  const [filters, setFilters] = useState(start.filters);
  const [sheet, setSheet] = useState<FilterKind | null>(start.sheet);
  const setUp = scene !== "not-set-up";
  const list = setUp ? LIBRARY : OWN_ONLY;
  const exercises =
    scene === "loading"
      ? "loading"
      : scene === "failed"
        ? "failed"
        : filterExercises(list, filters, query);
  const [chooser, setChooser] = useState(scene === "chooser");
  return (
    <Frame title={t.library.title} back={PLACE_BACK} offline={scene === "offline"}>
      <LibraryScreen
        exercises={exercises}
        query={query}
        filters={filters}
        catalogSetUp={setUp}
        offline={scene === "offline"}
        openFilter={sheet}
        links={{
          exercise: (ref) => ({ to: EXERCISE, search: { scene: sceneOfRef(ref) } }),
          newExercise: { to: EXERCISE_EDITOR, search: { scene: "new" } },
          newNamed: () => ({ to: EXERCISE_EDITOR, search: { scene: "named" } }),
        }}
        onQuery={setQuery}
        onFilters={setFilters}
        onOpenFilter={setSheet}
        onRetry={NOTHING}
      />
      {chooser ? (
        <ExerciseChooserSheet
          exercises={LIBRARY}
          recent={RECENT}
          initialTicked={[RECENT[0] as string, LIBRARY[5]?.ref ?? ""]}
          onAdd={() => setChooser(false)}
          onClose={() => setChooser(false)}
        />
      ) : null}
      <MockControls screen="exercises" scene={scene} path={EXERCISES} />
    </Frame>
  );
}

/** Which of the exercise mock's states a row of the library opens. */
function sceneOfRef(ref: string): SceneOf<"exercise"> {
  const map: Record<string, SceneOf<"exercise">> = {
    [SQUAT_DETAIL.ref]: "pictures",
    [SANDBAG_DETAIL.ref]: "yours",
    [DOORWAY_DETAIL.ref]: "private",
    [BALL_SLAM_DETAIL.ref]: "household",
  };
  return map[ref] ?? "diagram";
}

// An exercise (§41.2 to §41.4).

function detailFor(scene: SceneOf<"exercise">): ExerciseDetail | "loading" | "failed" | "gone" {
  switch (scene) {
    case "pictures":
    case "saving":
    case "saved":
    case "settings-failed":
      return SQUAT_DETAIL;
    case "yours":
    case "delete":
      return SANDBAG_DETAIL;
    case "household":
      return BALL_SLAM_DETAIL;
    case "private":
      return DOORWAY_DETAIL;
    case "retired":
      return RETIRED_DETAIL;
    case "offline":
      return { ...BENCH_DETAIL, instructions: "offline" };
    case "loading":
    case "failed":
    case "gone":
      return scene;
    default:
      return BENCH_DETAIL;
  }
}

export function MockExercise() {
  const { scene, go } = useScene("exercise", EXERCISE);
  const detail = detailFor(scene);
  const [starred, setStarred] = useState<boolean | null>(null);
  const shown = typeof detail === "object" && starred !== null ? { ...detail, starred } : detail;
  return (
    <Frame
      key={scene}
      title={typeof detail === "object" ? detail.name : t.library.title}
      back={{ label: t.exercise.back, target: { to: EXERCISES } }}
      offline={scene === "offline"}
    >
      <ExerciseScreen
        exercise={shown}
        units={TRAINING_UNITS}
        settingsStatus={
          scene === "saving"
            ? "saving"
            : scene === "saved"
              ? "saved"
              : scene === "settings-failed"
                ? "failed"
                : "idle"
        }
        offline={scene === "offline"}
        confirmDelete={scene === "delete"}
        links={{
          edit: { to: EXERCISE_EDITOR, search: { scene: "edit" } },
          copy: { to: EXERCISE_EDITOR, search: { scene: "named" } },
        }}
        onStar={() => setStarred((s) => !(s ?? (typeof detail === "object" && detail.starred)))}
        onSaveSettings={() => go("saving")}
        onAskDelete={() => go("delete")}
        onDelete={() => go("gone")}
        onKeep={() => go("yours")}
        onRetry={() => go("pictures")}
        history={
          typeof detail === "object" ? (
            <ExerciseRecords
              history={
                scene === "offline" ? "offline" : { ...EXERCISE_HISTORY.weight, name: detail.name }
              }
              units={WORKOUT_UNITS}
            />
          ) : undefined
        }
      />
      <MockControls screen="exercise" scene={scene} path={EXERCISE} />
    </Frame>
  );
}

export function MockExerciseEditor() {
  const { scene, go } = useScene("exerciseEditor", EXERCISE_EDITOR);
  const isNew = scene !== "edit" && scene !== "conflict";
  const initial =
    scene === "named"
      ? { ...NEW_DRAFT, name: "Sled push" }
      : scene === "taken"
        ? { ...NEW_DRAFT, name: "Bench press", primaryMuscles: ["chest" as const] }
        : isNew
          ? NEW_DRAFT
          : SANDBAG_DRAFT;
  return (
    <Frame
      key={scene}
      title={isNew ? t.editor.newTitle : t.editor.editTitle}
      back={{ label: t.editor.cancel, target: { to: EXERCISES } }}
      offline={scene === "offline"}
    >
      <ExerciseEditorScreen
        initial={initial}
        takenNames={TAKEN_NAMES}
        isNew={isNew}
        status={scene === "conflict" ? "conflict" : scene === "failed" ? "failed" : "ready"}
        atCap={scene === "at-cap"}
        offline={scene === "offline"}
        confirmDiscard={scene === "leaving"}
        onSave={() => go("failed")}
        onKeepEditing={() => go("new")}
        onDiscard={() => go("new")}
      />
      <MockControls screen="exerciseEditor" scene={scene} path={EXERCISE_EDITOR} />
    </Frame>
  );
}

// Routines (§49).

export function MockRoutines() {
  const { scene } = useScene("routines", ROUTINES_PATH);
  const routines: RoutineView[] | "loading" | "failed" =
    scene === "empty"
      ? []
      : scene === "at-cap"
        ? ROUTINES_AT_CAP
        : scene === "loading" || scene === "failed"
          ? scene
          : ROUTINES;
  return (
    <Frame title={t.routines.title} back={PLACE_BACK} offline={scene === "offline"}>
      <RoutinesScreen
        routines={routines}
        offline={scene === "offline"}
        atCap={scene === "at-cap"}
        links={{
          routine: (id): Target => ({
            to: ROUTINE,
            search: (id === INTERVALS.id
              ? { scene: "timer" }
              : id === STRENGTH_B.id
                ? { scene: "retired" }
                : {}) as Record<string, string>,
          }),
          newRoutine: { to: ROUTINE_EDITOR, search: { scene: "new" } },
        }}
        onRetry={NOTHING}
      />
      <MockControls screen="routines" scene={scene} path={ROUTINES_PATH} />
    </Frame>
  );
}

export function MockRoutine() {
  const { scene, go } = useScene("routine", ROUTINE);
  const routine = scene === "timer" ? INTERVALS : scene === "retired" ? STRENGTH_B : STRENGTH_A;
  return (
    <Frame
      title={routine.name}
      back={{ label: t.routine.back, target: { to: ROUTINES_PATH } }}
      offline={scene === "offline"}
    >
      <RoutineScreen
        routine={routine}
        units={TRAINING_UNITS}
        offline={scene === "offline"}
        confirmDelete={scene === "delete"}
        links={{
          start: WORKOUT,
          edit: {
            to: ROUTINE_EDITOR,
            search: scene === "retired" ? { scene: "retired" } : {},
          },
        }}
        onDuplicate={() => go("opened")}
        onAskDelete={() => go("delete")}
        onDelete={() => go("opened")}
        onKeep={() => go("opened")}
        onRetry={NOTHING}
      />
      <MockControls screen="routine" scene={scene} path={ROUTINE} />
    </Frame>
  );
}

function routineDraft(scene: SceneOf<"routineEditor">): RoutineDraft {
  const of = (routine: RoutineView, items = routine.items): RoutineDraft => ({
    name: routine.name,
    note: routine.note ?? "",
    items: itemDrafts(items, TRAINING_UNITS),
    timer: "",
  });
  switch (scene) {
    case "new":
      return { name: "", note: "", items: [], timer: "" };
    case "retired":
      return of(STRENGTH_B);
    case "range": {
      const draft = of(STRENGTH_A);
      return {
        ...draft,
        items: draft.items.map((item) =>
          item.rule.kind === "reps_then_weight"
            ? { ...item, rule: { ...item.rule, minReps: 12, maxReps: 10 } }
            : item,
        ),
      };
    }
    case "at-30":
      return of(STRENGTH_A, THIRTY_ITEMS);
    case "at-20":
      return of(STRENGTH_A, [TWENTY_SETS]);
    default:
      return of(STRENGTH_A);
  }
}

let mockIds = 0;
const newId = () => {
  mockIds += 1;
  return `mock-new-${mockIds}`;
};

export function MockRoutineEditor() {
  const { scene } = useScene("routineEditor", ROUTINE_EDITOR);
  return <RoutineEditorScene key={scene} scene={scene} />;
}

function RoutineEditorScene({ scene }: { scene: SceneOf<"routineEditor"> }) {
  const [draft, setDraft] = useState(() => routineDraft(scene));
  const [chooser, setChooser] = useState(scene === "chooser");
  const isNew = scene === "new";
  const add = (refs: string[]) => {
    const added: ItemDraft[] = refs.flatMap((ref) => {
      const item = LIBRARY.find((e: ExerciseListItem) => e.ref === ref);
      if (!item) return [];
      return [
        {
          id: newId(),
          exerciseRef: ref,
          name: item.name,
          records: "weight_reps" as const,
          superset: null,
          note: null,
          rule: { kind: "add_when_done" as const },
          stepKg: STRENGTH_A.items[0]?.stepKg ?? 2.5,
          retired: false,
          sets: [
            { id: newId(), kind: "work" as const, weight: "", reps: "8", time: "", distance: "" },
          ],
        },
      ];
    });
    setDraft((d) => ({ ...d, items: [...d.items, ...added] }));
    setChooser(false);
  };
  return (
    <Frame
      title={isNew ? t.routineEditor.newTitle : t.routineEditor.editTitle}
      back={{ label: t.editor.cancel, target: { to: isNew ? ROUTINES_PATH : ROUTINE } }}
      offline={scene === "offline"}
    >
      <RoutineEditorScreen
        draft={draft}
        units={TRAINING_UNITS}
        timers={TIMERS}
        status={scene === "conflict" ? "conflict" : "ready"}
        offline={scene === "offline"}
        confirmDiscard={scene === "leaving"}
        newId={newId}
        onDraft={setDraft}
        onAddExercise={() => setChooser(true)}
        onReplace={() => setChooser(true)}
        onSave={NOTHING}
        onKeepEditing={NOTHING}
        onDiscard={NOTHING}
      />
      {chooser ? (
        <ExerciseChooserSheet
          exercises={LIBRARY}
          recent={RECENT}
          initialTicked={scene === "chooser" ? [LIBRARY[7]?.ref ?? "", LIBRARY[12]?.ref ?? ""] : []}
          onAdd={add}
          onClose={() => setChooser(false)}
        />
      ) : null}
      <MockControls screen="routineEditor" scene={scene} path={ROUTINE_EDITOR} />
    </Frame>
  );
}

// Plans (§50).

export function MockPlan() {
  const { scene, go } = useScene("plan", PLAN);
  const plan: PlanView | null | "loading" | "failed" =
    scene === "none"
      ? null
      : scene === "four-weeks" || scene === "stopping"
        ? FOUR_WEEKS
        : scene === "ahead"
          ? AHEAD
          : scene === "ending"
            ? { ...ONE_WEEK, endsOn: "2026-12-20" }
            : scene === "deleted"
              ? DELETED
              : scene === "loading" || scene === "failed"
                ? scene
                : ONE_WEEK;
  return (
    <Frame title={t.plan.title} back={PLACE_BACK} offline={scene === "offline"}>
      <PlanScreen
        plan={plan}
        offline={scene === "offline"}
        confirmStop={scene === "stopping"}
        links={{
          make: { to: PLAN_EDITOR, search: { scene: "new" } },
          edit: { to: PLAN_EDITOR },
        }}
        onAskStop={() => go("stopping")}
        onStop={() => go("none")}
        onKeep={() => go("four-weeks")}
        onRetry={NOTHING}
      />
      <MockControls screen="plan" scene={scene} path={PLAN} />
    </Frame>
  );
}

export function MockPlanEditor() {
  const { scene, go } = useScene("planEditor", PLAN_EDITOR);
  const isNew = scene === "new" || scene === "no-routines";
  return (
    <Frame
      key={scene}
      title={isNew ? t.planEditor.newTitle : t.planEditor.editTitle}
      back={{ label: t.editor.cancel, target: { to: PLAN } }}
      offline={scene === "offline"}
    >
      <PlanEditorScreen
        initial={isNew ? { ...ONE_WEEK_DRAFT, name: "" } : FOUR_WEEK_DRAFT}
        isNew={isNew}
        routines={scene === "no-routines" ? [] : PLAN_ROUTINES}
        today={MOCK_TODAY}
        status={scene === "conflict" ? "conflict" : "ready"}
        offline={scene === "offline"}
        confirmDiscard={scene === "leaving"}
        onSave={NOTHING}
        onKeepEditing={() => go("four-weeks")}
        onDiscard={() => go("four-weeks")}
      />
      <MockControls screen="planEditor" scene={scene} path={PLAN_EDITOR} />
    </Frame>
  );
}

// Exercise library and Credits under More (§55).

function jobFor(scene: SceneOf<"exerciseLibrary">): CatalogImport {
  switch (scene) {
    case "confirming":
      return { state: "confirming" };
    case "reading":
      return { state: "reading", done: 600, total: 1683 };
    case "pictures":
      return { state: "pictures", done: 120, total: 410 };
    case "done":
      return {
        state: "done",
        added: 1683,
        updated: 0,
        retired: 0,
        pictures: 409,
        leftOut: { license: 3, notImage: 1 },
      };
    case "update":
      return {
        state: "done",
        added: 4,
        updated: 37,
        retired: 2,
        pictures: 6,
        leftOut: { license: 0, notImage: 0 },
      };
    case "failed":
      return { state: "failed", stage: "pictures", kept: 1683 };
    case "stopped":
      return { state: "stopped" };
    default:
      return { state: "idle" };
  }
}

export function MockExerciseLibrary() {
  const { scene, go } = useScene("exerciseLibrary", SOURCES);
  const brought = scene === "done" || scene === "update" || scene === "offline";
  return (
    <Frame title={t.sources.title} back={MORE_BACK} offline={scene === "offline"}>
      <SourcesScreen
        sources={brought ? SOURCES_BROUGHT : SOURCES_NEVER}
        job={jobFor(scene)}
        offline={scene === "offline"}
        onStart={() => go("confirming")}
        onConfirm={() => go("reading")}
        onCancel={() => go("before")}
        onRetry={() => go("pictures")}
      />
      <MockControls screen="exerciseLibrary" scene={scene} path={SOURCES} />
    </Frame>
  );
}

export function MockCredits() {
  const { scene } = useScene("credits", CREDITS);
  return (
    <Frame title={t.credits.title} back={MORE_BACK}>
      <CreditsScreen
        sources={scene === "none" ? SOURCES_NEVER : SOURCES_BROUGHT}
        mapCredit={scene === "map" ? DEFAULT_MAP_CREDIT : null}
      />
      <MockControls screen="credits" scene={scene} path={CREDITS} />
    </Frame>
  );
}

// Both placements of decision 4 (§39).

export function MockTrainingPlacement() {
  const { scene } = useScene("trainingPlacement", PLACEMENT);
  const b = scene.startsWith("b-");
  // A member who does not track food (T3.12, feature spec §39).
  const noFood = scene.endsWith("-no-food");
  const controls = <MockControls screen="trainingPlacement" scene={scene} path={PLACEMENT} />;
  const at = (next: SceneOf<"trainingPlacement">): Target => ({
    to: PLACEMENT,
    search: { scene: next },
  });
  const links = {
    ...LINKS,
    log: at(noFood ? "b-log-no-food" : b ? "b-log" : "a-log"),
    more: at(noFood ? "b-more-no-food" : b ? "b-more" : "a-more"),
  };
  const workout = scene === "a-log-open" || scene === "a-band" ? BAND : undefined;
  const shell = (
    place: "log" | "more" | "training",
    title: string,
    children: ReactNode,
    back?: { label: string; target: Target },
  ) => (
    <AppShell
      key={scene}
      place={place}
      title={title}
      back={back}
      me={{ name: me.member.displayName }}
      links={links}
      trends={TRENDS}
      training={b ? { to: PLACEMENT, search: { scene: "b-training" } } : undefined}
      food={!noFood}
      workout={workout}
    >
      {children}
      {controls}
    </AppShell>
  );

  if (
    scene === "a-log" ||
    scene === "a-log-open" ||
    scene === "b-log" ||
    scene === "b-log-no-food"
  ) {
    return shell(
      "log",
      noFood ? strings.shell.logNoFood : strings.log.title,
      <AddFoodScreen
        meals={MEAL_OPTIONS}
        target={LOG_TARGET}
        query=""
        list="recent"
        lists={{ recent: LISTS.recent, favourites: LISTS.favourites, meals: LISTS.meals }}
        library={null}
        online={null}
        offline={false}
        units={LOG_UNITS}
        links={{
          scan: { to: "/mock/scan" },
          newFood: () => ({ to: "/mock/food-editor" }),
          meal: () => ({ to: "/mock/meal" }),
        }}
        sheet={null}
        actions={{
          onTarget: NOTHING,
          onQuery: NOTHING,
          onList: NOTHING,
          onSearchOnline: NOTHING,
          onRetryProvider: NOTHING,
          onRetryLists: NOTHING,
          onPick: NOTHING,
          onLog: NOTHING,
          onSave: NOTHING,
          onStar: NOTHING,
          onCloseSheet: NOTHING,
        }}
        training={{
          workout: WORKOUT,
          open: scene === "a-log-open",
          foods: b && !noFood ? { to: "/mock/foods" } : undefined,
          activity: { to: "/mock/training/activities/add" },
        }}
        foodOff={
          noFood
            ? { settings: { to: "/mock/settings/food-and-training", search: { scene: "no-food" } } }
            : undefined
        }
      />,
    );
  }
  if (scene === "a-band") {
    return shell(
      "more",
      t.routines.title,
      <RoutinesScreen
        routines={ROUTINES}
        offline={false}
        links={{ routine: () => ({ to: ROUTINE }), newRoutine: { to: ROUTINE_EDITOR } }}
        onRetry={NOTHING}
      />,
      PLACE_BACK,
    );
  }
  if (scene === "b-training") {
    return shell(
      "training",
      t.place.title,
      <TrainingScreen
        open={null}
        planToday={{ name: STRENGTH_A.name, start: WORKOUT }}
        waiting={0}
        links={TRAINING_LINKS}
      />,
    );
  }
  const member = scene === "a-member";
  return shell(
    "more",
    strings.more.title,
    <MoreScreen
      name={me.member.displayName}
      email={me.member.email}
      passkeyCount={me.signIn.passkeys}
      totpOn={me.signIn.totp}
      links={{
        ...MORE_LINKS,
        household: member ? undefined : MORE_LINKS.household,
        providers: member ? undefined : MORE_LINKS.providers,
        goals: { to: "/mock/goals" },
        yourData: { import: { to: "/mock/import" }, export: { to: "/mock/export" } },
        training: b ? undefined : { to: PLACE },
        foods: b && !noFood ? { to: "/mock/foods" } : undefined,
        // The member's choice of Training or Foods in the tab bar (T3.12).
        foodAndTraining: b
          ? {
              target: {
                to: "/mock/settings/food-and-training",
                search: noFood ? { scene: "no-food" } : {},
              },
              tab: "training",
              food: !noFood,
            }
          : undefined,
        exerciseLibrary: member ? undefined : { to: SOURCES },
        map: member ? undefined : { to: "/mock/more/map" },
        credits: { to: CREDITS },
      }}
      onSignOut={NOTHING}
    />,
  );
}
