import {
  DEFAULT_SETTINGS,
  type Food,
  type MeResponse,
  type NutrientKey,
  newId,
} from "@fitnessflare/schema";
import { Navigate, useNavigate } from "@tanstack/react-router";
import { useMemo, useRef, useState } from "react";
import {
  conflictOf,
  createFood,
  deleteFood,
  updateFood,
  useCustomNutrients,
  useFood,
} from "../../api/foods";
import { useOnline } from "../../api/useOnline";
import { SignedInFrame } from "../../shell/SignedInFrame";
import { strings } from "../../strings";
import { nutrientSettings } from "../today/fromDay";
import type { EnergyUnit, NutrientSetting } from "../today/types";
import { draftOf, type EditorStatus, FoodEditorScreen } from "./FoodEditorScreen";
import { DeleteSheet, ItemState } from "./FoodScreen";
import { conflictFood, foodDraftOf, foodFields, idMaker } from "./fromServer";
import { foodsLinks, useRefresh, useUnits } from "./shared";
import type { FoodDraft } from "./types";
import { useLeaveGuard } from "./useLeaveGuard";

const t = strings.foods;

/** Which food the editor is for: a new one (perhaps named or scanned already), the member's own, or a copy of one. */
export type FoodEditorMode =
  | { mode: "new"; name?: string; barcode?: string }
  | { mode: "edit"; id: string }
  | { mode: "copy"; id: string };

type FormProps = {
  profileId: string;
  mode: FoodEditorMode;
  /** The food as saved, for editing or copying. */
  food: Food | null;
  inMyMeals: number;
  energy: EnergyUnit;
  nutrients: NutrientSetting[];
  shown: NutrientSetting["key"][];
};

/**
 * The editor once everything it starts from has arrived: what saving sends,
 * a conflict shown with the food as it now stands, and the question before
 * leaving with changes.
 */
function FoodEditorForm({
  profileId,
  mode,
  food: first,
  inMyMeals,
  energy,
  nutrients,
  shown,
}: FormProps) {
  const online = useOnline();
  const navigate = useNavigate();
  const refresh = useRefresh(profileId);
  /** The food as last read from the server: a conflict replaces it. */
  const [food, setFood] = useState(first);
  const copy = mode.mode === "copy";
  const named = mode.mode === "new" ? (mode.name ?? "") : "";
  const scanned = mode.mode === "new" ? (mode.barcode ?? null) : null;
  const start = useMemo(() => {
    if (food) return foodDraftOf(food, energy, copy);
    // A new food may begin with the name searched for, or the barcode scanned.
    return { ...draftOf(null, { barcode: scanned }, energy), name: named };
  }, [food, energy, copy, named, scanned]);
  const guard = useLeaveGuard<FoodDraft>(start);
  const [status, setStatus] = useState<EditorStatus>("ready");
  const [removing, setRemoving] = useState<"asking" | "busy" | "failed" | null>(null);
  // Made once, so saving again after a dropped answer makes one food, with the same portions.
  const newFoodId = useRef(newId());
  const idFor = useRef(idMaker());

  const done = (id: string) => {
    guard.allow();
    void refresh();
    void navigate({ to: foodsLinks.food(id).to, replace: true } as never);
  };

  const save = (draft: FoodDraft) => {
    setStatus("saving");
    const fields = foodFields(draft, energy, idFor.current);
    const request =
      mode.mode === "edit" && food
        ? updateFood(profileId, food.id, { version: food.version, ...fields })
        : createFood(profileId, {
            id: newFoodId.current,
            ...fields,
            // A copy is the member's own food: it never claims the provider's product.
            source: "custom",
            sourceId: null,
          });
    request
      .then(({ food: saved }) => done(saved.id))
      .catch((error: unknown) => {
        const now = conflictOf(error, conflictFood);
        if (now) {
          // Changed elsewhere: show it as it now stands, and overwrite nothing.
          guard.restart(foodDraftOf(now, energy));
          setFood(now);
          setStatus("conflict");
          return;
        }
        setStatus("failed");
      });
  };

  const remove = () => {
    if (!food) return;
    setRemoving("busy");
    deleteFood(profileId, food.id)
      .then(() => {
        guard.allow();
        void refresh();
        void navigate({ to: "/foods", replace: true });
      })
      .catch(() => setRemoving("failed"));
  };

  return (
    <>
      <FoodEditorScreen
        // A conflict starts the editor again from the food as it now stands.
        key={food ? `${food.id}:${food.version}` : "new"}
        initial={start}
        saved={mode.mode === "edit"}
        status={status}
        confirmDiscard={guard.confirmDiscard}
        offline={!online}
        energy={energy}
        nutrients={nutrients}
        shown={shown}
        onChange={guard.onChange}
        onSave={save}
        onDelete={() => setRemoving("asking")}
        onKeepEditing={guard.onKeepEditing}
        onDiscard={guard.onDiscard}
      />
      {removing && food ? (
        <DeleteSheet
          title={t.remove.foodTitle(food.name)}
          lines={[
            ...(removing === "failed" ? [t.remove.failed] : []),
            t.remove.keepsDiary,
            t.remove.leavesMeals(inMyMeals),
            t.remove.othersMeals,
          ]}
          busy={removing === "busy"}
          onConfirm={remove}
          onClose={() => setRemoving(null)}
        />
      ) : null}
    </>
  );
}

function FoodEditorContent({ me, mode }: { me: MeResponse; mode: FoodEditorMode }) {
  const profileId = me.member.id;
  const { settings, units } = useUnits(profileId);
  const custom = useCustomNutrients(profileId);
  const id = mode.mode === "new" ? "" : mode.id;
  const answer = useFood(profileId, id, id !== "");

  // The energy unit decides how energy is typed, so the editor waits for the settings.
  const waiting =
    (settings.data === undefined && !settings.isError) ||
    (custom.data === undefined && !custom.isError) ||
    (id !== "" && answer.data === undefined);
  if (id !== "" && answer.isError && answer.data === undefined) {
    return <ItemState state="failed" onRetry={() => void answer.refetch()} />;
  }
  if (waiting) return <ItemState state="loading" onRetry={() => {}} />;
  if (id !== "" && answer.data === null) return <ItemState state="gone" onRetry={() => {}} />;
  const food = answer.data?.food ?? null;
  // Only its maker changes a food; anyone else makes their own copy.
  if (mode.mode === "edit" && food && !food.mine) {
    return <Navigate to={foodsLinks.copyFood(food.id).to as "/"} replace />;
  }
  const s = settings.data?.settings ?? DEFAULT_SETTINGS;
  return (
    <FoodEditorForm
      profileId={profileId}
      mode={mode}
      food={food}
      inMyMeals={answer.data?.inMyMeals ?? 0}
      energy={units.energy}
      nutrients={nutrientSettings(s, custom.data?.nutrients ?? [])}
      shown={s.shown as NutrientKey[]}
    />
  );
}

/** The food editor (feature spec §8), for the signed-in member's own food or a new one. */
export function FoodEditorPage(mode: FoodEditorMode) {
  const title =
    mode.mode === "new"
      ? t.editor.newTitle
      : mode.mode === "copy"
        ? t.editor.copyTitle
        : t.editor.editTitle;
  return (
    <SignedInFrame
      place="foods"
      title={title}
      back={{ label: t.item.back, target: foodsLinks.library() }}
    >
      {(me) => <FoodEditorContent key={me.member.id} me={me} mode={mode} />}
    </SignedInFrame>
  );
}
