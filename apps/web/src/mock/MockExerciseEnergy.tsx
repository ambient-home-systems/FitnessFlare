import { sam } from "@fitnessflare/schema/fixtures";
import { CalculationScreen } from "../pages/goals/CalculationScreen";
import {
  type ExerciseOffer,
  NO_SHIFT,
  spreadShift,
  type WeekdayShift,
} from "../pages/goals/ExerciseCards";
import { TodayScreen, todayTitle } from "../pages/today/TodayScreen";
import type { Breakdown, ExerciseEnergy } from "../pages/today/types";
import { AppShell } from "../shell/AppShell";
import { strings } from "../strings";
import { me, shellLinks } from "./data";
import { ALEX_CALC, ALEX_FLOOR, ALEX_MISSING, SAM_BREAKDOWN, SAM_CALC } from "./goals";
import { NOTHING, TODAY_ACTIONS, useScene } from "./MockCheckIn";
import { MockControls } from "./MockControls";
import type { SceneOf } from "./scenes";
import { BREAKDOWN, MOCK_DAYS, MOCK_TODAY, TYPED_BREAKDOWN, TYPED_TARGET } from "./today";
import { ADAPTIVE_HAVE, PAST_DAY } from "./yourData";

/*
 * T3.22's mock of exercise in the energy target (feature spec §73):
 * calculation settings' Exercise and Different days of the week, the
 * breakdown's new lines, and Today's line. Alex weighs 80 kg; each estimate
 * is the spec's arithmetic: hours times kilograms times the equivalent less
 * one (a 30-minute run, (7.0 − 1) × 80 × 0.5 = 240 kcal).
 */

const PATH = "/mock/calculation/exercise";
const UNITS = MOCK_DAYS.midday.units;
const LINKS = {
  ...shellLinks({}),
  today: { to: "/mock/today" },
  log: { to: "/mock/log" },
  foods: { to: "/mock/foods" },
  goals: { to: "/mock/goals" },
};
const GOALS = { label: strings.goals.title, target: { to: "/mock/goals" } };

const RUN = { name: "Morning run", kcal: 240, kind: "estimated" as const };
const UPPER = { name: "Upper body", kcal: 173, kind: "estimated" as const };

function exerciseOf(choice: "half" | "all", items: ExerciseEnergy["items"]): ExerciseEnergy {
  const dayKcal = items.reduce((sum, item) => sum + item.kcal, 0);
  return { choice, items, dayKcal, addedKcal: choice === "half" ? dayKcal / 2 : dayKcal };
}

/** The breakdown with exercise added after the goal mode, and the floor after it. */
function withExercise(base: Breakdown, exercise: ExerciseEnergy): Breakdown {
  return { ...base, exercise, calculated: base.goal.kcal + exercise.addedKcal };
}

const HALF = withExercise(BREAKDOWN, exerciseOf("half", [RUN]));
const ALL = withExercise(BREAKDOWN, exerciseOf("all", [RUN, UPPER]));
const NOTHING_YET = withExercise(BREAKDOWN, exerciseOf("half", []));
const THREE_KINDS = withExercise(
  BREAKDOWN,
  exerciseOf("all", [
    { name: "Evening ride", kcal: 512, kind: "device" },
    UPPER,
    { name: "Dog walk", kcal: 90, kind: "typed" },
  ]),
);
const SHIFT_DAY: WeekdayShift = { ...NO_SHIFT, monday: -5, tuesday: -5, saturday: 5, sunday: 5 };
const SHIFT_DAY_BAD: WeekdayShift = { ...SHIFT_DAY, sunday: 10 };

/** Today, a Monday, moved by its percentage after the goal mode. */
function shifted(percent: number): Breakdown {
  const kcal = BREAKDOWN.goal.kcal * (1 + percent / 100);
  return { ...BREAKDOWN, shift: { weekday: "monday", percent, kcal }, calculated: kcal };
}
const FLOORED: WeekdayShift = { ...NO_SHIFT, monday: -20, tuesday: -5, saturday: 10, sunday: 15 };

function offerFor(scene: SceneOf<"exerciseEnergy">): ExerciseOffer {
  const today =
    scene === "nothing-yet" ? "nothing" : scene === "no-weight" ? "noWeight" : { kcal: 240 };
  switch (scene) {
    case "half":
    case "nothing-yet":
    case "no-weight":
      return { initial: { exercise: "half", shift: null }, today, floor: null };
    case "all":
    case "three-kinds":
      return { initial: { exercise: "all", shift: null }, today: { kcal: 413 }, floor: null };
    case "activity-level":
      return { initial: { exercise: "half", shift: null }, today, floor: null, justChosen: true };
    case "adaptive":
      return { initial: { exercise: "none", shift: null }, today, floor: null };
    case "weekdays-empty":
      return { initial: { exercise: "none", shift: { ...NO_SHIFT } }, today, floor: null };
    case "weekdays-helper":
      return {
        initial: { exercise: "none", shift: spreadShift(["saturday", "sunday"], 10) ?? NO_SHIFT },
        today,
        floor: null,
        helper: { days: ["saturday", "sunday"], percent: 10 },
      };
    case "weekdays-bad":
      return { initial: { exercise: "none", shift: SHIFT_DAY_BAD }, today, floor: null };
    case "weekdays-floor":
      return {
        initial: { exercise: "none", shift: FLOORED },
        today,
        floor: { weekday: "monday", moreKcal: 140 },
      };
    case "under-18":
      return { initial: { exercise: "half", shift: null }, today: { kcal: 150 }, floor: null };
    default:
      return { initial: { exercise: "none", shift: null }, today, floor: null };
  }
}

function breakdownFor(scene: SceneOf<"exerciseEnergy">): Breakdown {
  switch (scene) {
    case "half":
    case "activity-level":
      return HALF;
    case "all":
      return ALL;
    case "nothing-yet":
      return NOTHING_YET;
    case "no-weight":
      return NOTHING_YET;
    case "three-kinds":
      return THREE_KINDS;
    case "weekdays-floor":
      return shifted(-20);
    case "weekdays-helper":
      return shifted(-4);
    default:
      return BREAKDOWN;
  }
}

const TODAY_LINKS = {
  addFood: () => ({ to: "/mock/log" }),
  profile: { to: "/mock/goals" },
  goal: { to: "/mock/goals" },
  dayGoal: { to: "/mock/goals" },
  allNutrients: { to: "/mock/today/nutrients" },
  food: () => ({ to: "/mock/foods" }),
};

export function MockExerciseEnergy() {
  const { scene, go } = useScene("exerciseEnergy", PATH);

  if (scene === "today" || scene === "typed" || scene === "past-day") {
    const date = scene === "past-day" ? PAST_DAY : MOCK_TODAY;
    const breakdown =
      scene === "typed"
        ? { ...TYPED_BREAKDOWN, exercise: HALF.exercise, calculated: HALF.calculated }
        : scene === "past-day"
          ? ALL
          : HALF;
    const target = scene === "typed" ? TYPED_TARGET : breakdown.calculated;
    const day = {
      ...(scene === "past-day" ? MOCK_DAYS.past : MOCK_DAYS.midday),
      date,
      breakdown,
      target,
    };
    return (
      <AppShell
        key={scene}
        place="today"
        title={todayTitle(date, MOCK_TODAY)}
        me={{ name: me.member.displayName }}
        links={LINKS}
      >
        <TodayScreen
          day={day}
          offline={false}
          sheet={scene === "today" ? null : { kind: "breakdown" }}
          undo={null}
          openMeals={[]}
          links={TODAY_LINKS}
          actions={TODAY_ACTIONS}
        />
        <MockControls screen="exerciseEnergy" scene={scene} path={PATH} />
      </AppShell>
    );
  }

  const under18 = scene === "under-18";
  const breakdown = under18
    ? withExercise(SAM_BREAKDOWN, exerciseOf("half", [{ ...RUN, kcal: 150 }]))
    : breakdownFor(scene);
  return (
    <AppShell
      key={scene}
      place="goals"
      title={strings.goals.calc.title}
      back={GOALS}
      me={{ name: under18 ? sam.displayName : me.member.displayName }}
      links={LINKS}
    >
      <CalculationScreen
        initial={under18 ? SAM_CALC : ALEX_CALC}
        missing={ALEX_MISSING}
        under18={under18}
        sexGiven
        standardFloor={under18 ? SAM_BREAKDOWN.resting.kcal : ALEX_FLOOR}
        breakdown={breakdown}
        target={breakdown.calculated}
        units={UNITS}
        status="ready"
        offline={false}
        adaptive={{
          initial: { source: scene === "adaptive" ? "adaptive" : "formula", measured: false },
          have: ADAPTIVE_HAVE.enough,
          enough: true,
          reading: null,
        }}
        exercise={offerFor(scene)}
        openExercise={scene === "all" || scene === "three-kinds"}
        onSave={NOTHING}
        onExercise={(next) => {
          if (scene === "default" && next.exercise !== "none") go("activity-level");
        }}
      />
      <MockControls screen="exerciseEnergy" scene={scene} path={PATH} />
    </AppShell>
  );
}
