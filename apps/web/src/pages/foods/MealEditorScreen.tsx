import { ArrowDown, ArrowUp, BookOpen, Plus, Trash2 } from "lucide-react";
import { type FormEvent, useEffect, useState } from "react";
import { strings } from "../../strings";
import { BUTTON_BASE, Button } from "../../ui/Button";
import { Card } from "../../ui/Card";
import { FIELD, TextField } from "../../ui/Field";
import { Notice } from "../../ui/Notice";
import { Select } from "../../ui/Select";
import { Sheet } from "../../ui/Sheet";
import { Switch } from "../../ui/Switch";
import { basisLabel } from "../log/ChoiceRow";
import { firstAmount } from "../log/logging";
import { energyAmount, measureName } from "../today/format";
import { measureFromKey, measureKey, measuresFor } from "../today/reading";
import type { EnergyUnit } from "../today/types";
import { DiscardSheet, type EditorStatus } from "./FoodEditorScreen";
import { ItemRow, itemName } from "./MealScreen";
import { cannotAdd, isUnavailable, mealTotals } from "./meals";
import type { LibraryFood, Meal, MealItem } from "./types";

const t = strings.foods.mealEditor;

/** What the meal editor saves. */
export type MealDraft = { name: string; note: string; private: boolean; items: MealItem[] };

/** "Add food": the library's foods, searched by name. An item is always a food in the library. */
function FoodPicker({
  foods,
  unit,
  onPick,
  onClose,
}: {
  foods: LibraryFood[];
  unit: EnergyUnit;
  onPick: (food: LibraryFood) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  const words = query.trim().toLowerCase();
  const shown = foods.filter((f) => f.food.name.toLowerCase().includes(words));
  return (
    <Sheet open onClose={onClose} title={t.pickFood.title}>
      <div className="flex flex-col gap-3 px-4">
        <TextField
          label={t.pickFood.search}
          hint={t.pickFood.hint}
          type="search"
          value={query}
          onChange={setQuery}
        />
        {shown.length === 0 ? (
          <p className="text-subhead text-ink-secondary">{t.pickFood.none(query.trim())}</p>
        ) : (
          <ul className="rounded-md bg-surface-sunk [&>li+li]:border-t [&>li+li]:border-rule">
            {shown.map((food) => {
              const energy = food.food.nutrients.energy;
              return (
                <li key={food.id}>
                  <button
                    type="button"
                    onClick={() => onPick(food)}
                    className="transition-ff flex min-h-touch w-full items-center gap-3 px-3 py-2 text-left"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block text-body">{food.food.name}</span>
                      <span className="block text-footnote text-ink-secondary">
                        {strings.log.rows.perBasis(
                          energy === undefined ? strings.today.unknown : energyAmount(energy, unit),
                          basisLabel(food.food),
                        )}
                      </span>
                    </span>
                    <span className="flex-none text-footnote text-ink-secondary">
                      {strings.log.marks[food.mark]}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </Sheet>
  );
}

/** "Add meal": every meal the member can see; one that would break the rules is listed and not offered. */
function MealPicker({
  host,
  meals,
  unit,
  onPick,
  onClose,
}: {
  host: Meal;
  meals: Meal[];
  unit: EnergyUnit;
  onPick: (meal: Meal) => void;
  onClose: () => void;
}) {
  const others = meals.filter((m) => m.id !== host.id);
  return (
    <Sheet open onClose={onClose} title={t.pickMeal.title}>
      <div className="flex flex-col gap-3 px-4">
        <p className="text-subhead text-ink-secondary">{t.pickMeal.hint}</p>
        {others.length === 0 ? (
          <p className="text-subhead text-ink-secondary">{t.pickMeal.none}</p>
        ) : (
          <ul className="rounded-md bg-surface-sunk [&>li+li]:border-t [&>li+li]:border-rule">
            {others.map((meal) => {
              const why = cannotAdd(host, meal);
              return (
                <li key={meal.id}>
                  <button
                    type="button"
                    disabled={why !== null}
                    aria-describedby={why ? `why-${meal.id}` : undefined}
                    onClick={() => onPick(meal)}
                    className="transition-ff flex min-h-touch w-full items-center gap-3 px-3 py-2 text-left disabled:cursor-not-allowed"
                  >
                    <span className="min-w-0 flex-1">
                      <span className={`block text-body ${why ? "text-ink-secondary" : ""}`}>
                        {meal.name}
                      </span>
                      <span
                        id={why ? `why-${meal.id}` : undefined}
                        className={`block text-footnote ${why ? "font-semibold text-warn" : "text-ink-secondary"}`}
                      >
                        {why
                          ? t.pickMeal[why]
                          : strings.log.rows.mealItems(
                              meal.items.length,
                              energyAmount(mealTotals(meal).energy ?? 0, unit),
                            )}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </Sheet>
  );
}

/** One item in the editor: its amount and unit, or how many of a meal; moved up or down, or removed. */
function ItemEditor({
  item,
  index,
  count,
  unit,
  onChange,
  onMove,
  onRemove,
}: {
  item: MealItem;
  index: number;
  count: number;
  unit: EnergyUnit;
  onChange: (item: MealItem) => void;
  onMove: (by: -1 | 1) => void;
  onRemove: () => void;
}) {
  const [quantity, setQuantity] = useState(String(item.quantity));
  if (isUnavailable(item)) {
    return (
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1">
          <ItemRow item={item} unit={unit} />
        </div>
        <button
          type="button"
          onClick={onRemove}
          className={`${BUTTON_BASE} bg-transparent text-danger hover:bg-surface-sunk`}
        >
          {t.removeUnavailable}
        </button>
      </div>
    );
  }
  const setNumber = (text: string) => {
    setQuantity(text);
    const value = Number(text.replace(",", "."));
    if (value > 0) onChange({ ...item, quantity: value });
  };
  const iconButton =
    "transition-ff grid min-h-touch min-w-touch place-items-center rounded-sm text-ink-secondary hover:bg-surface-sunk disabled:opacity-30";
  return (
    <div className="py-3">
      <div className="flex items-start gap-1">
        <div className="min-w-0 flex-1">
          <ItemRow item={item} unit={unit} />
        </div>
        <button
          type="button"
          disabled={index === 0}
          onClick={() => onMove(-1)}
          aria-label={t.moveUp(itemName(item))}
          className={iconButton}
        >
          <ArrowUp aria-hidden="true" size={20} />
        </button>
        <button
          type="button"
          disabled={index === count - 1}
          onClick={() => onMove(1)}
          aria-label={t.moveDown(itemName(item))}
          className={iconButton}
        >
          <ArrowDown aria-hidden="true" size={20} />
        </button>
        <button
          type="button"
          onClick={onRemove}
          aria-label={t.remove(itemName(item))}
          className={`${iconButton} text-danger`}
        >
          <Trash2 aria-hidden="true" size={20} />
        </button>
      </div>
      <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-3">
        <div>
          <label htmlFor={`item-${item.id}`} className="mb-1 block text-footnote font-semibold">
            {item.kind === "food" ? t.amount : t.servings}
          </label>
          <input
            id={`item-${item.id}`}
            inputMode="decimal"
            value={quantity}
            onChange={(event) => setNumber(event.target.value)}
            className={FIELD}
          />
        </div>
        {item.kind === "food" && item.food ? (
          <Select
            label={t.unit}
            value={measureKey(item.measure)}
            onChange={(key) =>
              item.food && onChange({ ...item, measure: measureFromKey(key, item.food) })
            }
            options={measuresFor(item.food).map((m) => ({
              value: measureKey(m),
              label: item.food ? measureName(item.food, m) : "",
            }))}
          />
        ) : null}
      </div>
    </div>
  );
}

/**
 * The meal editor (feature spec §9.2): name, note, private, and the items,
 * each a food from the library or another meal, set as on the log sheet,
 * reordered and removed. A meal that would hold itself or go more than three
 * deep is not offered. Saving a household meal that holds a private food asks
 * first.
 */
export function MealEditorScreen({
  id,
  initial,
  saved,
  foods,
  meals,
  unit,
  status,
  picker,
  privateWarning = false,
  confirmDiscard = false,
  showProblems = false,
  offline,
  isPrivateFood,
  onPicker,
  onChange,
  onSave,
  onDelete,
  onKeepEditing,
  onDiscard,
}: {
  /** The meal's ID, so it is never offered inside itself. */
  id: string;
  initial: MealDraft;
  saved: boolean;
  /** The library's foods "Add food" offers. */
  foods: LibraryFood[];
  /** The meals the member can see, for "Add meal". */
  meals: Meal[];
  unit: EnergyUnit;
  status: EditorStatus;
  picker: "food" | "meal" | null;
  /** Saving found a private food in a household meal: ask first. */
  privateWarning?: boolean;
  confirmDiscard?: boolean;
  showProblems?: boolean;
  offline: boolean;
  /** Whether an item is a food the member marked private. */
  isPrivateFood: (item: MealItem) => boolean;
  onPicker: (picker: "food" | "meal" | null) => void;
  /** Every change to the draft, so the page knows whether leaving would lose something. */
  onChange?: (draft: MealDraft) => void;
  /** `share` is the member's answer to the private food question, when it was asked. */
  onSave: (draft: MealDraft, answer?: "private" | "share") => void;
  onDelete: () => void;
  onKeepEditing: () => void;
  onDiscard: () => void;
}) {
  const [draft, setDraft] = useState(initial);
  const [tried, setTried] = useState(showProblems);
  useEffect(() => onChange?.(draft), [draft, onChange]);
  const nameProblem = tried && draft.name.trim() === "" ? t.nameRequired : undefined;
  const host: Meal = {
    id,
    name: draft.name,
    note: draft.note,
    mark: draft.private ? "private" : "yours",
    favourite: false,
    version: 0,
    items: draft.items,
  };
  const setItems = (items: MealItem[]) => setDraft((d) => ({ ...d, items }));
  const submit = (event: FormEvent) => {
    event.preventDefault();
    setTried(true);
    if (draft.name.trim() === "") return;
    onSave(draft);
  };
  const addFood = (food: LibraryFood) => {
    const first = firstAmount(food);
    setItems([
      ...draft.items,
      {
        kind: "food",
        id: `item-${food.id}-${draft.items.length}`,
        foodId: food.id,
        name: food.food.name,
        food: food.food,
        ...first,
      },
    ]);
    onPicker(null);
  };
  const addMeal = (meal: Meal) => {
    setItems([
      ...draft.items,
      {
        kind: "meal",
        id: `item-${meal.id}-${draft.items.length}`,
        mealId: meal.id,
        name: meal.name,
        meal,
        quantity: 1,
      },
    ]);
    onPicker(null);
  };
  const holdsPrivate = draft.items.some(isPrivateFood);

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-3">
      {status === "failed" ? <Notice problem>{t.failed}</Notice> : null}
      {status === "conflict" ? <Notice problem>{strings.foods.editor.conflict}</Notice> : null}
      <Card>
        <div className="flex flex-col gap-4">
          <TextField
            label={t.name}
            value={draft.name}
            onChange={(name) => setDraft((d) => ({ ...d, name }))}
            problem={nameProblem}
          />
          <div>
            <label htmlFor="meal-note" className="mb-1 block text-subhead font-semibold">
              {t.note}
            </label>
            <textarea
              id="meal-note"
              rows={2}
              value={draft.note}
              onChange={(event) => setDraft((d) => ({ ...d, note: event.target.value }))}
              className={`${FIELD} py-2`}
            />
          </div>
        </div>
      </Card>

      <Card flush>
        <h2 className="px-4 pt-4 text-body font-bold">{t.items}</h2>
        {draft.items.length === 0 ? (
          <p className="px-4 pt-1 text-subhead text-ink-secondary">{t.noItems}</p>
        ) : (
          <ul className="[&>li+li]:border-t [&>li+li]:border-rule [&>li]:mx-4">
            {draft.items.map((item, index) => (
              <li key={item.id}>
                <ItemEditor
                  item={item}
                  index={index}
                  count={draft.items.length}
                  unit={unit}
                  onChange={(next) =>
                    setItems(draft.items.map((i) => (i.id === item.id ? next : i)))
                  }
                  onMove={(by) => {
                    const items = [...draft.items];
                    const [moved] = items.splice(index, 1);
                    if (moved) items.splice(index + by, 0, moved);
                    setItems(items);
                  }}
                  onRemove={() => setItems(draft.items.filter((i) => i.id !== item.id))}
                />
              </li>
            ))}
          </ul>
        )}
        <div className="grid grid-cols-2 gap-2 p-4">
          <Button
            variant="secondary"
            icon={<Plus aria-hidden="true" size={20} />}
            onClick={() => onPicker("food")}
          >
            {t.addFood}
          </Button>
          <Button
            variant="secondary"
            icon={<BookOpen aria-hidden="true" size={20} />}
            onClick={() => onPicker("meal")}
          >
            {t.addMeal}
          </Button>
        </div>
      </Card>

      <Card>
        <Switch
          label={t.private}
          checked={draft.private}
          onChange={(value) => setDraft((d) => ({ ...d, private: value }))}
          hint={draft.private ? t.privateOn : t.privateOff}
        />
      </Card>

      {offline ? (
        <p className="px-1 text-footnote text-ink-secondary">{t.needsConnection}</p>
      ) : null}
      <Button type="submit" full busy={status === "saving" ? t.saving : false} disabled={offline}>
        {t.save}
      </Button>
      {saved ? (
        <button
          type="button"
          disabled={offline}
          onClick={onDelete}
          className={`${BUTTON_BASE} w-full bg-transparent text-danger hover:bg-surface-sunk`}
        >
          {t.delete}
        </button>
      ) : null}

      {picker === "food" ? (
        <FoodPicker foods={foods} unit={unit} onPick={addFood} onClose={() => onPicker(null)} />
      ) : null}
      {picker === "meal" ? (
        <MealPicker
          host={host}
          meals={meals}
          unit={unit}
          onPick={addMeal}
          onClose={() => onPicker(null)}
        />
      ) : null}
      {privateWarning && holdsPrivate && !draft.private ? (
        <Sheet open onClose={onKeepEditing} title={t.privateFood.title}>
          <div className="flex flex-col gap-3 px-4">
            <p className="text-subhead">{t.privateFood.body}</p>
            <Button
              full
              onClick={() => {
                const next = { ...draft, private: true };
                setDraft(next);
                onSave(next, "private");
              }}
            >
              {t.privateFood.makePrivate}
            </Button>
            <Button variant="secondary" full onClick={() => onSave(draft, "share")}>
              {t.privateFood.share}
            </Button>
          </div>
        </Sheet>
      ) : null}
      {confirmDiscard ? <DiscardSheet onKeep={onKeepEditing} onDiscard={onDiscard} /> : null}
    </form>
  );
}
