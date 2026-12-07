import { useNavigate, useSearch } from "@tanstack/react-router";
import { useState } from "react";
import { draftOf, FoodEditorScreen } from "../pages/foods/FoodEditorScreen";
import { DeleteSheet, FoodScreen } from "../pages/foods/FoodScreen";
import {
  filterLibrary,
  type LibraryFilter,
  type LibraryKind,
  LibraryScreen,
} from "../pages/foods/LibraryScreen";
import { MealEditorScreen } from "../pages/foods/MealEditorScreen";
import { MealLogSheet, MealScreen } from "../pages/foods/MealScreen";
import type { LibraryFood, Meal } from "../pages/foods/types";
import { LogSheet } from "../pages/log/LogSheet";
import { AppShell } from "../shell/AppShell";
import { strings } from "../strings";
import type { Target } from "../ui/AppLink";
import { me, shellLinks } from "./data";
import {
  BRUNCH_FOR_TWO,
  isPrivateFood,
  LIBRARY,
  LIBRARY_FOODS,
  LUNCHBOX,
  MEALS,
  OVERNIGHT_OATS,
  PICNIC_BOX,
  SNACK_PLATE,
  STIR_FRY,
  SUNDAY_BRUNCH,
} from "./foods";
import { LOG_TARGET, LOG_UNITS, MEAL_OPTIONS } from "./log";
import { MockControls } from "./MockControls";
import { type MockScreen, parseScene, type SceneOf, sceneSearch } from "./scenes";
import { NUTRIENT_SETTINGS } from "./today";

const t = strings.foods;
const LINKS = {
  ...shellLinks({}),
  today: { to: "/mock/today" },
  log: { to: "/mock/log" },
  foods: { to: "/mock/foods" },
};
/** A mock address's search part, opening on a scene, or on the first one. */
const sceneOf = (scene?: string): Record<string, string> => (scene ? { scene } : {});

const BACK = { label: t.item.back, target: { to: "/mock/foods" } };

function useScene<S extends MockScreen>(screen: S, path: string) {
  const search = useSearch({ strict: false }) as { scene?: string };
  const scene = parseScene(screen, search.scene);
  const navigate = useNavigate();
  const go = (next: SceneOf<S>) =>
    navigate({ to: path, search: sceneSearch(screen, next), replace: true });
  const at = (next: SceneOf<S>): Target => ({ to: path, search: sceneSearch(screen, next) });
  return { scene, go, at };
}

/** The Foods place, in each of its states (feature spec §7). */
export function MockFoods() {
  const { scene } = useScene("foods", "/mock/foods");
  return <MockFoodsScene key={scene} scene={scene} />;
}

function MockFoodsScene({ scene }: { scene: SceneOf<"foods"> }) {
  const [kind, setKind] = useState<LibraryKind>(scene === "meals" ? "meals" : "foods");
  const [filter, setFilter] = useState<LibraryFilter>(
    scene === "yours" || scene === "household" || scene === "favourites" ? scene : "all",
  );
  const [query, setQuery] = useState(scene === "search-none" ? "sourdough" : "");
  const empty = scene === "empty";
  const state = scene === "loading" ? "loading" : scene === "error" ? "failed" : null;
  return (
    <AppShell
      place="foods"
      title={t.library.title}
      me={{ name: me.member.displayName }}
      links={LINKS}
      offline={scene === "offline"}
    >
      <LibraryScreen
        kind={kind}
        filter={filter}
        query={query}
        foods={
          state ?? (empty ? [] : filterLibrary(LIBRARY_FOODS, (f) => f.food.name, filter, query))
        }
        meals={state ?? (empty ? [] : filterLibrary(MEALS, (m) => m.name, filter, query))}
        unit={LOG_UNITS.energy}
        links={{
          newFood: { to: "/mock/food-editor" },
          newMeal: { to: "/mock/meal-editor", search: { scene: "new" } },
          food: (id) => ({
            to: "/mock/food",
            search: sceneOf(
              id === LIBRARY.banana.id
                ? "household"
                : id === LIBRARY.oatcakes.id
                  ? "private"
                  : id === LIBRARY.oatMilk.id
                    ? "note"
                    : undefined,
            ),
          }),
          meal: (id) => ({
            to: "/mock/meal",
            search: sceneOf(
              id === SUNDAY_BRUNCH.id || id === BRUNCH_FOR_TWO.id
                ? "nested"
                : id === LUNCHBOX.id
                  ? "unavailable"
                  : id === OVERNIGHT_OATS.id
                    ? "household"
                    : undefined,
            ),
          }),
        }}
        onKind={setKind}
        onFilter={setFilter}
        onQuery={setQuery}
        onRetry={() => {}}
      />
      <MockControls screen="foods" scene={scene} path="/mock/foods" />
    </AppShell>
  );
}

/** One food, opened (feature spec §7). */
export function MockFood() {
  const { scene, go } = useScene("food", "/mock/food");
  const food: LibraryFood =
    scene === "household"
      ? LIBRARY.banana
      : scene === "private"
        ? LIBRARY.oatcakes
        : scene === "note"
          ? LIBRARY.oatMilk
          : LIBRARY.oats;
  const state =
    scene === "loading"
      ? "loading"
      : scene === "error"
        ? "failed"
        : scene === "gone"
          ? "gone"
          : null;
  const offline = scene === "offline";
  return (
    <AppShell
      key={scene}
      place="foods"
      title={state ? t.item.back : food.food.name}
      back={BACK}
      me={{ name: me.member.displayName }}
      links={LINKS}
      offline={offline}
    >
      <FoodScreen
        food={state ?? food}
        unit={LOG_UNITS.energy}
        offline={offline}
        links={{
          edit: { to: "/mock/food-editor", search: { scene: "filled" } },
          copy: { to: "/mock/food-editor", search: { scene: "filled" } },
        }}
        onLog={() => go("log")}
        onStar={() => {}}
        onDelete={() => go("delete")}
        onRetry={() => go("own")}
        sheets={
          scene === "log" ? (
            <LogSheet
              choice={food}
              meals={MEAL_OPTIONS}
              target={LOG_TARGET}
              units={LOG_UNITS}
              status="ready"
              offline={false}
              onLog={() => go("own")}
              onSave={() => {}}
              onStar={() => {}}
              onClose={() => go("own")}
            />
          ) : scene === "delete" || scene === "deleting" ? (
            <DeleteSheet
              title={t.remove.foodTitle(food.food.name)}
              lines={[
                t.remove.keepsDiary,
                t.remove.leavesMeals(food.inMyMeals),
                t.remove.othersMeals,
              ]}
              busy={scene === "deleting"}
              onConfirm={() => go("deleting")}
              onClose={() => go("own")}
            />
          ) : null
        }
      />
      <MockControls screen="food" scene={scene} path="/mock/food" />
    </AppShell>
  );
}

/** The food editor, in each of its states (feature spec §8). */
export function MockFoodEditor() {
  const { scene, go } = useScene("foodEditor", "/mock/food-editor");
  const energy = LOG_UNITS.energy;
  const oats = draftOf(
    {
      ...LIBRARY.oats.food,
      portions: [
        { id: "oats-bowl", name: "bowl", plural: "bowls", size: 45 },
        { id: "oats-scoop", name: "scoop", plural: "scoops", size: 30 },
      ],
    },
    { barcode: LIBRARY.oats.barcode, note: "Rolled, not instant.", defaultPortion: "oats-bowl" },
    energy,
  );
  const initial =
    scene === "new" || scene === "problems"
      ? {
          ...draftOf(null, {}, energy),
          portions: scene === "problems" ? [{ id: "p1", name: "slice", plural: "", size: "" }] : [],
        }
      : scene === "count"
        ? draftOf(LIBRARY.oatcakes.food, { private: true, defaultPortion: null }, energy)
        : scene === "energy-check"
          ? { ...oats, nutrients: { ...oats.nutrients, energy: "200" } }
          : oats;
  const saved = scene !== "new" && scene !== "problems";
  return (
    <AppShell
      key={scene}
      place="foods"
      title={saved ? t.editor.editTitle : t.editor.newTitle}
      back={BACK}
      me={{ name: me.member.displayName }}
      links={LINKS}
      offline={scene === "offline"}
    >
      <FoodEditorScreen
        initial={initial}
        saved={saved}
        status={
          scene === "saving"
            ? "saving"
            : scene === "failed"
              ? "failed"
              : scene === "conflict"
                ? "conflict"
                : "ready"
        }
        showProblems={scene === "problems"}
        confirmDiscard={scene === "discard"}
        offline={scene === "offline"}
        energy={energy}
        nutrients={NUTRIENT_SETTINGS}
        shown={["fiber", "sugars", "sodium"]}
        onSave={() => go("saving")}
        onDelete={() => {}}
        onKeepEditing={() => go("filled")}
        onDiscard={() => go("filled")}
      />
      <MockControls screen="foodEditor" scene={scene} path="/mock/food-editor" />
    </AppShell>
  );
}

/** One meal, opened, and logging it (feature spec §9.1 and §9.3). */
export function MockMeal() {
  const { scene, go } = useScene("meal", "/mock/meal");
  const meal: Meal =
    scene === "nested" || scene === "log-nested"
      ? SUNDAY_BRUNCH
      : scene === "unavailable"
        ? LUNCHBOX
        : scene === "household"
          ? OVERNIGHT_OATS
          : scene === "hidden"
            ? PICNIC_BOX
            : STIR_FRY;
  const state =
    scene === "loading"
      ? "loading"
      : scene === "error"
        ? "failed"
        : scene === "gone"
          ? "gone"
          : null;
  const logging = scene.startsWith("log") || scene === "logging";
  return (
    <AppShell
      key={scene}
      place="foods"
      title={state ? t.item.back : meal.name}
      back={BACK}
      me={{ name: me.member.displayName }}
      links={LINKS}
    >
      <MealScreen
        meal={state ?? meal}
        unit={LOG_UNITS.energy}
        offline={false}
        links={{
          edit: { to: "/mock/meal-editor" },
          copy: { to: "/mock/meal-editor", search: { scene: "new" } },
        }}
        onLog={() => go("log-one")}
        onStar={() => {}}
        onDelete={() => go("delete")}
        onRetry={() => go("foods")}
        sheets={
          logging ? (
            <MealLogSheet
              meal={meal}
              meals={MEAL_OPTIONS}
              target={LOG_TARGET}
              units={LOG_UNITS}
              servings={scene === "log-half" ? 0.5 : 1}
              status={scene === "logging" ? "logging" : scene === "log-failed" ? "failed" : "ready"}
              offline={scene === "log-offline"}
              onLog={() => go("logging")}
              onClose={() => go("foods")}
            />
          ) : scene === "delete" ? (
            <DeleteSheet
              title={t.remove.mealTitle(meal.name)}
              lines={[t.remove.keepsDiary]}
              busy={false}
              onConfirm={() => go("foods")}
              onClose={() => go("foods")}
            />
          ) : null
        }
      />
      <MockControls screen="meal" scene={scene} path="/mock/meal" />
    </AppShell>
  );
}

/** The meal editor, in each of its states (feature spec §9.2). */
export function MockMealEditor() {
  const { scene, go } = useScene("mealEditor", "/mock/meal-editor");
  const meal =
    scene === "add-meal" || scene === "private-food"
      ? SNACK_PLATE
      : scene === "itself"
        ? SUNDAY_BRUNCH
        : scene === "unavailable"
          ? LUNCHBOX
          : STIR_FRY;
  const isNew = scene === "new" || scene === "problems";
  const [picker, setPicker] = useState<"food" | "meal" | null>(
    scene === "add-food" ? "food" : scene === "add-meal" || scene === "itself" ? "meal" : null,
  );
  return (
    <AppShell
      key={scene}
      place="foods"
      title={isNew ? t.mealEditor.newTitle : t.mealEditor.editTitle}
      back={BACK}
      me={{ name: me.member.displayName }}
      links={LINKS}
      offline={scene === "offline"}
    >
      <MealEditorScreen
        id={isNew ? "new-meal" : meal.id}
        initial={
          isNew
            ? { name: "", note: "", private: false, items: [] }
            : {
                name: meal.name,
                note: meal.note ?? "",
                private: meal.mark === "private",
                items: meal.items,
              }
        }
        saved={!isNew}
        foods={LIBRARY_FOODS}
        meals={MEALS}
        unit={LOG_UNITS.energy}
        status={scene === "saving" ? "saving" : "ready"}
        picker={picker}
        privateWarning={scene === "private-food"}
        confirmDiscard={scene === "discard"}
        showProblems={scene === "problems"}
        offline={scene === "offline"}
        isPrivateFood={isPrivateFood}
        onPicker={setPicker}
        onSave={() => go("saving")}
        onDelete={() => {}}
        onKeepEditing={() => go("edit")}
        onDiscard={() => go("edit")}
      />
      <MockControls screen="mealEditor" scene={scene} path="/mock/meal-editor" />
    </AppShell>
  );
}
