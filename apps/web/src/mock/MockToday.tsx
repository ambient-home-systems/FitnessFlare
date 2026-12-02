import { addDays, type LocalDate } from "@fitnessflare/schema";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { AllNutrientsScreen } from "../pages/today/AllNutrientsScreen";
import { DateStepper } from "../pages/today/DayParts";
import {
  copyMealsOf,
  TodayScreen,
  type TodaySheet,
  type TodayUndo,
  todayTitle,
} from "../pages/today/TodayScreen";
import type { TodayDay } from "../pages/today/types";
import { AppShell } from "../shell/AppShell";
import { strings } from "../strings";
import { me, shellLinks } from "./data";
import { MockControls } from "./MockControls";
import { parseScene, type SceneOf, sceneSearch } from "./scenes";
import { MOCK_DAYS, MOCK_TODAY, OATS_ID, STIR_FRY_ID, YESTERDAY_MEALS } from "./today";

type Scene = SceneOf<"today">;

/** The day each state draws. */
function dayFor(scene: Scene): TodayDay | "loading" | "failed" {
  switch (scene) {
    case "loading":
      return "loading";
    case "error":
      return "failed";
    case "full":
    case "meal-open":
      return MOCK_DAYS.full;
    case "new-member":
      return MOCK_DAYS.newMember;
    case "empty":
      return MOCK_DAYS.empty;
    case "on-target":
      return MOCK_DAYS.onTarget;
    case "over":
      return MOCK_DAYS.over;
    case "limit":
      return MOCK_DAYS.limit;
    case "behind-no-suggestion":
      return MOCK_DAYS.middayNoSuggestion;
    case "past":
      return MOCK_DAYS.past;
    case "future":
      return MOCK_DAYS.future;
    case "weekday":
      return MOCK_DAYS.weekday;
    case "water-no-goal":
      return MOCK_DAYS.waterNoGoal;
    case "water-reached":
      return MOCK_DAYS.waterReached;
    case "kilojoules":
      return MOCK_DAYS.kilojoules;
    case "breakdown-floor":
      return MOCK_DAYS.floor;
    case "breakdown-typed":
      return MOCK_DAYS.typed;
    default:
      return MOCK_DAYS.midday;
  }
}

/** The sheet each state has open. */
function sheetFor(scene: Scene): TodaySheet | null {
  switch (scene) {
    case "entry":
      return { kind: "entry", id: OATS_ID, status: "ready" };
    case "entry-saving":
      return { kind: "entry", id: OATS_ID, status: "saving" };
    case "entry-failed":
      return { kind: "entry", id: OATS_ID, status: "failed" };
    case "entry-conflict":
      return { kind: "entry", id: OATS_ID, status: "conflict" };
    case "entry-discard":
      return { kind: "entry", id: OATS_ID, status: "ready", confirmDiscard: true };
    case "water-other":
      return { kind: "water" };
    case "water-entries":
      return { kind: "waterEntries" };
    case "copy":
      return {
        kind: "copy",
        from: addDays(MOCK_TODAY, -1),
        meals: copyMealsOf({ ...MOCK_DAYS.past, meals: YESTERDAY_MEALS }),
        status: "ready",
      };
    case "breakdown":
    case "breakdown-floor":
    case "breakdown-typed":
      return { kind: "breakdown" };
    default:
      return null;
  }
}

function undoFor(scene: Scene): TodayUndo | null {
  if (scene === "deleted") {
    return { kind: "entry", name: "Banana" };
  }
  if (scene === "water-added") {
    return { kind: "water", ml: MOCK_DAYS.midday.water.containers[0]?.sizeMl ?? 0 };
  }
  return null;
}

/** Where each state's stepper leads: the scene for the day before or after, as near as the mock has. */
function stepTo(date: LocalDate): Scene {
  const from = MOCK_TODAY;
  if (date === from) return "midday";
  if (date === addDays(from, -1)) return "past";
  if (date === addDays(from, 1)) return "future";
  return "weekday";
}

/** Today, in each of its states (feature spec §3.9). */
export function MockToday() {
  const search = useSearch({ strict: false }) as { scene?: string };
  const scene = parseScene("today", search.scene);
  const navigate = useNavigate();
  const path = "/mock/today";
  const go = (next: Scene) =>
    navigate({ to: path, search: sceneSearch("today", next), replace: true });
  const day = dayFor(scene);
  const date = typeof day === "object" ? day.date : MOCK_TODAY;
  const at = (next: Scene) => ({ to: path, search: sceneSearch("today", next) });
  const offline = scene === "offline";
  const close = () => go("midday");

  return (
    <AppShell
      key={scene}
      place="today"
      title={todayTitle(date, MOCK_TODAY)}
      headerExtra={
        <DateStepper
          date={date}
          isToday={date === MOCK_TODAY}
          links={{
            previous: at(stepTo(addDays(date, -1))),
            next: at(stepTo(addDays(date, 1))),
            today: at("midday"),
          }}
          onPick={(picked) => go(stepTo(picked))}
        />
      }
      me={{ name: me.member.displayName }}
      links={{ ...shellLinks({}), today: at("midday") }}
      signInAgain={scene === "signed-out" ? "/mock/sign-in" : undefined}
      offline={offline}
    >
      <TodayScreen
        day={day}
        offline={offline}
        sheet={sheetFor(scene)}
        undo={undoFor(scene)}
        openMeals={scene === "meal-open" ? [STIR_FRY_ID] : []}
        links={{
          addFood: () => ({ to: "/mock/shell/log" }),
          profile: { to: "/mock/shell/goals" },
          goal: { to: "/mock/shell/goals" },
          dayGoal: { to: "/mock/shell/goals" },
          allNutrients: { to: "/mock/today/nutrients" },
          food: () => ({ to: "/mock/shell/foods" }),
        }}
        actions={{
          onRetry: () => go("midday"),
          onOpenSheet: (sheet) => {
            if (sheet.kind === "entry") go(sheet.confirmDiscard ? "entry-discard" : "entry");
            else if (sheet.kind === "water") go("water-other");
            else if (sheet.kind === "waterEntries") go("water-entries");
            else if (sheet.kind === "copy") go("copy");
            else go("breakdown");
          },
          onCloseSheet: close,
          onSaveEntry: () => go("entry-saving"),
          onDeleteEntry: () => go("deleted"),
          onDeleteMeal: () => go("deleted"),
          onAddWater: () => go("water-added"),
          onWaterAmount: () => go("water-added"),
          onDeleteWater: () => go("water-entries"),
          onCopyFrom: () => go("copy"),
          onCopy: () => go("full"),
          onUndo: () => go("midday"),
          onKeepEditing: () => go("entry"),
        }}
      />
      <MockControls screen="today" scene={scene} path={path} />
    </AppShell>
  );
}

/** All nutrients, from Today's nutrients card. */
export function MockAllNutrients() {
  const search = useSearch({ strict: false }) as { scene?: string };
  const scene = parseScene("allNutrients", search.scene);
  const navigate = useNavigate();
  const path = "/mock/today/nutrients";
  const day =
    scene === "loading"
      ? "loading"
      : scene === "error"
        ? "failed"
        : scene === "empty"
          ? MOCK_DAYS.empty
          : MOCK_DAYS.midday;
  return (
    <AppShell
      key={scene}
      place="today"
      title={strings.today.allNutrients.title}
      back={{ label: strings.today.allNutrients.back, target: { to: "/mock/today" } }}
      me={{ name: me.member.displayName }}
      links={{ ...shellLinks({}), today: { to: "/mock/today" } }}
      offline={scene === "offline"}
    >
      <AllNutrientsScreen
        day={day}
        onRetry={() => navigate({ to: path, search: {}, replace: true })}
      />
      <MockControls screen="allNutrients" scene={scene} path={path} />
    </AppShell>
  );
}
