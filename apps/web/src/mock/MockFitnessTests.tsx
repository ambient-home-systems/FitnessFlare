import { addDays, type LocalDate, TEST_KINDS, type TestKind } from "@fitnessflare/schema";
import { ExerciseScreen } from "../pages/training/library/ExerciseScreen";
import {
  type TestActivityView,
  type TestResultView,
  TestScreen,
  type TestSheet,
  TestsScreen,
} from "../pages/training/tests/TestScreens";
import { ExerciseRecords } from "../pages/training/workout/ExerciseRecords";
import { strings } from "../strings";
import { NOTHING, useScene } from "./MockCheckIn";
import { MockControls } from "./MockControls";
import { TrainingFrame } from "./MockPrograms";
import type { SceneOf } from "./scenes";
import { MOCK_TODAY } from "./today";
import { SQUAT_DETAIL, TRAINING_UNITS } from "./training";
import { EXERCISE_HISTORY, UNITS as WORKOUT_UNITS } from "./workout";

/*
 * T3.22's mock screens for fitness tests (feature spec §69). The results are
 * invented; the numbers an activity gives are the shared package's own
 * `resultFromActivity()` cases, written out.
 */

const f = strings.fitnessTests;
const LIST = "/mock/training/tests";
const TEST = "/mock/training/test";
const UNITS = { distance: "mi", lift: "lb" } as const;
const TRAINING_BACK = { label: strings.training.place.back, target: { to: "/mock/training" } };
const LIST_BACK = { label: f.back, target: { to: LIST } };
const ACTIVITY = { to: "/mock/training/activities" };

const d = (n: number) => addDays(MOCK_TODAY, n);
let n = 0;
const result = (
  day: LocalDate,
  value: number,
  note: string | null = null,
  activity: string | null = null,
): TestResultView => {
  n += 1;
  return {
    id: `r${n}`,
    day,
    value,
    note,
    activity: activity ? { name: activity, link: ACTIVITY } : null,
  };
};

const COOPER_ONE = [result(d(-6), 2414, null, "Track Saturday")];
const COOPER_MANY = [
  result(d(-6), 2414, null, "Track Saturday"),
  result(d(-48), 2365),
  result(d(-90), 2330, "Windy"),
  result(d(-133), 2290),
  result(d(-180), 2205, null, "Park loop"),
  result(d(-226), 2240),
  result(d(-280), 2150, "First try"),
  result(d(-330), 2100),
];
const SAM_COOPER = [result(d(-10), 2200), result(d(-70), 2080)];
const FIVE_KM = [
  result(d(-3), 1612, null, "Morning run"),
  result(d(-40), 1688),
  result(d(-95), 1745, "Hilly"),
];
const PUSH_UPS = [result(d(-2), 32), result(d(-30), 28), result(d(-75), 21)];
const ONE_REP = [result(d(-27), 102.06, "With a spotter"), result(d(-120), 95.25)];
const MAX_HR = [result(d(-14), 188, null, "Hill repeats")];

const RESULTS: Record<TestKind, TestResultView[]> = {
  twelve_minute_run: COOPER_MANY,
  five_km: FIVE_KM,
  push_ups: PUSH_UPS,
  one_rep_max: ONE_REP,
  max_heart_rate: MAX_HR,
};

const ACTIVITIES: TestActivityView[] = [
  {
    id: "a1",
    name: "Track Saturday",
    line: "Sat 28 Nov · 1.62 mi · 13:05",
    gives: { ok: true, value: 2414 },
  },
  {
    id: "a2",
    name: "Morning run",
    line: "Today · 3.11 mi · 26:52",
    gives: { ok: true, value: 2321 },
  },
  {
    id: "a3",
    name: "Easy jog",
    line: "Tue 24 Nov · 1.01 mi · 10:30",
    gives: { ok: false, why: "too_short" },
  },
];

// The list.

export function MockFitnessTests() {
  const { scene } = useScene("fitnessTests", LIST);
  const latest = Object.fromEntries(
    TEST_KINDS.map((kind) => {
      const first = RESULTS[kind][0];
      return [kind, scene === "none" || !first ? null : { value: first.value, day: first.day }];
    }),
  ) as Record<TestKind, { value: number; day: LocalDate } | null>;
  return (
    <TrainingFrame scene={scene} title={f.title} back={TRAINING_BACK} offline={scene === "offline"}>
      <TestsScreen
        latest={latest}
        units={UNITS}
        offline={scene === "offline"}
        links={{ test: (kind) => ({ to: TEST, search: sceneOfKind(kind) }) }}
      />
      <MockControls screen="fitnessTests" scene={scene} path={LIST} />
    </TrainingFrame>
  );
}

function sceneOfKind(kind: TestKind): Record<string, string> {
  const scene: Record<TestKind, SceneOf<"fitnessTest">> = {
    twelve_minute_run: "cooper-many",
    five_km: "five-km",
    push_ups: "push-ups",
    one_rep_max: "one-rep",
    max_heart_rate: "max-hr",
  };
  return scene[kind] === "cooper-empty" ? {} : { scene: scene[kind] };
}

// A test.

function testScene(scene: SceneOf<"fitnessTest">): {
  kind: TestKind;
  results: TestResultView[];
  sheet: TestSheet;
} {
  switch (scene) {
    case "cooper-empty":
      return { kind: "twelve_minute_run", results: [], sheet: null };
    case "cooper-one":
      return { kind: "twelve_minute_run", results: COOPER_ONE, sheet: null };
    case "under-18":
      return { kind: "twelve_minute_run", results: SAM_COOPER, sheet: null };
    case "five-km":
      return { kind: "five_km", results: FIVE_KM, sheet: null };
    case "push-ups":
      return { kind: "push_ups", results: PUSH_UPS, sheet: null };
    case "one-rep":
    case "one-rep-picker":
      return { kind: "one_rep_max", results: ONE_REP, sheet: null };
    case "max-hr":
      return { kind: "max_heart_rate", results: MAX_HR, sheet: null };
    case "add":
    case "add-bad":
      return { kind: "twelve_minute_run", results: COOPER_MANY, sheet: "add" };
    case "use-activity":
    case "no-activity":
    case "too-short":
      return { kind: "twelve_minute_run", results: COOPER_MANY, sheet: "activity" };
    case "edit":
      return { kind: "twelve_minute_run", results: COOPER_MANY, sheet: "edit" };
    case "delete":
      return { kind: "twelve_minute_run", results: COOPER_MANY, sheet: "delete" };
    default:
      return { kind: "twelve_minute_run", results: COOPER_MANY, sheet: null };
  }
}

const EXERCISES = [
  { ref: SQUAT_DETAIL.ref, name: SQUAT_DETAIL.name },
  { ref: "bench", name: "Bench press" },
  { ref: "deadlift", name: "Deadlift" },
];

export function MockFitnessTest() {
  const { scene, go } = useScene("fitnessTest", TEST);
  if (scene === "exercise") {
    return (
      <TrainingFrame
        scene={scene}
        title={SQUAT_DETAIL.name}
        back={{ label: strings.training.exercise.back, target: { to: "/mock/training/exercises" } }}
      >
        <ExerciseScreen
          exercise={SQUAT_DETAIL}
          units={TRAINING_UNITS}
          settingsStatus="idle"
          offline={false}
          links={{ edit: { to: TEST }, copy: { to: TEST } }}
          onStar={NOTHING}
          onSaveSettings={NOTHING}
          onAskDelete={NOTHING}
          onDelete={NOTHING}
          onKeep={NOTHING}
          onRetry={NOTHING}
          history={
            <ExerciseRecords
              history={{ ...EXERCISE_HISTORY.weight, name: SQUAT_DETAIL.name }}
              units={WORKOUT_UNITS}
              tested={{
                kg: 102.06,
                day: d(-27),
                link: { to: TEST, search: { scene: "one-rep" } },
              }}
            />
          }
        />
        <MockControls screen="fitnessTest" scene={scene} path={TEST} />
      </TrainingFrame>
    );
  }
  const shown = testScene(scene);
  const open = shown.results[0] ?? null;
  return (
    <TrainingFrame
      scene={scene}
      title={f.names[shown.kind]}
      back={LIST_BACK}
      offline={scene === "offline"}
    >
      <TestScreen
        kind={shown.kind}
        results={shown.results}
        units={UNITS}
        today={MOCK_TODAY}
        adult={scene !== "under-18"}
        exercise={
          shown.kind === "one_rep_max"
            ? { options: EXERCISES, picked: SQUAT_DETAIL.ref }
            : undefined
        }
        sheet={shown.sheet}
        open={open}
        activities={
          scene === "no-activity" ? [] : scene === "too-short" ? ACTIVITIES.slice(2) : ACTIVITIES
        }
        tried={scene === "add-bad"}
        status={scene === "conflict" ? "conflict" : "ready"}
        offline={scene === "offline"}
        onAsk={(sheet) =>
          go(
            sheet === "add"
              ? "add"
              : sheet === "activity"
                ? "use-activity"
                : sheet === "delete"
                  ? "delete"
                  : "cooper-many",
          )
        }
        onPickExercise={() => go("one-rep-picker")}
        onOpen={() => go("edit")}
        onSave={() => go("cooper-many")}
        onUseActivity={() => go("cooper-many")}
        onDelete={() => go("cooper-many")}
        onClose={() => go(shown.kind === "twelve_minute_run" ? "cooper-many" : scene)}
      />
      <MockControls screen="fitnessTest" scene={scene} path={TEST} />
    </TrainingFrame>
  );
}
