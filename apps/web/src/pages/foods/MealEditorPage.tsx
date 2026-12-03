import { type MeResponse, newId, type Meal as ServerMeal } from "@fitnessflare/schema";
import { Navigate, useNavigate } from "@tanstack/react-router";
import { useMemo, useRef, useState } from "react";
import {
  conflictOf,
  createMeal,
  deleteMeal,
  updateMeal,
  useLibraryFoods,
  useMeal,
} from "../../api/foods";
import { useMeals } from "../../api/log";
import { useOnline } from "../../api/useOnline";
import { SignedInFrame } from "../../shell/SignedInFrame";
import { strings } from "../../strings";
import type { EditorStatus } from "./FoodEditorScreen";
import { DeleteSheet, ItemState } from "./FoodScreen";
import {
  conflictMeal,
  idMaker,
  libraryFood,
  libraryMeal,
  mealDraftOf,
  mealFields,
} from "./fromServer";
import { type MealDraft, MealEditorScreen } from "./MealEditorScreen";
import { foodsLinks, useRefresh, useUnits } from "./shared";
import type { LibraryFood, Meal, MealItem } from "./types";
import { useLeaveGuard } from "./useLeaveGuard";

const t = strings.foods;

/** Which meal the editor is for: a new one, the member's own, or a copy of one. */
export type MealEditorMode =
  | { mode: "new" }
  | { mode: "edit"; id: string }
  | { mode: "copy"; id: string };

const EMPTY: MealDraft = { name: "", note: "", private: false, items: [] };

function MealEditorForm({
  profileId,
  mode,
  meal: first,
  foods,
  meals,
}: {
  profileId: string;
  mode: MealEditorMode;
  meal: ServerMeal | null;
  foods: LibraryFood[];
  meals: Meal[];
}) {
  const online = useOnline();
  const navigate = useNavigate();
  const refresh = useRefresh(profileId);
  const { units } = useUnits(profileId);
  const [meal, setMeal] = useState(first);
  const copy = mode.mode === "copy";
  const start = useMemo(() => (meal ? mealDraftOf(libraryMeal(meal), copy) : EMPTY), [meal, copy]);
  const guard = useLeaveGuard<MealDraft>(start);
  const [status, setStatus] = useState<EditorStatus>("ready");
  const [picker, setPicker] = useState<"food" | "meal" | null>(null);
  const [privateWarning, setPrivateWarning] = useState(false);
  const [removing, setRemoving] = useState<"asking" | "busy" | "failed" | null>(null);
  const newMealId = useRef(newId());
  const idFor = useRef(idMaker());
  const id = mode.mode === "edit" && meal ? meal.id : newMealId.current;

  /** A food of the member's own that they marked private: the household would see it in a shared meal. */
  const isPrivateFood = (item: MealItem) =>
    item.kind === "food" && foods.some((f) => f.id === item.foodId && f.mark === "private");

  const save = (draft: MealDraft, answer?: "private" | "share") => {
    // A household meal holding a private food asks first (feature spec §9.2).
    if (answer === undefined && !draft.private && draft.items.some(isPrivateFood)) {
      setPrivateWarning(true);
      return;
    }
    setPrivateWarning(false);
    setStatus("saving");
    const fields = mealFields(draft, idFor.current);
    const request =
      mode.mode === "edit" && meal
        ? updateMeal(profileId, meal.id, { version: meal.version, ...fields })
        : createMeal(profileId, { id: newMealId.current, ...fields });
    request
      .then(({ meal: saved }) => {
        guard.allow();
        void refresh();
        void navigate({ to: foodsLinks.meal(saved.id).to, replace: true } as never);
      })
      .catch((error: unknown) => {
        const now = conflictOf(error, conflictMeal);
        if (now) {
          guard.restart(mealDraftOf(libraryMeal(now)));
          setMeal(now);
          setStatus("conflict");
          return;
        }
        setStatus("failed");
      });
  };

  const remove = () => {
    if (!meal) return;
    setRemoving("busy");
    deleteMeal(profileId, meal.id)
      .then(() => {
        guard.allow();
        void refresh();
        void navigate({ ...foodsLinks.library("meals"), replace: true } as never);
      })
      .catch(() => setRemoving("failed"));
  };

  return (
    <>
      <MealEditorScreen
        key={meal ? `${meal.id}:${meal.version}` : "new"}
        id={id}
        initial={start}
        saved={mode.mode === "edit"}
        foods={foods}
        meals={meals}
        unit={units.energy}
        status={status}
        picker={picker}
        privateWarning={privateWarning}
        confirmDiscard={guard.confirmDiscard}
        offline={!online}
        isPrivateFood={isPrivateFood}
        onPicker={setPicker}
        onChange={guard.onChange}
        onSave={save}
        onDelete={() => setRemoving("asking")}
        onKeepEditing={() => {
          setPrivateWarning(false);
          guard.onKeepEditing();
        }}
        onDiscard={guard.onDiscard}
      />
      {removing && meal ? (
        <DeleteSheet
          title={t.remove.mealTitle(meal.name)}
          lines={[...(removing === "failed" ? [t.remove.failed] : []), t.remove.keepsDiary]}
          busy={removing === "busy"}
          onConfirm={remove}
          onClose={() => setRemoving(null)}
        />
      ) : null}
    </>
  );
}

function MealEditorContent({ me, mode }: { me: MeResponse; mode: MealEditorMode }) {
  const profileId = me.member.id;
  const id = mode.mode === "new" ? "" : mode.id;
  const answer = useMeal(profileId, id, id !== "");
  const foods = useLibraryFoods(profileId);
  const meals = useMeals(profileId, "all");
  const parts = [foods, meals, ...(id !== "" ? [answer] : [])];
  if (parts.some((part) => part.isError && part.data === undefined)) {
    return (
      <ItemState
        state="failed"
        onRetry={() => {
          for (const part of parts) if (part.isError) void part.refetch();
        }}
      />
    );
  }
  if (parts.some((part) => part.data === undefined)) {
    return <ItemState state="loading" onRetry={() => {}} />;
  }
  if (id !== "" && answer.data === null) return <ItemState state="gone" onRetry={() => {}} />;
  const meal = answer.data?.meal ?? null;
  if (mode.mode === "edit" && meal && !meal.mine) {
    return <Navigate to={foodsLinks.copyMeal(meal.id).to as "/"} replace />;
  }
  return (
    <MealEditorForm
      profileId={profileId}
      mode={mode}
      meal={meal}
      foods={(foods.data?.foods ?? []).map((food) => libraryFood(food))}
      meals={(meals.data?.meals ?? []).map(libraryMeal)}
    />
  );
}

/** The meal editor (feature spec §9.2), for the signed-in member's own meal or a new one. */
export function MealEditorPage(mode: MealEditorMode) {
  const title =
    mode.mode === "new"
      ? t.mealEditor.newTitle
      : mode.mode === "copy"
        ? t.editor.copyTitle
        : t.mealEditor.editTitle;
  return (
    <SignedInFrame
      place="foods"
      title={title}
      back={{ label: t.item.back, target: foodsLinks.library("meals") }}
    >
      {(me) => <MealEditorContent key={me.member.id} me={me} mode={mode} />}
    </SignedInFrame>
  );
}
