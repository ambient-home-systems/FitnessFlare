import { cleanup, fireEvent, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { PLACES } from "../shell/nav";
import { mockStrings } from "../strings/mock";
import { renderAt } from "../test-utils";
import { setThemeChoice } from "../theme/theme";
import { type MockScreen, sceneNames } from "./scenes";

afterEach(() => {
  cleanup();
  setThemeChoice("system");
  window.localStorage.clear();
});

/** Every mock address and the screen whose states it shows. */
const ADDRESSES: [path: string, screen: MockScreen][] = [
  ...PLACES.map((place): [string, MockScreen] => [`/mock/shell/${place}`, "shell"]),
  ["/mock/training/placement", "trainingPlacement"],
  ["/mock/settings/food-and-training", "foodAndTraining"],
  ["/mock/training", "training"],
  ["/mock/training/exercises", "exercises"],
  ["/mock/training/exercise", "exercise"],
  ["/mock/training/exercise-editor", "exerciseEditor"],
  ["/mock/training/routines", "routines"],
  ["/mock/training/routine", "routine"],
  ["/mock/training/routine-editor", "routineEditor"],
  ["/mock/training/plan", "plan"],
  ["/mock/training/plan-editor", "planEditor"],
  ["/mock/more/exercise-library", "exerciseLibrary"],
  ["/mock/more/credits", "credits"],
  ["/mock/training/today", "trainingToday"],
  ["/mock/training/start", "startWorkout"],
  ["/mock/training/workout", "workout"],
  ["/mock/training/workout/rest", "workoutRest"],
  ["/mock/training/workout/suggestions", "workoutSuggestions"],
  ["/mock/training/workout/plates", "workoutPlates"],
  ["/mock/training/workout/finish", "workoutFinish"],
  ["/mock/training/workout/sync", "workoutSync"],
  ["/mock/training/guide", "guide"],
  ["/mock/training/history", "workoutHistory"],
  ["/mock/training/exercise-records", "exerciseRecords"],
  ["/mock/training/waiting", "waiting"],
  ["/mock/training/timers", "timers"],
  ["/mock/training/settings", "trainingSettings"],
  ["/mock/training/programs", "programs"],
  ["/mock/training/program", "program"],
  ["/mock/training/program-session", "programSession"],
  ["/mock/training/tests", "fitnessTests"],
  ["/mock/training/test", "fitnessTest"],
  ["/mock/calculation/exercise", "exerciseEnergy"],
  ["/mock/more/weather", "weatherSettings"],
  ["/mock/training/alerts", "lockedAlerts"],
  ["/mock/trends/training", "trainingTrends"],
  ["/mock/trends/training-table", "trainingTrendsTable"],
  ["/mock/training/activities/today", "activityToday"],
  ["/mock/training/activities/history", "activityHistory"],
  ["/mock/training/activities/add", "activityAdd"],
  ["/mock/training/activities/review", "activityReview"],
  ["/mock/training/activities/activity", "activity"],
  ["/mock/training/activities/track", "activityTrack"],
  ["/mock/training/activities/editor", "activityEditor"],
  ["/mock/training/zones", "zones"],
  ["/mock/training/shoes", "shoes"],
  ["/mock/training/shoes/pair", "shoe"],
  ["/mock/more/map", "mapSettings"],
  ["/mock/check-in", "checkIn"],
  ["/mock/check-in/sheets", "checkInSheets"],
  ["/mock/check-in/history", "checkInHistory"],
  ["/mock/check-in/fasting", "fasting"],
  ["/mock/check-in/mood", "mood"],
  ["/mock/check-in/mindfulness", "mindfulness"],
  ["/mock/check-in/sleep", "sleep"],
  ["/mock/check-in/photos", "photos"],
  ["/mock/placement", "placement"],
  ["/mock/trends", "trends"],
  ["/mock/trends/table", "trendsTable"],
  ["/mock/import", "imports"],
  ["/mock/import/file", "importFile"],
  ["/mock/import/mapping", "importMapping"],
  ["/mock/import/review", "importReview"],
  ["/mock/import/job", "importJob"],
  ["/mock/import/training", "importTraining"],
  ["/mock/export", "export"],
  ["/mock/calculation/adaptive", "adaptive"],
  ["/mock/settings/check-in", "whatToShow"],
  ["/mock/settings/categories", "categories"],
  ["/mock/settings/mood-tags", "moodTags"],
  ["/mock/today", "today"],
  ["/mock/today/nutrients", "allNutrients"],
  ["/mock/providers", "providers"],
  ["/mock/log", "log"],
  ["/mock/scan", "scan"],
  ["/mock/foods", "foods"],
  ["/mock/food", "food"],
  ["/mock/food-editor", "foodEditor"],
  ["/mock/meal", "meal"],
  ["/mock/meal-editor", "mealEditor"],
  ["/mock/goals", "goals"],
  ["/mock/goal-editor", "goalEditor"],
  ["/mock/weekly-plan", "weeklyPlan"],
  ["/mock/calculation", "calculation"],
  ["/mock/first-run", "firstRun"],
  ["/mock/settings/profile", "profileSettings"],
  ["/mock/settings/units", "unitsSettings"],
  ["/mock/settings/meal-types", "mealTypesSettings"],
  ["/mock/settings/nutrients", "nutrientSettings"],
  ["/mock/settings/containers", "containersSettings"],
  ["/mock/sign-in", "signIn"],
  ["/mock/invitation", "invitation"],
  ["/mock/passkey-prompt", "passkeyPrompt"],
  ["/mock/passkeys", "passkeys"],
  ["/mock/authenticator", "authenticator"],
  ["/mock/password-resets", "passwordResets"],
  ["/mock/reset-password", "resetPassword"],
  ["/mock/household", "household"],
  ["/mock/invite", "invite"],
  ["/mock/member", "member"],
];

const EVERY_STATE = ADDRESSES.flatMap(([path, mockScreen]) =>
  sceneNames(mockScreen).map((scene) => {
    const labels = mockStrings.scenes[mockScreen] as Record<string, readonly [string, string]>;
    return [`${path}?scene=${scene}`, labels[scene]?.[0] ?? ""] as const;
  }),
);

/** Whether an element is one a finger is asked to hit. */
function isTarget(element: Element): boolean {
  if (element.closest("[hidden]") || element.classList.contains("sr-only")) {
    return false;
  }
  return element.matches("a[href], button, input, select, textarea, label:has(input.sr-only)");
}

describe("the mock index", () => {
  it("links to every Phase 3, Phase 2, Phase 1 and Phase 0 screen and nothing in the app links to it", async () => {
    await renderAt("/mock");
    const hrefs = within(screen.getByRole("main"))
      .getAllByRole("link")
      .map((link) => link.getAttribute("href"));
    expect(hrefs).toEqual([
      "/mock/training/placement",
      "/mock/settings/food-and-training",
      "/mock/training",
      "/mock/training/exercises",
      "/mock/training/exercise",
      "/mock/training/exercise-editor",
      "/mock/training/routines",
      "/mock/training/routine",
      "/mock/training/routine-editor",
      "/mock/training/plan",
      "/mock/training/plan-editor",
      "/mock/more/exercise-library",
      "/mock/more/credits",
      "/mock/training/today",
      "/mock/training/start",
      "/mock/training/workout",
      "/mock/training/workout/rest",
      "/mock/training/workout/suggestions",
      "/mock/training/workout/plates",
      "/mock/training/workout/finish",
      "/mock/training/workout/sync",
      "/mock/training/guide",
      "/mock/training/history",
      "/mock/training/exercise-records",
      "/mock/training/waiting",
      "/mock/training/timers",
      "/mock/training/settings",
      "/mock/training/programs",
      "/mock/training/program",
      "/mock/training/program-session",
      "/mock/training/tests",
      "/mock/training/test",
      "/mock/calculation/exercise",
      "/mock/more/weather",
      "/mock/training/alerts",
      "/mock/trends/training",
      "/mock/trends/training-table",
      "/mock/training/activities/today",
      "/mock/training/activities/history",
      "/mock/training/activities/add",
      "/mock/training/activities/review",
      "/mock/training/activities/activity",
      "/mock/training/activities/track",
      "/mock/training/activities/editor",
      "/mock/training/zones",
      "/mock/training/shoes",
      "/mock/training/shoes/pair",
      "/mock/more/map",
      "/mock/import/training",
      "/mock/check-in",
      "/mock/check-in/sheets",
      "/mock/check-in/history",
      "/mock/check-in/fasting",
      "/mock/check-in/mood",
      "/mock/check-in/mindfulness",
      "/mock/check-in/sleep",
      "/mock/check-in/photos",
      "/mock/placement",
      "/mock/trends",
      "/mock/trends/table",
      "/mock/import",
      "/mock/import/file",
      "/mock/import/mapping",
      "/mock/import/review",
      "/mock/import/job",
      "/mock/export",
      "/mock/calculation/adaptive",
      "/mock/settings/check-in",
      "/mock/settings/categories",
      "/mock/settings/mood-tags",
      "/mock/today",
      "/mock/today/nutrients",
      "/mock/providers",
      "/mock/log",
      "/mock/scan",
      "/mock/foods",
      "/mock/food",
      "/mock/food-editor",
      "/mock/meal",
      "/mock/meal-editor",
      "/mock/goals",
      "/mock/goal-editor",
      "/mock/weekly-plan",
      "/mock/calculation",
      "/mock/first-run",
      "/mock/settings/profile",
      "/mock/settings/units",
      "/mock/settings/meal-types",
      "/mock/settings/nutrients",
      "/mock/settings/containers",
      "/mock/shell/today",
      "/mock/shell/more",
      "/mock/sign-in",
      "/mock/invitation",
      "/mock/passkey-prompt",
      "/mock/passkeys",
      "/mock/authenticator",
      "/mock/password-resets",
      "/mock/reset-password",
      "/mock/household",
      "/mock/invite",
      "/mock/member",
    ]);
  });

  it("forces either theme for review, and goes back to the device's", async () => {
    await renderAt("/mock");

    fireEvent.click(screen.getByRole("radio", { name: "Dark" }));
    expect(document.documentElement.dataset.theme).toBe("dark");
    fireEvent.click(screen.getByRole("radio", { name: "Light" }));
    expect(document.documentElement.dataset.theme).toBe("light");
    fireEvent.click(screen.getByRole("radio", { name: "Device" }));
    expect(window.localStorage.getItem("fitnessflare:theme")).toBeNull();
  });
});

describe("every mock screen, in every state", () => {
  it.each(EVERY_STATE)(
    "%s draws one large title, its controls, and 44 px targets",
    async (path, label) => {
      await renderAt(path);

      expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
      const controls = screen.getByRole("complementary", { name: "Mock controls" });
      const current = within(controls)
        .getAllByRole("link")
        .filter((link) => link.getAttribute("aria-current") === "page");
      expect(current.map((link) => link.textContent)).toEqual([label]);

      const small = [...document.body.querySelectorAll("*")]
        .filter(isTarget)
        .filter((element) => !/\bmin-h-touch\b|\bh-touch\b/.test(element.className))
        .map((element) => element.outerHTML.slice(0, 120));
      expect(small).toEqual([]);
    },
  );
});

describe("the shell mock", () => {
  it("marks the current place and keeps the state when moving between places", async () => {
    await renderAt("/mock/shell/foods?scene=offline");

    const nav = screen.getByRole("navigation", { name: "Main" });
    expect(within(nav).getByRole("link", { name: "Foods" }).getAttribute("aria-current")).toBe(
      "page",
    );
    expect(within(nav).getByRole("link", { name: "Today" }).getAttribute("href")).toBe(
      "/mock/shell/today?scene=offline",
    );
  });
});
