import { LocalDate } from "@fitnessflare/schema";
import {
  createRootRoute,
  createRoute,
  createRouter,
  lazyRouteComponent,
  Outlet,
  type RouterHistory,
  redirect,
} from "@tanstack/react-router";
import { validateScene } from "./mock/scenes";
import { NotFoundPage } from "./pages/NotFoundPage";
import { type ForSession, forSessionOf } from "./pages/training/links";
import { validateTrendsSearch } from "./pages/trends/state";

const rootRoute = createRootRoute({
  component: Outlet,
  notFoundComponent: NotFoundPage,
});

// A page that loads on demand. The mock screens do, so the fixtures they draw
// from stay out of the bundle everyone downloads; so do the pages that use the
// sign-in library's client, which only they need.
const onDemand = (file: () => Promise<Record<string, unknown>>, name: string) =>
  lazyRouteComponent(file as () => Promise<Record<string, never>>, name as never);

// The app (T0.12). The address itself leads to Today; a signed-in page sends
// someone who is not signed in to the sign-in screen.
const homeRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/",
  beforeLoad: () => {
    throw redirect({ to: "/today", replace: true });
  },
});
const signInRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/sign-in",
  // Set when a sign-in was refused because no member is behind it.
  validateSearch: (raw: Record<string, unknown>): { problem?: "not-allowed" } =>
    raw.problem === "not-allowed" ? { problem: "not-allowed" } : {},
  component: onDemand(() => import("./pages/sign-in/SignInPage"), "SignInPage"),
});
const invitationRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/invitation",
  component: onDemand(() => import("./pages/sign-in/AcceptInvitationPage"), "AcceptInvitationPage"),
});
const passkeyPromptRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/welcome/passkey",
  component: onDemand(() => import("./pages/sign-in/PasskeyPromptPage"), "PasskeyPromptPage"),
});
// A day named in the address (`?date=`), or none for the phone's today.
const validateDate = (raw: Record<string, unknown>): { date?: LocalDate } => {
  const date = LocalDate.safeParse(raw.date);
  return date.success ? { date: date.data } : {};
};
const todayRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/today",
  validateSearch: validateDate,
  component: onDemand(() => import("./pages/today/TodayRoute"), "TodayRoute"),
});
const allNutrientsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/today/nutrients",
  validateSearch: validateDate,
  component: onDemand(() => import("./pages/today/TodayRoute"), "AllNutrientsRoute"),
});
// Add food (T1.16): the day and the meal to log to, as Today's "+" names them.
const validateLog = (raw: Record<string, unknown>): { date?: LocalDate; meal?: string } => {
  const meal = typeof raw.meal === "string" && raw.meal.length <= 64 ? { meal: raw.meal } : {};
  return { ...validateDate(raw), ...meal };
};
const logRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/log",
  validateSearch: validateLog,
  component: onDemand(() => import("./pages/log/LogRoute"), "LogRoute"),
});
const scanRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/log/scan",
  validateSearch: validateLog,
  component: onDemand(() => import("./pages/log/LogRoute"), "ScanRoute"),
});
// The Foods place (T1.18): the library, a food, a meal, and their editors.
const foodsFile = () => import("./pages/foods/FoodsRoute");
const foodsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/foods",
  validateSearch: (raw: Record<string, unknown>): { kind?: "meals" } =>
    raw.kind === "meals" ? { kind: "meals" } : {},
  component: onDemand(foodsFile, "LibraryRoute"),
});
const newFoodRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/foods/new",
  // A new food may start with the name searched for, or the barcode scanned.
  validateSearch: (raw: Record<string, unknown>): { name?: string; barcode?: string } => ({
    ...(typeof raw.name === "string" && raw.name.length <= 200 ? { name: raw.name } : {}),
    ...(typeof raw.barcode === "string" && /^\d{1,14}$/.test(raw.barcode)
      ? { barcode: raw.barcode }
      : {}),
  }),
  component: onDemand(foodsFile, "NewFoodRoute"),
});
const foodRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/foods/$foodId",
  component: onDemand(foodsFile, "FoodRoute"),
});
const editFoodRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/foods/$foodId/edit",
  component: onDemand(foodsFile, "EditFoodRoute"),
});
const copyFoodRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/foods/$foodId/copy",
  component: onDemand(foodsFile, "CopyFoodRoute"),
});
const newMealRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/meals/new",
  component: onDemand(foodsFile, "NewMealRoute"),
});
const mealRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/meals/$mealId",
  component: onDemand(foodsFile, "MealRoute"),
});
const editMealRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/meals/$mealId/edit",
  component: onDemand(foodsFile, "EditMealRoute"),
});
const copyMealRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/meals/$mealId/copy",
  component: onDemand(foodsFile, "CopyMealRoute"),
});
// Training (T3.13): the place, the exercise library, routines, the plan and
// settings, and Exercise library and Credits under More (feature spec §39).
const trainingFile = () => import("./pages/training/TrainingRoute");
const trainingPage = <P extends string>(path: P, name: string) =>
  createRoute({
    getParentRoute: () => rootRoute,
    path,
    component: onDemand(trainingFile, name),
  });
const trainingRoute = trainingPage("/training", "TrainingRoute");
const exercisesRoute = trainingPage("/training/exercises", "ExercisesRoute");
const newExerciseRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/training/exercises/new",
  // A new exercise may start with the name searched for, or as a copy of another.
  validateSearch: (raw: Record<string, unknown>): { name?: string; copy?: string } => ({
    ...(typeof raw.name === "string" && raw.name.length <= 200 ? { name: raw.name } : {}),
    ...(typeof raw.copy === "string" && /^(catalog|own):[0-9a-f-]{36}$/.test(raw.copy)
      ? { copy: raw.copy }
      : {}),
  }),
  component: onDemand(trainingFile, "NewExerciseRoute"),
});
const exerciseRoute = trainingPage("/training/exercises/$exerciseRef", "ExerciseRoute");
const editExerciseRoute = trainingPage(
  "/training/exercises/$exerciseRef/edit",
  "EditExerciseRoute",
);
const routinesRoute = trainingPage("/training/routines", "RoutinesRoute");
const newRoutineRoute = trainingPage("/training/routines/new", "NewRoutineRoute");
const routineRoute = trainingPage("/training/routines/$routineId", "RoutineRoute");
const editRoutineRoute = trainingPage("/training/routines/$routineId/edit", "EditRoutineRoute");
const trainingPlanRoute = trainingPage("/training/plan", "PlanRoute");
const editTrainingPlanRoute = trainingPage("/training/plan/edit", "EditPlanRoute");
const trainingSettingsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/training/settings",
  validateSearch: (raw: Record<string, unknown>): { view?: "plates" } =>
    raw.view === "plates" ? { view: "plates" } : {},
  component: onDemand(trainingFile, "TrainingSettingsRoute"),
});
// A workout, history and the waiting list (T3.14).
const STARTED_FROM = ["today", "training", "log", "history"] as const;
const workoutRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/training/workout/$workoutId",
  // Where it was started from, so "Done" returns there; and whether it was added afterwards.
  validateSearch: (
    raw: Record<string, unknown>,
  ): { from?: (typeof STARTED_FROM)[number]; added?: "1"; guide?: "1" } => ({
    ...(STARTED_FROM.includes(raw.from as never)
      ? { from: raw.from as (typeof STARTED_FROM)[number] }
      : {}),
    ...(raw.added === "1" || raw.added === 1 ? { added: "1" as const } : {}),
    // The guide (T3.15, §52): the same workout, one step at a time.
    ...(raw.guide === "1" || raw.guide === 1 ? { guide: "1" as const } : {}),
  }),
  component: onDemand(trainingFile, "WorkoutRoute"),
});
const startRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/training/start",
  validateSearch: (
    raw: Record<string, unknown>,
  ): { from?: (typeof STARTED_FROM)[number]; routine?: string } => ({
    ...(STARTED_FROM.includes(raw.from as never)
      ? { from: raw.from as (typeof STARTED_FROM)[number] }
      : {}),
    ...(typeof raw.routine === "string" && /^[0-9a-f-]{36}$/.test(raw.routine)
      ? { routine: raw.routine }
      : {}),
  }),
  component: onDemand(trainingFile, "StartRoute"),
});
const historyRoute = trainingPage("/training/history", "WorkoutHistoryRoute");
// Timers (T3.15): the kinds, or with `?kind=` one set up; a timer kept on the phone answers either.
const TIMER_KINDS = ["intervals", "every_minute", "as_many_rounds", "for_time", "steps"] as const;
const timersRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/training/timers",
  validateSearch: (raw: Record<string, unknown>): { kind?: (typeof TIMER_KINDS)[number] } =>
    TIMER_KINDS.includes(raw.kind as never)
      ? { kind: raw.kind as (typeof TIMER_KINDS)[number] }
      : {},
  component: onDemand(trainingFile, "TimersRoute"),
});
const waitingRoute = trainingPage("/training/waiting", "WaitingRoute");
// Activities, shoes, zones and the map (T3.24, feature spec §61).
const ACTIVITY_FROM = ["today", "training", "log", "history"] as const;
const addActivityRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/training/activities/new",
  // Where it was opened from, so closing returns there; `typed` opens the typed activity.
  // With a program's session (T3.25), the typed one is filled from its timer and does it.
  validateSearch: (
    raw: Record<string, unknown>,
  ): { from?: (typeof ACTIVITY_FROM)[number]; typed?: "1" } & Partial<ForSession> => ({
    ...(ACTIVITY_FROM.includes(raw.from as never)
      ? { from: raw.from as (typeof ACTIVITY_FROM)[number] }
      : {}),
    ...(raw.typed === "1" || raw.typed === 1 ? { typed: "1" as const } : {}),
    ...(forSessionOf(raw) ?? {}),
  }),
  component: onDemand(trainingFile, "AddActivityRoute"),
});
const reviewRoute = trainingPage("/training/activities/review/$fileId", "ReviewRoute");
const activityRoute = trainingPage("/training/activities/$activityId", "ActivityRoute");
const editActivityRoute = trainingPage(
  "/training/activities/$activityId/edit",
  "EditActivityRoute",
);
const zonesRoute = trainingPage("/training/settings/zones", "ZonesRoute");
const shoesRoute = trainingPage("/training/shoes", "ShoesRoute");
const newShoeRoute = trainingPage("/training/shoes/new", "NewShoeRoute");
const shoeRoute = trainingPage("/training/shoes/$shoeId", "ShoeRoute");
const editShoeRoute = trainingPage("/training/shoes/$shoeId/edit", "EditShoeRoute");
const mapSettingsRoute = trainingPage("/more/map", "MapSettingsRoute");
const weatherSettingsRoute = trainingPage("/more/weather", "WeatherSettingsRoute");
const exerciseSourcesRoute = trainingPage("/more/exercise-library", "ExerciseSourcesRoute");
const creditsRoute = trainingPage("/more/credits", "CreditsRoute");
// Fitness tests (T3.25): the list, and one test; a one-rep maximum's for one exercise.
const testsRoute = trainingPage("/training/tests", "TestsRoute");
const testRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/training/tests/$kind",
  validateSearch: (raw: Record<string, unknown>): { exercise?: string } =>
    typeof raw.exercise === "string" && /^(catalog|own):[0-9a-f-]{36}$/.test(raw.exercise)
      ? { exercise: raw.exercise }
      : {},
  component: onDemand(trainingFile, "TestRoute"),
});
// Run programs (T3.25): the list, a program and a session (`?timer=1` starts its timer).
const programsRoute = trainingPage("/training/programs", "ProgramsRoute");
const programRoute = trainingPage("/training/programs/$programKey", "ProgramRoute");
const programSessionRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/training/programs/$programKey/session/$session",
  validateSearch: (raw: Record<string, unknown>): { timer?: "1" } =>
    raw.timer === "1" || raw.timer === 1 ? { timer: "1" } : {},
  component: onDemand(trainingFile, "ProgramSessionRoute"),
});
// Goals (T1.19): the goals, their editor, presets, the weekly plan and calculation settings.
const goalsFile = () => import("./pages/goals/GoalsRoute");
const goalsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/goals",
  // Where Goals was opened from (T2.20): Today's energy card, or More.
  validateSearch: (raw: Record<string, unknown>): { from?: "today" } =>
    raw.from === "today" ? { from: "today" } : {},
  component: onDemand(goalsFile, "GoalsPage"),
});
const editGoalRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/goals/edit",
  validateSearch: validateDate,
  component: onDemand(goalsFile, "EditGoalRoute"),
});
const newPresetRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/goals/presets/new",
  component: onDemand(goalsFile, "NewPresetRoute"),
});
const presetRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/goals/presets/$presetId",
  component: onDemand(goalsFile, "PresetRoute"),
});
const weeklyPlanRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/goals/plan",
  component: onDemand(goalsFile, "WeeklyPlanPage"),
});
const calculationRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/goals/calculation",
  component: onDemand(goalsFile, "CalculationPage"),
});
// The first-run profile, offered once after the passkey prompt that follows signing up.
const firstRunRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/welcome/profile",
  component: onDemand(goalsFile, "FirstRunPage"),
});
const moreRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/more",
  component: onDemand(() => import("./pages/account/MorePage"), "MorePage"),
});
// The Food and units settings under More (T1.20).
const settingsFile = () => import("./pages/settings/SettingsPages");
const profileSettingsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/more/profile",
  component: onDemand(settingsFile, "ProfileSettingsPage"),
});
const unitsSettingsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/more/units",
  component: onDemand(settingsFile, "UnitsSettingsPage"),
});
const foodAndTrainingRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/more/food-and-training",
  component: onDemand(settingsFile, "FoodAndTrainingPage"),
});
const mealTypesSettingsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/more/meal-types",
  component: onDemand(settingsFile, "MealTypesSettingsPage"),
});
const nutrientSettingsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/more/nutrients",
  component: onDemand(settingsFile, "NutrientSettingsPage"),
});
const containersSettingsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/more/containers",
  component: onDemand(settingsFile, "ContainersSettingsPage"),
});
// Check-in (T2.18): a history for each thing, and its settings under More.
const checkInFile = () => import("./pages/check-in/CheckInRoute");
const weightHistoryRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/check-in/weight",
  component: onDemand(checkInFile, "WeightHistoryRoute"),
});
const measurementHistoryRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/check-in/measurements/$kind",
  component: onDemand(checkInFile, "MeasurementHistoryRoute"),
});
const vitalHistoryRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/check-in/vitals/$kind",
  component: onDemand(checkInFile, "VitalHistoryRoute"),
});
// T2.19: fasting, mood, mindfulness, sleep and photos. A fast, a night and
// a day's photos are opened on their list's address, with a search value.
const idSearch =
  <K extends string>(name: K) =>
  (raw: Record<string, unknown>): Partial<Record<K, string>> =>
    typeof raw[name] === "string" && raw[name] !== ""
      ? ({ [name]: raw[name] } as Partial<Record<K, string>>)
      : {};
const fastingRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/check-in/fasting",
  validateSearch: idSearch("fast"),
  component: onDemand(checkInFile, "FastingRoute"),
});
const moodRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/check-in/mood",
  component: onDemand(checkInFile, "MoodRoute"),
});
const mindfulnessRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/check-in/mindfulness",
  component: onDemand(checkInFile, "MindfulnessRoute"),
});
const timerRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/check-in/mindfulness/timer",
  component: onDemand(checkInFile, "TimerRoute"),
});
const sleepRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/check-in/sleep",
  validateSearch: idSearch("night"),
  component: onDemand(checkInFile, "SleepRoute"),
});
const photosRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/check-in/photos",
  validateSearch: (raw: Record<string, unknown>): { day?: string } =>
    typeof raw.day === "string" && /^\d{4}-\d{2}-\d{2}$/.test(raw.day) ? { day: raw.day } : {},
  component: onDemand(checkInFile, "PhotosRoute"),
});
const compareRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/check-in/photos/compare",
  component: onDemand(checkInFile, "CompareRoute"),
});
const moodTagsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/more/check-in/mood-tags",
  component: onDemand(checkInFile, "MoodTagsRoute"),
});
const whatToShowRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/more/check-in",
  validateSearch: (
    raw: Record<string, unknown>,
  ): { view?: "measurements" | "vitals" | "fasting" } =>
    raw.view === "measurements" || raw.view === "vitals" || raw.view === "fasting"
      ? { view: raw.view }
      : {},
  component: onDemand(checkInFile, "WhatToShowRoute"),
});
const categoriesRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/more/check-in/categories",
  component: onDemand(checkInFile, "CategoriesRoute"),
});
// Importing under More (T2.21): the member's imports, choosing a file, and one import.
const importFile = () => import("./pages/data/ImportRoute");
const importsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/more/import",
  component: onDemand(importFile, "ImportsPage"),
});
const importNewRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/more/import/new",
  component: onDemand(importFile, "ImportFilePage"),
});
const importRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/more/import/$importId",
  component: onDemand(importFile, "ImportRoute"),
});
// The export under More (T2.17, the rest of T2.21): the member's export.
const exportRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/more/export",
  component: onDemand(() => import("./pages/data/ExportPage"), "ExportPage"),
});
// Trends (T2.20): one range and its sections, and a section's table.
const trendsFile = () => import("./pages/trends/TrendsRoute");
const trendsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/trends",
  validateSearch: validateTrendsSearch,
  component: onDemand(trendsFile, "TrendsRoute"),
});
const trendsTableRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/trends/$section",
  validateSearch: validateTrendsSearch,
  component: onDemand(trendsFile, "TrendsTableRoute"),
});
const passkeysRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/more/passkeys",
  component: onDemand(() => import("./pages/account/PasskeysPage"), "PasskeysPage"),
});
const authenticatorRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/more/authenticator",
  component: onDemand(() => import("./pages/account/AuthenticatorPage"), "AuthenticatorPage"),
});
const passwordResetsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/more/password-resets",
  component: onDemand(() => import("./pages/account/PasswordResetsPage"), "PasswordResetsPage"),
});

const mockIndexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/mock",
  component: onDemand(() => import("./mock/MockIndex"), "MockIndex"),
});
const mockShellRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/mock/shell/$place",
  validateSearch: validateScene("shell"),
  component: onDemand(() => import("./mock/MockShell"), "MockShell"),
});
const mockTodayRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/mock/today",
  validateSearch: validateScene("today"),
  component: onDemand(() => import("./mock/MockToday"), "MockToday"),
});
const mockAllNutrientsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/mock/today/nutrients",
  validateSearch: validateScene("allNutrients"),
  component: onDemand(() => import("./mock/MockToday"), "MockAllNutrients"),
});
const mockLogRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/mock/log",
  validateSearch: validateScene("log"),
  component: onDemand(() => import("./mock/MockLog"), "MockLog"),
});
const mockScanRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/mock/scan",
  validateSearch: validateScene("scan"),
  component: onDemand(() => import("./mock/MockLog"), "MockScan"),
});
const mockFoodsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/mock/foods",
  validateSearch: validateScene("foods"),
  component: onDemand(() => import("./mock/MockFoods"), "MockFoods"),
});
const mockFoodRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/mock/food",
  validateSearch: validateScene("food"),
  component: onDemand(() => import("./mock/MockFoods"), "MockFood"),
});
const mockFoodEditorRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/mock/food-editor",
  validateSearch: validateScene("foodEditor"),
  component: onDemand(() => import("./mock/MockFoods"), "MockFoodEditor"),
});
const mockMealRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/mock/meal",
  validateSearch: validateScene("meal"),
  component: onDemand(() => import("./mock/MockFoods"), "MockMeal"),
});
const mockMealEditorRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/mock/meal-editor",
  validateSearch: validateScene("mealEditor"),
  component: onDemand(() => import("./mock/MockFoods"), "MockMealEditor"),
});
const mockGoalsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/mock/goals",
  validateSearch: validateScene("goals"),
  component: onDemand(() => import("./mock/MockGoals"), "MockGoals"),
});
const mockGoalEditorRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/mock/goal-editor",
  validateSearch: validateScene("goalEditor"),
  component: onDemand(() => import("./mock/MockGoals"), "MockGoalEditor"),
});
const mockWeeklyPlanRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/mock/weekly-plan",
  validateSearch: validateScene("weeklyPlan"),
  component: onDemand(() => import("./mock/MockGoals"), "MockWeeklyPlan"),
});
const mockCalculationRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/mock/calculation",
  validateSearch: validateScene("calculation"),
  component: onDemand(() => import("./mock/MockGoals"), "MockCalculation"),
});
const mockFirstRunRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/mock/first-run",
  validateSearch: validateScene("firstRun"),
  component: onDemand(() => import("./mock/MockGoals"), "MockFirstRun"),
});
const mockProfileSettingsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/mock/settings/profile",
  validateSearch: validateScene("profileSettings"),
  component: onDemand(() => import("./mock/MockGoals"), "MockProfileSettings"),
});
const mockUnitsSettingsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/mock/settings/units",
  validateSearch: validateScene("unitsSettings"),
  component: onDemand(() => import("./mock/MockGoals"), "MockUnitsSettings"),
});
const mockFoodAndTrainingRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/mock/settings/food-and-training",
  validateSearch: validateScene("foodAndTraining"),
  component: onDemand(() => import("./mock/MockGoals"), "MockFoodAndTraining"),
});
const mockMealTypesSettingsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/mock/settings/meal-types",
  validateSearch: validateScene("mealTypesSettings"),
  component: onDemand(() => import("./mock/MockGoals"), "MockMealTypesSettings"),
});
const mockNutrientSettingsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/mock/settings/nutrients",
  validateSearch: validateScene("nutrientSettings"),
  component: onDemand(() => import("./mock/MockGoals"), "MockNutrientSettings"),
});
const mockCheckInRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/mock/check-in",
  validateSearch: validateScene("checkIn"),
  component: onDemand(() => import("./mock/MockCheckIn"), "MockCheckIn"),
});
const mockCheckInSheetsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/mock/check-in/sheets",
  validateSearch: validateScene("checkInSheets"),
  component: onDemand(() => import("./mock/MockCheckIn"), "MockCheckInSheets"),
});
const mockCheckInHistoryRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/mock/check-in/history",
  validateSearch: validateScene("checkInHistory"),
  component: onDemand(() => import("./mock/MockCheckIn"), "MockCheckInHistory"),
});
const mockFastingRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/mock/check-in/fasting",
  validateSearch: validateScene("fasting"),
  component: onDemand(() => import("./mock/MockCheckInDay"), "MockFasting"),
});
const mockMoodRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/mock/check-in/mood",
  validateSearch: validateScene("mood"),
  component: onDemand(() => import("./mock/MockCheckInDay"), "MockMood"),
});
const mockMindfulnessRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/mock/check-in/mindfulness",
  validateSearch: validateScene("mindfulness"),
  component: onDemand(() => import("./mock/MockCheckInDay"), "MockMindfulness"),
});
const mockSleepRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/mock/check-in/sleep",
  validateSearch: validateScene("sleep"),
  component: onDemand(() => import("./mock/MockCheckInDay"), "MockSleep"),
});
const mockPhotosRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/mock/check-in/photos",
  validateSearch: validateScene("photos"),
  component: onDemand(() => import("./mock/MockCheckInDay"), "MockPhotos"),
});
const mockMoodTagsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/mock/settings/mood-tags",
  validateSearch: validateScene("moodTags"),
  component: onDemand(() => import("./mock/MockCheckInDay"), "MockMoodTags"),
});
const mockTrainingRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/mock/training",
  validateSearch: validateScene("training"),
  component: onDemand(() => import("./mock/MockTraining"), "MockTrainingPlace"),
});
const mockExercisesRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/mock/training/exercises",
  validateSearch: validateScene("exercises"),
  component: onDemand(() => import("./mock/MockTraining"), "MockExercises"),
});
const mockExerciseRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/mock/training/exercise",
  validateSearch: validateScene("exercise"),
  component: onDemand(() => import("./mock/MockTraining"), "MockExercise"),
});
const mockExerciseEditorRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/mock/training/exercise-editor",
  validateSearch: validateScene("exerciseEditor"),
  component: onDemand(() => import("./mock/MockTraining"), "MockExerciseEditor"),
});
const mockRoutinesRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/mock/training/routines",
  validateSearch: validateScene("routines"),
  component: onDemand(() => import("./mock/MockTraining"), "MockRoutines"),
});
const mockRoutineRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/mock/training/routine",
  validateSearch: validateScene("routine"),
  component: onDemand(() => import("./mock/MockTraining"), "MockRoutine"),
});
const mockRoutineEditorRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/mock/training/routine-editor",
  validateSearch: validateScene("routineEditor"),
  component: onDemand(() => import("./mock/MockTraining"), "MockRoutineEditor"),
});
const mockPlanRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/mock/training/plan",
  validateSearch: validateScene("plan"),
  component: onDemand(() => import("./mock/MockTraining"), "MockPlan"),
});
const mockPlanEditorRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/mock/training/plan-editor",
  validateSearch: validateScene("planEditor"),
  component: onDemand(() => import("./mock/MockTraining"), "MockPlanEditor"),
});
const mockTrainingPlacementRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/mock/training/placement",
  validateSearch: validateScene("trainingPlacement"),
  component: onDemand(() => import("./mock/MockTraining"), "MockTrainingPlacement"),
});
const mockExerciseLibraryRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/mock/more/exercise-library",
  validateSearch: validateScene("exerciseLibrary"),
  component: onDemand(() => import("./mock/MockTraining"), "MockExerciseLibrary"),
});
const mockCreditsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/mock/more/credits",
  validateSearch: validateScene("credits"),
  component: onDemand(() => import("./mock/MockTraining"), "MockCredits"),
});
const mockPlacementRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/mock/placement",
  validateSearch: validateScene("placement"),
  component: onDemand(() => import("./mock/MockCheckIn"), "MockPlacement"),
});
const mockTrendsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/mock/trends",
  validateSearch: validateScene("trends"),
  component: onDemand(() => import("./mock/MockTrends"), "MockTrends"),
});
const mockImportsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/mock/import",
  validateSearch: validateScene("imports"),
  component: onDemand(() => import("./mock/MockYourData"), "MockImports"),
});
const mockImportFileRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/mock/import/file",
  validateSearch: validateScene("importFile"),
  component: onDemand(() => import("./mock/MockYourData"), "MockImportFile"),
});
const mockImportMappingRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/mock/import/mapping",
  validateSearch: validateScene("importMapping"),
  component: onDemand(() => import("./mock/MockYourData"), "MockImportMapping"),
});
const mockImportReviewRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/mock/import/review",
  validateSearch: validateScene("importReview"),
  component: onDemand(() => import("./mock/MockYourData"), "MockImportReview"),
});
const mockImportJobRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/mock/import/job",
  validateSearch: validateScene("importJob"),
  component: onDemand(() => import("./mock/MockYourData"), "MockImportJob"),
});

const mockImportTrainingRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/mock/import/training",
  validateSearch: validateScene("importTraining"),
  component: onDemand(() => import("./mock/MockYourData"), "MockImportTraining"),
});
const mockExportRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/mock/export",
  validateSearch: validateScene("export"),
  component: onDemand(() => import("./mock/MockYourData"), "MockExport"),
});
const mockAdaptiveRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/mock/calculation/adaptive",
  validateSearch: validateScene("adaptive"),
  component: onDemand(() => import("./mock/MockGoals"), "MockAdaptive"),
});
const mockTrendsTableRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/mock/trends/table",
  validateSearch: validateScene("trendsTable"),
  component: onDemand(() => import("./mock/MockTrends"), "MockTrendsTable"),
});
const mockWhatToShowRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/mock/settings/check-in",
  validateSearch: validateScene("whatToShow"),
  component: onDemand(() => import("./mock/MockCheckIn"), "MockWhatToShow"),
});
const mockTimersRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/mock/training/timers",
  validateSearch: validateScene("timers"),
  component: onDemand(() => import("./mock/MockTimers"), "MockTimers"),
});
const mockTrainingSettingsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/mock/training/settings",
  validateSearch: validateScene("trainingSettings"),
  component: onDemand(() => import("./mock/MockTimers"), "MockTrainingSettings"),
});
const mockProgramsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/mock/training/programs",
  validateSearch: validateScene("programs"),
  component: onDemand(() => import("./mock/MockPrograms"), "MockPrograms"),
});
const mockProgramRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/mock/training/program",
  validateSearch: validateScene("program"),
  component: onDemand(() => import("./mock/MockPrograms"), "MockProgram"),
});
const mockProgramSessionRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/mock/training/program-session",
  validateSearch: validateScene("programSession"),
  component: onDemand(() => import("./mock/MockPrograms"), "MockProgramSession"),
});
const mockFitnessTestsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/mock/training/tests",
  validateSearch: validateScene("fitnessTests"),
  component: onDemand(() => import("./mock/MockFitnessTests"), "MockFitnessTests"),
});
const mockFitnessTestRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/mock/training/test",
  validateSearch: validateScene("fitnessTest"),
  component: onDemand(() => import("./mock/MockFitnessTests"), "MockFitnessTest"),
});
const mockExerciseEnergyRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/mock/calculation/exercise",
  validateSearch: validateScene("exerciseEnergy"),
  component: onDemand(() => import("./mock/MockExerciseEnergy"), "MockExerciseEnergy"),
});
const mockWeatherRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/mock/more/weather",
  validateSearch: validateScene("weatherSettings"),
  component: onDemand(() => import("./mock/MockWeather"), "MockWeather"),
});
const mockAlertsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/mock/training/alerts",
  validateSearch: validateScene("lockedAlerts"),
  component: onDemand(() => import("./mock/MockAlerts"), "MockAlerts"),
});
const mockTrainingTrendsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/mock/trends/training",
  validateSearch: validateScene("trainingTrends"),
  component: onDemand(() => import("./mock/MockTrainingTrends"), "MockTrainingTrends"),
});
const mockTrainingTrendsTableRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/mock/trends/training-table",
  validateSearch: validateScene("trainingTrendsTable"),
  component: onDemand(() => import("./mock/MockTrainingTrends"), "MockTrainingTrendsTable"),
});
const mockTrainingTodayRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/mock/training/today",
  validateSearch: validateScene("trainingToday"),
  component: onDemand(() => import("./mock/MockWorkout"), "MockTrainingToday"),
});
const mockStartWorkoutRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/mock/training/start",
  validateSearch: validateScene("startWorkout"),
  component: onDemand(() => import("./mock/MockWorkout"), "MockStartWorkout"),
});
const mockWorkoutRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/mock/training/workout",
  validateSearch: validateScene("workout"),
  component: onDemand(() => import("./mock/MockWorkout"), "MockWorkout"),
});
const mockWorkoutRestRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/mock/training/workout/rest",
  validateSearch: validateScene("workoutRest"),
  component: onDemand(() => import("./mock/MockWorkout"), "MockWorkoutRest"),
});
const mockWorkoutSuggestionsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/mock/training/workout/suggestions",
  validateSearch: validateScene("workoutSuggestions"),
  component: onDemand(() => import("./mock/MockWorkout"), "MockWorkoutSuggestions"),
});
const mockWorkoutPlatesRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/mock/training/workout/plates",
  validateSearch: validateScene("workoutPlates"),
  component: onDemand(() => import("./mock/MockWorkout"), "MockWorkoutPlates"),
});
const mockWorkoutFinishRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/mock/training/workout/finish",
  validateSearch: validateScene("workoutFinish"),
  component: onDemand(() => import("./mock/MockWorkout"), "MockWorkoutFinish"),
});
const mockWorkoutSyncRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/mock/training/workout/sync",
  validateSearch: validateScene("workoutSync"),
  component: onDemand(() => import("./mock/MockWorkout"), "MockWorkoutSync"),
});
const mockGuideRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/mock/training/guide",
  validateSearch: validateScene("guide"),
  component: onDemand(() => import("./mock/MockWorkout"), "MockGuide"),
});
const mockWorkoutHistoryRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/mock/training/history",
  validateSearch: validateScene("workoutHistory"),
  component: onDemand(() => import("./mock/MockWorkout"), "MockWorkoutHistory"),
});
const mockExerciseRecordsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/mock/training/exercise-records",
  validateSearch: validateScene("exerciseRecords"),
  component: onDemand(() => import("./mock/MockWorkout"), "MockExerciseRecords"),
});
const mockWaitingRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/mock/training/waiting",
  validateSearch: validateScene("waiting"),
  component: onDemand(() => import("./mock/MockWorkout"), "MockWaiting"),
});
const mockCategoriesRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/mock/settings/categories",
  validateSearch: validateScene("categories"),
  component: onDemand(() => import("./mock/MockCheckIn"), "MockCategories"),
});
const mockContainersSettingsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/mock/settings/containers",
  validateSearch: validateScene("containersSettings"),
  component: onDemand(() => import("./mock/MockGoals"), "MockContainersSettings"),
});
const mockPasskeysRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/mock/passkeys",
  validateSearch: validateScene("passkeys"),
  component: onDemand(() => import("./mock/MockShell"), "MockPasskeys"),
});
const mockAuthenticatorRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/mock/authenticator",
  validateSearch: validateScene("authenticator"),
  component: onDemand(() => import("./mock/MockShell"), "MockAuthenticator"),
});
const mockSignInRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/mock/sign-in",
  validateSearch: validateScene("signIn"),
  component: onDemand(() => import("./mock/MockSignIn"), "MockSignIn"),
});
const mockInvitationRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/mock/invitation",
  validateSearch: validateScene("invitation"),
  component: onDemand(() => import("./mock/MockSignIn"), "MockInvitation"),
});
const mockPasskeyPromptRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/mock/passkey-prompt",
  validateSearch: validateScene("passkeyPrompt"),
  component: onDemand(() => import("./mock/MockSignIn"), "MockPasskeyPrompt"),
});
const mockResetPasswordRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/mock/reset-password",
  validateSearch: validateScene("resetPassword"),
  component: onDemand(() => import("./mock/MockSignIn"), "MockResetPassword"),
});

const mockPasswordResetsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/mock/password-resets",
  validateSearch: validateScene("passwordResets"),
  component: onDemand(() => import("./mock/MockShell"), "MockPasswordResets"),
});
const mockHouseholdRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/mock/household",
  validateSearch: validateScene("household"),
  component: onDemand(() => import("./mock/MockHousehold"), "MockHousehold"),
});
const mockInviteRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/mock/invite",
  validateSearch: validateScene("invite"),
  component: onDemand(() => import("./mock/MockHousehold"), "MockInvite"),
});
const mockProvidersRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/mock/providers",
  validateSearch: validateScene("providers"),
  component: onDemand(() => import("./mock/MockHousehold"), "MockProviderSettings"),
});
const mockMemberRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/mock/member",
  validateSearch: validateScene("member"),
  component: onDemand(() => import("./mock/MockHousehold"), "MockMember"),
});

const resetPasswordRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/reset-password",
  component: onDemand(() => import("./pages/sign-in/ResetPasswordPage"), "ResetPasswordPage"),
});
const householdRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/more/household",
  component: onDemand(() => import("./pages/household/HouseholdPage"), "HouseholdPage"),
});
const inviteRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/more/household/invite",
  component: onDemand(() => import("./pages/household/InvitePage"), "InvitePage"),
});
const providerSettingsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/more/providers",
  component: onDemand(
    () => import("./pages/household/ProviderSettingsPage"),
    "ProviderSettingsPage",
  ),
});
const memberRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/more/household/$memberId",
  component: onDemand(() => import("./pages/household/MemberPage"), "MemberPage"),
});

// T3.21's activity mocks.
const mockActivityTodayRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/mock/training/activities/today",
  validateSearch: validateScene("activityToday"),
  component: onDemand(() => import("./mock/MockActivities"), "MockActivityToday"),
});
const mockActivityHistoryRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/mock/training/activities/history",
  validateSearch: validateScene("activityHistory"),
  component: onDemand(() => import("./mock/MockActivities"), "MockActivityHistory"),
});
const mockActivityAddRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/mock/training/activities/add",
  validateSearch: validateScene("activityAdd"),
  component: onDemand(() => import("./mock/MockActivities"), "MockActivityAdd"),
});
const mockActivityReviewRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/mock/training/activities/review",
  validateSearch: validateScene("activityReview"),
  component: onDemand(() => import("./mock/MockActivities"), "MockActivityReview"),
});
const mockActivityRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/mock/training/activities/activity",
  validateSearch: validateScene("activity"),
  component: onDemand(() => import("./mock/MockActivities"), "MockActivity"),
});
const mockActivityTrackRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/mock/training/activities/track",
  validateSearch: validateScene("activityTrack"),
  component: onDemand(() => import("./mock/MockActivities"), "MockActivityTrack"),
});
const mockActivityEditorRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/mock/training/activities/editor",
  validateSearch: validateScene("activityEditor"),
  component: onDemand(() => import("./mock/MockActivities"), "MockActivityEditor"),
});
const mockZonesRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/mock/training/zones",
  validateSearch: validateScene("zones"),
  component: onDemand(() => import("./mock/MockActivities"), "MockZones"),
});
const mockShoesRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/mock/training/shoes",
  validateSearch: validateScene("shoes"),
  component: onDemand(() => import("./mock/MockActivities"), "MockShoes"),
});
const mockShoeRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/mock/training/shoes/pair",
  validateSearch: validateScene("shoe"),
  component: onDemand(() => import("./mock/MockActivities"), "MockShoe"),
});
const mockMapSettingsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/mock/more/map",
  validateSearch: validateScene("mapSettings"),
  component: onDemand(() => import("./mock/MockActivities"), "MockMapSettings"),
});
const routeTree = rootRoute.addChildren([
  homeRoute,
  signInRoute,
  invitationRoute,
  passkeyPromptRoute,
  todayRoute,
  allNutrientsRoute,
  logRoute,
  scanRoute,
  foodsRoute,
  newFoodRoute,
  foodRoute,
  editFoodRoute,
  copyFoodRoute,
  newMealRoute,
  mealRoute,
  editMealRoute,
  copyMealRoute,
  trainingRoute,
  exercisesRoute,
  newExerciseRoute,
  exerciseRoute,
  editExerciseRoute,
  routinesRoute,
  newRoutineRoute,
  routineRoute,
  editRoutineRoute,
  trainingPlanRoute,
  editTrainingPlanRoute,
  trainingSettingsRoute,
  workoutRoute,
  startRoute,
  historyRoute,
  timersRoute,
  waitingRoute,
  addActivityRoute,
  reviewRoute,
  activityRoute,
  editActivityRoute,
  zonesRoute,
  shoesRoute,
  newShoeRoute,
  shoeRoute,
  editShoeRoute,
  mapSettingsRoute,
  weatherSettingsRoute,
  exerciseSourcesRoute,
  creditsRoute,
  testsRoute,
  testRoute,
  programsRoute,
  programRoute,
  programSessionRoute,
  goalsRoute,
  editGoalRoute,
  newPresetRoute,
  presetRoute,
  weeklyPlanRoute,
  calculationRoute,
  firstRunRoute,
  moreRoute,
  profileSettingsRoute,
  unitsSettingsRoute,
  foodAndTrainingRoute,
  mealTypesSettingsRoute,
  nutrientSettingsRoute,
  containersSettingsRoute,
  trendsRoute,
  trendsTableRoute,
  weightHistoryRoute,
  measurementHistoryRoute,
  vitalHistoryRoute,
  whatToShowRoute,
  categoriesRoute,
  importsRoute,
  importNewRoute,
  importRoute,
  exportRoute,
  fastingRoute,
  moodRoute,
  mindfulnessRoute,
  timerRoute,
  sleepRoute,
  photosRoute,
  compareRoute,
  moodTagsRoute,
  passkeysRoute,
  authenticatorRoute,
  passwordResetsRoute,
  resetPasswordRoute,
  householdRoute,
  providerSettingsRoute,
  inviteRoute,
  memberRoute,
  mockIndexRoute,
  mockShellRoute,
  mockTodayRoute,
  mockAllNutrientsRoute,
  mockLogRoute,
  mockScanRoute,
  mockFoodsRoute,
  mockFoodRoute,
  mockFoodEditorRoute,
  mockMealRoute,
  mockMealEditorRoute,
  mockGoalsRoute,
  mockGoalEditorRoute,
  mockWeeklyPlanRoute,
  mockCalculationRoute,
  mockFirstRunRoute,
  mockProfileSettingsRoute,
  mockUnitsSettingsRoute,
  mockFoodAndTrainingRoute,
  mockMealTypesSettingsRoute,
  mockNutrientSettingsRoute,
  mockContainersSettingsRoute,
  mockCheckInRoute,
  mockCheckInSheetsRoute,
  mockCheckInHistoryRoute,
  mockFastingRoute,
  mockMoodRoute,
  mockMindfulnessRoute,
  mockSleepRoute,
  mockPhotosRoute,
  mockMoodTagsRoute,
  mockPlacementRoute,
  mockTrendsRoute,
  mockTrendsTableRoute,
  mockImportsRoute,
  mockImportFileRoute,
  mockImportMappingRoute,
  mockImportReviewRoute,
  mockImportJobRoute,
  mockImportTrainingRoute,
  mockExportRoute,
  mockTrainingRoute,
  mockExercisesRoute,
  mockExerciseRoute,
  mockExerciseEditorRoute,
  mockRoutinesRoute,
  mockRoutineRoute,
  mockRoutineEditorRoute,
  mockPlanRoute,
  mockPlanEditorRoute,
  mockTrainingPlacementRoute,
  mockExerciseLibraryRoute,
  mockCreditsRoute,
  mockAdaptiveRoute,
  mockWhatToShowRoute,
  mockCategoriesRoute,
  mockTimersRoute,
  mockTrainingSettingsRoute,
  mockProgramsRoute,
  mockProgramRoute,
  mockProgramSessionRoute,
  mockFitnessTestsRoute,
  mockFitnessTestRoute,
  mockExerciseEnergyRoute,
  mockWeatherRoute,
  mockAlertsRoute,
  mockTrainingTrendsRoute,
  mockTrainingTrendsTableRoute,
  mockTrainingTodayRoute,
  mockStartWorkoutRoute,
  mockWorkoutRoute,
  mockWorkoutRestRoute,
  mockWorkoutSuggestionsRoute,
  mockWorkoutPlatesRoute,
  mockWorkoutFinishRoute,
  mockWorkoutSyncRoute,
  mockGuideRoute,
  mockWorkoutHistoryRoute,
  mockExerciseRecordsRoute,
  mockWaitingRoute,
  mockActivityTodayRoute,
  mockActivityHistoryRoute,
  mockActivityAddRoute,
  mockActivityReviewRoute,
  mockActivityRoute,
  mockActivityTrackRoute,
  mockActivityEditorRoute,
  mockZonesRoute,
  mockShoesRoute,
  mockShoeRoute,
  mockMapSettingsRoute,
  mockPasskeysRoute,
  mockAuthenticatorRoute,
  mockSignInRoute,
  mockInvitationRoute,
  mockPasskeyPromptRoute,
  mockResetPasswordRoute,
  mockPasswordResetsRoute,
  mockHouseholdRoute,
  mockInviteRoute,
  mockMemberRoute,
  mockProvidersRoute,
]);

/** Builds the router. Tests pass a memory history to start at a chosen address. */
export function createAppRouter(history?: RouterHistory) {
  return createRouter({ routeTree, history });
}

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof createAppRouter>;
  }
}
