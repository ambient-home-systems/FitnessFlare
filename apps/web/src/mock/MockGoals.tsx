import { convert } from "@fitnessflare/schema";
import { sam } from "@fitnessflare/schema/fixtures";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { CalculationScreen } from "../pages/goals/CalculationScreen";
import { FirstRunScreen, type FirstRunValues } from "../pages/goals/FirstRunScreen";
import { GoalEditorScreen } from "../pages/goals/GoalEditorScreen";
import { GoalsScreen } from "../pages/goals/GoalsScreen";
import { WeeklyPlanScreen } from "../pages/goals/WeeklyPlanScreen";
import {
  ContainersScreen,
  FoodAndTrainingScreen,
  MealTypesScreen,
  NutrientSettingsScreen,
  ProfileSettingsScreen,
  UnitsScreen,
} from "../pages/settings/SettingsScreens";
import { BreakdownSheet } from "../pages/today/BreakdownSheet";
import { TodayScreen, todayTitle } from "../pages/today/TodayScreen";
import { AppShell } from "../shell/AppShell";
import { PlainFrame } from "../shell/PlainFrame";
import { strings } from "../strings";
import type { Target } from "../ui/AppLink";
import { me, shellLinks } from "./data";
import {
  ALEX_BODY,
  ALEX_CALC,
  ALEX_FLOOR,
  ALEX_GOAL,
  ALEX_MISSING,
  ALEX_PROFILE,
  MEAL_TYPES,
  METRIC_UNITS,
  NEW_GOAL,
  NO_HEIGHT_MISSING,
  NO_SEX_MISSING,
  PLAN_OFF,
  PLAN_ON,
  PRESETS,
  SAM_BREAKDOWN,
  SAM_CALC,
  TIME_ZONES,
  TYPED_GOAL,
  US_UNITS,
} from "./goals";
import { NOTHING, TODAY_ACTIONS } from "./MockCheckIn";
import { MockControls } from "./MockControls";
import { type MockScreen, parseScene, type SceneOf, sceneSearch } from "./scenes";
import { BREAKDOWN, FLOOR_BREAKDOWN, MOCK_DAYS, MOCK_TODAY, NUTRIENT_SETTINGS } from "./today";
import {
  ADAPTIVE_HAVE,
  BOTH_BREAKDOWN,
  ENOUGH_BREAKDOWN,
  HELD_BREAKDOWN,
  MEASURED_BREAKDOWN,
  MEASURED_READING,
  NONE_YET_BREAKDOWN,
  NOT_ENOUGH_BREAKDOWN,
  OLD_READING,
  PAST_BREAKDOWN,
  PAST_DAY,
  RAN_OUT_BREAKDOWN,
} from "./yourData";

const g = strings.goals;
const UNITS = MOCK_DAYS.midday.units;
const TARGET = BREAKDOWN.calculated;
const LINKS = {
  ...shellLinks({}),
  today: { to: "/mock/today" },
  log: { to: "/mock/log" },
  foods: { to: "/mock/foods" },
  goals: { to: "/mock/goals" },
};
const MORE = { label: strings.more.title, target: { to: "/mock/shell/more" } };
const GOALS = { label: g.title, target: { to: "/mock/goals" } };

function useScene<S extends MockScreen>(screen: S, path: string) {
  const search = useSearch({ strict: false }) as { scene?: string };
  const scene = parseScene(screen, search.scene);
  const navigate = useNavigate();
  const go = (next: SceneOf<S>) =>
    navigate({ to: path, search: sceneSearch(screen, next), replace: true });
  const at = (next: SceneOf<S>): Target => ({ to: path, search: sceneSearch(screen, next) });
  return { scene, go, at };
}

function Frame({
  scene,
  place = "goals",
  title,
  back,
  offline = false,
  name = me.member.displayName,
  children,
}: {
  scene: string;
  place?: "goals" | "more";
  title: string;
  back?: { label: string; target: Target };
  offline?: boolean;
  /** Who is signed in: Alex, unless the state is Sam's. */
  name?: string;
  children: React.ReactNode;
}) {
  return (
    <AppShell
      key={scene}
      place={place}
      title={title}
      back={back}
      me={{ name }}
      links={LINKS}
      offline={offline}
    >
      {children}
    </AppShell>
  );
}

/** Goals, in each of its states (feature spec §10.1 and §10.6). */
export function MockGoals() {
  const { scene, go } = useScene("goals", "/mock/goals");
  const newMember = scene === "new-member";
  const today =
    scene === "loading"
      ? ("loading" as const)
      : scene === "error"
        ? ("failed" as const)
        : {
            goal: newMember
              ? NEW_GOAL
              : scene === "typed"
                ? TYPED_GOAL
                : scene === "weekly"
                  ? (PRESETS[0]?.goal ?? ALEX_GOAL)
                  : ALEX_GOAL,
            source:
              scene === "day"
                ? ({ kind: "day" } as const)
                : scene === "weekly"
                  ? ({ kind: "weekly", preset: "Training day" } as const)
                  : ({ kind: "usual", since: "2026-11-01" } as const),
            target: newMember
              ? null
              : scene === "typed"
                ? 2000
                : scene === "weekly"
                  ? 2600
                  : TARGET,
            missing: newMember ? (["birthDate", "sex", "height", "weight"] as const).slice() : [],
          };
  return (
    <Frame scene={scene} title={g.title} offline={scene === "offline"}>
      <GoalsScreen
        today={today}
        date={MOCK_TODAY}
        presets={newMember || scene === "no-presets" ? [] : PRESETS}
        plan={scene === "weekly" || scene === "delete-preset" ? PLAN_ON : PLAN_OFF}
        body={newMember || scene === "no-weight" ? { latest: null, goalKg: null } : ALEX_BODY}
        calc={ALEX_CALC}
        units={UNITS}
        nutrients={NUTRIENT_SETTINGS}
        offline={scene === "offline"}
        sheet={
          scene === "weight"
            ? { kind: "weight" }
            : scene === "delete-preset"
              ? { kind: "deletePreset", id: PRESETS[1]?.id ?? "" }
              : null
        }
        links={{
          edit: { to: "/mock/goal-editor" },
          preset: () => ({ to: "/mock/goal-editor", search: { scene: "preset" } }),
          newPreset: { to: "/mock/goal-editor", search: { scene: "preset" } },
          plan: { to: "/mock/weekly-plan" },
          calc: { to: "/mock/calculation" },
          profile: { to: "/mock/settings/profile", search: { scene: "empty" } },
        }}
        actions={{
          onWeight: () => go("weight"),
          onSaveWeight: () => go("usual"),
          onUsePreset: () => go("weekly"),
          onDeletePreset: () => go("delete-preset"),
          onConfirmDeletePreset: () => go("usual"),
          onCloseSheet: () => go("usual"),
          onRetry: () => go("usual"),
        }}
      />
      <MockControls screen="goals" scene={scene} path="/mock/goals" />
    </Frame>
  );
}

/** Editing a goal (feature spec §10.2). */
export function MockGoalEditor() {
  const { scene, go } = useScene("goalEditor", "/mock/goal-editor");
  const initial =
    scene === "default" || scene === "no-profile" || scene === "not-100"
      ? scene === "not-100"
        ? { ...NEW_GOAL, macros: { protein: 20, carbs: 45, fat: 30 } }
        : NEW_GOAL
      : scene === "typed"
        ? TYPED_GOAL
        : scene === "under-floor"
          ? { ...ALEX_GOAL, energy: { kind: "typed" as const, kcal: 1400 } }
          : scene === "preset"
            ? (PRESETS[0]?.goal ?? ALEX_GOAL)
            : ALEX_GOAL;
  const kind = scene === "day" ? "day" : scene === "preset" ? "preset" : "usual";
  return (
    <Frame
      scene={scene}
      title={
        kind === "day"
          ? g.editor.dayTitle
          : kind === "preset"
            ? g.editor.presetTitle
            : g.editor.title
      }
      back={GOALS}
      offline={scene === "offline"}
    >
      <GoalEditorScreen
        initial={initial}
        kind={kind}
        presetName={kind === "preset" ? (PRESETS[0]?.name ?? "") : ""}
        target={scene === "no-profile" ? null : TARGET}
        missing={scene === "no-profile" ? ["birthDate", "height", "weight"] : []}
        floor={{ kcal: ALEX_FLOOR, under18: false }}
        units={UNITS}
        nutrients={NUTRIENT_SETTINGS}
        status={scene === "saving" ? "saving" : scene === "failed" ? "failed" : "ready"}
        showProblems={scene === "not-100"}
        confirmDiscard={scene === "discard"}
        offline={scene === "offline"}
        onSave={() => go("saving")}
        onKeepEditing={() => go("usual")}
        onDiscard={() => go("usual")}
      />
      <MockControls screen="goalEditor" scene={scene} path="/mock/goal-editor" />
    </Frame>
  );
}

/** The weekly plan (feature spec §10.4). */
export function MockWeeklyPlan() {
  const { scene, go } = useScene("weeklyPlan", "/mock/weekly-plan");
  return (
    <Frame scene={scene} title={g.plan.title} back={GOALS} offline={scene === "offline"}>
      <WeeklyPlanScreen
        plan={scene === "off" ? PLAN_OFF : PLAN_ON}
        presets={PRESETS}
        status={scene === "saving" ? "saving" : scene === "failed" ? "failed" : "ready"}
        offline={scene === "offline"}
        onSave={() => go("saving")}
      />
      <MockControls screen="weeklyPlan" scene={scene} path="/mock/weekly-plan" />
    </Frame>
  );
}

/** Calculation settings (feature spec §11.7). */
export function MockCalculation() {
  const { scene, go } = useScene("calculation", "/mock/calculation");
  const under18 = scene === "under-18";
  const settings = under18
    ? SAM_CALC
    : {
        ...ALEX_CALC,
        ...(scene === "harris" ? { formula: "harris" as const } : {}),
        ...(scene === "katch" ? { formula: "katch" as const } : {}),
        ...(scene === "custom" ? { mode: "custom" as const, customPercent: -15 } : {}),
        ...(scene === "custom-out" ? { mode: "custom" as const, customPercent: -30 } : {}),
        ...(scene === "weekly"
          ? { mode: "weekly" as const, weeklyKg: -convert(1, "lb", "kg") }
          : {}),
        ...(scene === "weekly-limit" ? { mode: "weekly" as const, weeklyKg: -1 } : {}),
        ...(scene === "floor"
          ? { activity: "sitting" as const, mode: "loseSteadily" as const }
          : {}),
        ...(scene === "floor-custom" ? { floor: "custom" as const, floorKcal: 1800 } : {}),
        ...(scene === "floor-off" ? { floor: "off" as const } : {}),
      };
  const missing =
    scene === "no-sex" ? NO_SEX_MISSING : scene === "incomplete" ? NO_HEIGHT_MISSING : ALEX_MISSING;
  return (
    <Frame
      scene={scene}
      title={g.calc.title}
      back={GOALS}
      offline={scene === "offline"}
      name={under18 ? sam.displayName : undefined}
    >
      <CalculationScreen
        initial={settings}
        missing={missing}
        under18={under18}
        sexGiven={scene !== "no-sex"}
        standardFloor={under18 ? SAM_BREAKDOWN.resting.kcal : ALEX_FLOOR}
        breakdown={under18 ? SAM_BREAKDOWN : scene === "floor" ? FLOOR_BREAKDOWN : BREAKDOWN}
        target={
          under18
            ? SAM_BREAKDOWN.calculated
            : scene === "floor"
              ? FLOOR_BREAKDOWN.calculated
              : TARGET
        }
        units={UNITS}
        status={scene === "saving" ? "saving" : "ready"}
        offline={scene === "offline"}
        onSave={() => go("saving")}
      />
      <MockControls screen="calculation" scene={scene} path="/mock/calculation" />
    </Frame>
  );
}

/** The first-run profile (feature spec §12), in the frame with no navigation. */
export function MockFirstRun() {
  const { scene, go } = useScene("firstRun", "/mock/first-run");
  const filled: FirstRunValues = {
    birthDate: ALEX_PROFILE.birthDate,
    sex: ALEX_PROFILE.sex,
    heightCm: ALEX_PROFILE.heightCm,
    weightKg: 80,
    activity: "light",
  };
  const empty: FirstRunValues = {
    birthDate: null,
    sex: null,
    heightCm: null,
    weightKg: null,
    activity: "sitting",
  };
  const initial =
    scene === "empty"
      ? empty
      : scene === "out-of-range"
        ? { ...filled, heightCm: convert(108, "in", "cm") }
        : scene === "under-18"
          ? { ...filled, birthDate: "2011-06-02", weightKg: 55, heightCm: 165 }
          : filled;
  return (
    <PlainFrame title={g.firstRun.title} intro={<p>{g.firstRun.intro}</p>}>
      <FirstRunScreen
        key={scene}
        initial={initial}
        today={MOCK_TODAY}
        units={UNITS}
        status={scene === "saving" ? "saving" : scene === "failed" ? "failed" : "ready"}
        showProblems={scene === "out-of-range"}
        result={
          scene === "target" || scene === "how"
            ? { target: TARGET, missing: [] }
            : scene === "missing"
              ? { target: null, missing: ["height"] }
              : null
        }
        links={{ today: { to: "/mock/today" } }}
        onSave={() => go("target")}
        onHow={() => go("how")}
      />
      <MockControls screen="firstRun" scene={scene} path="/mock/first-run" />
      {scene === "how" ? (
        <BreakdownSheet
          breakdown={BREAKDOWN}
          target={TARGET}
          units={UNITS}
          onClose={() => go("target")}
        />
      ) : null}
    </PlainFrame>
  );
}

/** Profile, under More (feature spec §13.1). */
export function MockProfileSettings() {
  const { scene, go } = useScene("profileSettings", "/mock/settings/profile");
  const profile =
    scene === "empty"
      ? { birthDate: null, sex: null, heightCm: null, timeZone: ALEX_PROFILE.timeZone }
      : ALEX_PROFILE;
  return (
    <Frame
      scene={scene}
      place="more"
      title={strings.settings.rows.profile}
      back={MORE}
      offline={scene === "offline"}
    >
      <ProfileSettingsScreen
        profile={profile}
        initialDraft={scene === "changed" ? { ...ALEX_PROFILE, heightCm: 180 } : undefined}
        units={UNITS}
        today={MOCK_TODAY}
        phoneZone={ALEX_PROFILE.timeZone}
        zones={TIME_ZONES}
        status={scene === "saving" ? "saving" : scene === "failed" ? "failed" : "ready"}
        offline={scene === "offline"}
        onSave={() => go("saving")}
      />
      <MockControls screen="profileSettings" scene={scene} path="/mock/settings/profile" />
    </Frame>
  );
}

/** Units, under More (feature spec §13.2). */
export function MockUnitsSettings() {
  const { scene, go } = useScene("unitsSettings", "/mock/settings/units");
  return (
    <Frame
      scene={scene}
      place="more"
      title={strings.settings.rows.units}
      back={MORE}
      offline={scene === "offline"}
    >
      <UnitsScreen
        units={scene === "metric" ? METRIC_UNITS : US_UNITS}
        status={scene === "saving" ? "saving" : "ready"}
        offline={scene === "offline"}
        onSave={() => go("saving")}
      />
      <MockControls screen="unitsSettings" scene={scene} path="/mock/settings/units" />
    </Frame>
  );
}

/**
 * Food and training, under More (T3.12, feature spec §39): Track food, and
 * Training or Foods beside Today. The tab bar drawn around it is the one the
 * state's choice gives.
 */
export function MockFoodAndTraining() {
  const path = "/mock/settings/food-and-training";
  const { scene, go } = useScene("foodAndTraining", path);
  const tab = scene === "foods" ? "foods" : "training";
  const food = scene !== "no-food";
  return (
    <AppShell
      key={scene}
      place="more"
      title={strings.settings.foodAndTraining.title}
      back={MORE}
      me={{ name: me.member.displayName }}
      links={LINKS}
      offline={scene === "offline"}
      trends={{ to: "/mock/trends" }}
      training={tab === "training" ? { to: "/mock/training" } : undefined}
      food={food}
    >
      <FoodAndTrainingScreen
        key={scene}
        tab={tab}
        food={food}
        status={scene === "saving" ? "saving" : scene === "failed" ? "failed" : "ready"}
        offline={scene === "offline"}
        onSave={() => go("saving")}
      />
      <MockControls screen="foodAndTraining" scene={scene} path={path} />
    </AppShell>
  );
}

/** Meal types, under More (feature spec §13.3). */
export function MockMealTypesSettings() {
  const { scene, go } = useScene("mealTypesSettings", "/mock/settings/meal-types");
  return (
    <Frame
      scene={scene}
      place="more"
      title={strings.settings.rows.mealTypes}
      back={MORE}
      offline={scene === "offline"}
    >
      <MealTypesScreen
        types={MEAL_TYPES}
        deleting={
          scene === "delete-entries"
            ? (MEAL_TYPES[4]?.id ?? null)
            : scene === "delete-empty"
              ? (MEAL_TYPES[5]?.id ?? null)
              : null
        }
        status={scene === "saving" ? "saving" : "ready"}
        offline={scene === "offline"}
        onDelete={(id) => go(id === MEAL_TYPES[5]?.id ? "delete-empty" : "delete-entries")}
        onCloseDelete={() => go("list")}
        onConfirmDelete={() => go("list")}
        onSave={() => go("saving")}
      />
      <MockControls screen="mealTypesSettings" scene={scene} path="/mock/settings/meal-types" />
    </Frame>
  );
}

/** Nutrients, under More (feature spec §13.4). */
export function MockNutrientSettings() {
  const { scene, go } = useScene("nutrientSettings", "/mock/settings/nutrients");
  const omega = NUTRIENT_SETTINGS.find((n) => n.group === "custom");
  return (
    <Frame
      scene={scene}
      place="more"
      title={strings.settings.rows.nutrients}
      back={MORE}
      offline={scene === "offline"}
    >
      <NutrientSettingsScreen
        nutrients={NUTRIENT_SETTINGS}
        shown={["fiber", "sugars", "sodium"]}
        deleting={scene === "delete-custom" ? (omega?.key ?? null) : null}
        status={scene === "saving" ? "saving" : "ready"}
        offline={scene === "offline"}
        onDelete={() => go("delete-custom")}
        onCloseDelete={() => go("default")}
        onConfirmDelete={() => go("default")}
        onSave={() => go("saving")}
      />
      <MockControls screen="nutrientSettings" scene={scene} path="/mock/settings/nutrients" />
    </Frame>
  );
}

/** Water containers, under More (feature spec §13.5). */
export function MockContainersSettings() {
  const { scene, go } = useScene("containersSettings", "/mock/settings/containers");
  return (
    <Frame
      scene={scene}
      place="more"
      title={strings.settings.rows.containers}
      back={MORE}
      offline={scene === "offline"}
    >
      <ContainersScreen
        containers={scene === "empty" ? [] : MOCK_DAYS.midday.water.containers}
        unit={scene === "metric" ? "ml" : "floz"}
        status={scene === "saving" ? "saving" : "ready"}
        offline={scene === "offline"}
        onSave={() => go("saving")}
      />
      <MockControls screen="containersSettings" scene={scene} path="/mock/settings/containers" />
    </Frame>
  );
}

/**
 * Calculation settings with T2.12's additions (feature spec §33): Energy you
 * use and a measured resting energy, with the breakdown in each state. A past
 * day's breakdown is drawn as Today shows it, in its sheet.
 */
export function MockAdaptive() {
  const path = "/mock/calculation/adaptive";
  const { scene, go } = useScene("adaptive", path);
  const under18 = scene === "under-18";
  if (scene === "past-day") {
    const day = {
      ...MOCK_DAYS.past,
      date: PAST_DAY,
      breakdown: PAST_BREAKDOWN,
      target: PAST_BREAKDOWN.calculated,
    };
    return (
      <AppShell
        key={scene}
        place="today"
        title={todayTitle(PAST_DAY, MOCK_TODAY)}
        me={{ name: me.member.displayName }}
        links={LINKS}
      >
        <TodayScreen
          day={day}
          offline={false}
          sheet={{ kind: "breakdown" }}
          undo={null}
          openMeals={[]}
          links={{
            addFood: () => ({ to: "/mock/log" }),
            profile: { to: "/mock/goals" },
            goal: { to: "/mock/goals" },
            dayGoal: { to: "/mock/goals" },
            allNutrients: { to: "/mock/today/nutrients" },
            food: () => ({ to: "/mock/foods" }),
          }}
          actions={TODAY_ACTIONS}
        />
        <MockControls screen="adaptive" scene={scene} path={path} />
      </AppShell>
    );
  }
  const source =
    scene === "not-enough" || scene === "enough" || scene === "held" || scene === "both"
      ? "adaptive"
      : "formula";
  const measured =
    scene === "measured" || scene === "ran-out" || scene === "none-yet" || scene === "both";
  const breakdown = under18
    ? SAM_BREAKDOWN
    : ({
        "not-enough": NOT_ENOUGH_BREAKDOWN,
        enough: ENOUGH_BREAKDOWN,
        held: HELD_BREAKDOWN,
        measured: MEASURED_BREAKDOWN,
        "ran-out": RAN_OUT_BREAKDOWN,
        "none-yet": NONE_YET_BREAKDOWN,
        both: BOTH_BREAKDOWN,
      }[scene as string] ?? BREAKDOWN);
  const reading =
    scene === "none-yet" || under18
      ? null
      : scene === "ran-out"
        ? { ...OLD_READING, current: false }
        : { ...MEASURED_READING, current: true };
  return (
    <Frame
      scene={scene}
      title={g.calc.title}
      back={GOALS}
      name={under18 ? sam.displayName : undefined}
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
          initial: { source: under18 ? "formula" : source, measured: under18 ? false : measured },
          have: scene === "not-enough" ? ADAPTIVE_HAVE.notEnough : ADAPTIVE_HAVE.enough,
          enough: scene !== "not-enough",
          reading,
        }}
        onSave={NOTHING}
        onChange={(_, choice) => {
          if (!choice) return;
          if (choice.source === "adaptive") go(choice.measured ? "both" : "enough");
          else go(choice.measured ? "measured" : "formula");
        }}
      />
      <MockControls screen="adaptive" scene={scene} path={path} />
    </Frame>
  );
}
