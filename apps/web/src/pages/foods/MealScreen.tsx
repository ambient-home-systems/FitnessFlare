import type { LocalDate } from "@fitnessflare/schema";
import { CircleSlash } from "lucide-react";
import { type FormEvent, type ReactNode, useState } from "react";
import { strings } from "../../strings";
import type { Target } from "../../ui/AppLink";
import { Button } from "../../ui/Button";
import { Card, Rows } from "../../ui/Card";
import { FIELD, FieldProblem } from "../../ui/Field";
import { Notice } from "../../ui/Notice";
import { Select } from "../../ui/Select";
import { Sheet } from "../../ui/Sheet";
import type { LogTarget, MealOption } from "../log/types";
import { amountLabel, energyAmount, nutrientAmount } from "../today/format";
import { type EnergyUnit, MACROS, type TodayUnits } from "../today/types";
import { ItemActions, ItemState, markHint, NutrientList } from "./FoodScreen";
import { isUnavailable, itemTotals, mealLeaves, mealTotals } from "./meals";
import type { Meal, MealItem, MealLogRequest } from "./types";

const t = strings.foods;

const QUANTITY = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });

/** What an item is, under its name: its amount, or how many of a meal. */
export function itemLine(item: MealItem): string {
  if (isUnavailable(item)) return t.meal.unavailable;
  if (item.kind === "food" && item.food) return amountLabel(item.food, item.quantity, item.measure);
  if (item.kind === "meal" && item.meal) {
    return t.meal.innerMeal(item.meal.items.length, QUANTITY.format(item.quantity));
  }
  return "";
}

/** An item's name; one in another member's meal that the member cannot open has none (T1.23). */
export function itemName(item: MealItem): string {
  return item.name ?? t.meal.unavailable;
}

/** One item row: its name, its amount, its energy; an item no longer available says so. */
export function ItemRow({ item, unit }: { item: MealItem; unit: EnergyUnit }) {
  const gone = isUnavailable(item);
  const energy = itemTotals(item).energy;
  return (
    <div className="flex min-h-touch items-center gap-3 py-3">
      {gone ? <CircleSlash aria-hidden="true" size={20} className="flex-none text-warn" /> : null}
      <span className="min-w-0 flex-1">
        {item.name === null ? (
          <span className="block text-body font-semibold text-warn">{t.meal.unavailable}</span>
        ) : (
          <>
            <span className={`block text-body ${gone ? "text-ink-secondary line-through" : ""}`}>
              {item.name}
            </span>
            <span
              className={`block text-footnote ${gone ? "font-semibold text-warn" : "text-ink-secondary"}`}
            >
              {itemLine(item)}
            </span>
          </>
        )}
      </span>
      {gone ? null : (
        <span className="flex-none text-body text-ink-secondary">
          {energy === undefined ? strings.today.unknown : energyAmount(energy, unit)}
        </span>
      )}
    </div>
  );
}

/**
 * A meal, opened from the library (feature spec §9.1): its items with their
 * amounts, its totals worked out from them as they are now, and its note.
 */
export function MealScreen({
  meal,
  unit,
  offline,
  links,
  sheets,
  onLog,
  onStar,
  onDelete,
  onRetry,
}: {
  meal: Meal | "loading" | "failed" | "gone";
  unit: EnergyUnit;
  offline: boolean;
  links: { edit: Target; copy: Target };
  sheets?: ReactNode;
  onLog: () => void;
  onStar: () => void;
  onDelete: () => void;
  onRetry: () => void;
}) {
  if (typeof meal === "string") {
    return <ItemState state={meal} onRetry={onRetry} />;
  }
  const gone = meal.items.some(isUnavailable);
  return (
    <>
      <div className="px-1">
        <p className="text-subhead font-semibold">{strings.log.marks[meal.mark]}</p>
        <p className="text-footnote text-ink-secondary">{markHint(meal.mark)}</p>
      </div>
      <ItemActions
        name={meal.name}
        mark={meal.mark}
        favourite={meal.favourite}
        offline={offline}
        links={links}
        onLog={onLog}
        onStar={onStar}
        onDelete={onDelete}
      />
      <Card flush>
        <h2 className="px-4 pt-4 text-body font-bold">{t.meal.items}</h2>
        <Rows>
          {meal.items.map((item) => (
            <li key={item.id}>
              <ItemRow item={item} unit={unit} />
            </li>
          ))}
        </Rows>
        {gone ? (
          <p className="px-4 pb-4 text-footnote text-ink-secondary">{t.meal.unavailableHint}</p>
        ) : null}
      </Card>
      <Card>
        <h2 className="text-body font-bold">{t.meal.totals}</h2>
        <p className="text-footnote text-ink-secondary">{t.meal.totalsHint}</p>
        <div className="mt-2">
          <NutrientList amounts={mealTotals(meal)} unit={unit} />
        </div>
      </Card>
      {meal.note ? (
        <Card>
          <h2 className="text-body font-bold">{t.item.note}</h2>
          <p className="mt-1 text-subhead whitespace-pre-line">{meal.note}</p>
        </Card>
      ) : null}
      {sheets}
    </>
  );
}

/**
 * Logging a meal (feature spec §9.3): how much of it, 1 to begin with; the
 * meal type and the day; what it comes to. Log adds one entry per food,
 * inner meals' included, all together or not at all.
 */
export function MealLogSheet({
  meal,
  meals,
  target,
  units,
  servings: firstServings = 1,
  status,
  offline,
  onLog,
  onClose,
}: {
  meal: Meal;
  meals: MealOption[];
  target: LogTarget;
  units: TodayUnits;
  servings?: number;
  status: "ready" | "logging" | "failed";
  offline: boolean;
  onLog: (request: MealLogRequest & { mealTypeId: string }) => void;
  onClose: () => void;
}) {
  const [servings, setServings] = useState(String(firstServings));
  const [mealType, setMealType] = useState(target.mealId);
  const [date, setDate] = useState<LocalDate>(target.date);
  const number = Number(servings.replace(",", "."));
  const valid = number > 0 && number <= 100;
  const totals = valid ? mealTotals(meal, number) : {};
  const leaves = mealLeaves(meal);
  const skipped = meal.items.filter(isUnavailable).length;
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (valid) onLog({ mealId: meal.id, mealTypeId: mealType, date, servings: number });
  };
  const unknown = (
    <>
      <span aria-hidden="true">{strings.today.unknown}</span>
      <span className="sr-only">{strings.today.unknownLabel}</span>
    </>
  );
  return (
    <Sheet open onClose={onClose} title={meal.name}>
      <form onSubmit={submit} noValidate className="flex flex-col gap-4 px-4">
        {status === "failed" ? <Notice problem>{t.mealLog.failed}</Notice> : null}
        <fieldset>
          <legend className="mb-1 text-subhead font-semibold">{t.mealLog.howMuch}</legend>
          <div className="flex gap-2">
            <div className="w-28 flex-none">
              <input
                aria-label={t.mealLog.howMuch}
                inputMode="decimal"
                value={servings}
                onChange={(event) => setServings(event.target.value)}
                aria-invalid={valid ? undefined : true}
                aria-describedby="meal-servings-hint"
                className={FIELD}
              />
            </div>
            {[
              { value: "0.5", label: t.mealLog.half, name: t.mealLog.halfLabel },
              { value: "1", label: t.mealLog.one, name: t.mealLog.one },
            ].map((choice) => (
              <button
                key={choice.value}
                type="button"
                aria-label={choice.name}
                aria-pressed={servings === choice.value}
                onClick={() => setServings(choice.value)}
                className={`transition-ff grid min-h-touch min-w-touch place-items-center rounded-sm border font-semibold ${
                  servings === choice.value
                    ? "border-accent bg-accent text-on-accent"
                    : "border-rule-strong text-accent hover:bg-surface-sunk"
                }`}
              >
                <span aria-hidden="true">{choice.label}</span>
              </button>
            ))}
          </div>
          {valid ? (
            <p id="meal-servings-hint" className="mt-1 text-footnote text-ink-secondary">
              {t.mealLog.howMuchHint}
            </p>
          ) : (
            <FieldProblem id="meal-servings-hint">{t.mealLog.tooSmall}</FieldProblem>
          )}
        </fieldset>

        <section aria-labelledby="meal-comes-to">
          <h3 id="meal-comes-to" className="text-subhead font-semibold">
            {t.mealLog.comesTo}
          </h3>
          <dl
            className="mt-2 grid grid-cols-4 gap-2 rounded-md bg-surface-sunk p-3"
            aria-live="polite"
          >
            <div>
              <dt className="text-footnote text-ink-secondary">{strings.nutrients.energy}</dt>
              <dd className="text-subhead font-semibold">
                {totals.energy === undefined ? unknown : energyAmount(totals.energy, units.energy)}
              </dd>
            </div>
            {MACROS.map((key) => {
              const value = totals[key];
              return (
                <div key={key}>
                  <dt className="text-footnote text-ink-secondary">{strings.nutrients[key]}</dt>
                  <dd className="text-subhead font-semibold">
                    {value === undefined ? unknown : nutrientAmount(value, "g", units.energy)}
                  </dd>
                </div>
              );
            })}
          </dl>
          <p className="mt-2 text-footnote text-ink-secondary">
            {t.mealLog.entries(leaves.length)}
          </p>
          {skipped > 0 ? (
            <p className="mt-1 text-footnote font-semibold text-warn">
              {t.mealLog.skipped(skipped)}
            </p>
          ) : null}
        </section>

        <div className="grid grid-cols-2 gap-3">
          <Select
            label={t.mealLog.meal}
            value={mealType}
            onChange={setMealType}
            options={meals.map((m) => ({ value: m.id, label: m.name }))}
          />
          <div>
            <label htmlFor="meal-log-day" className="mb-1 block text-subhead font-semibold">
              {t.mealLog.day}
            </label>
            <input
              id="meal-log-day"
              type="date"
              value={date}
              onChange={(event) => {
                if (event.target.value) setDate(event.target.value);
              }}
              className={FIELD}
            />
          </div>
        </div>

        {offline ? (
          <p className="text-footnote text-ink-secondary">{t.mealLog.needsConnection}</p>
        ) : null}
        <Button
          type="submit"
          full
          busy={status === "logging" ? t.mealLog.logging : false}
          disabled={offline || !valid}
        >
          {t.mealLog.log}
        </Button>
      </form>
    </Sheet>
  );
}
