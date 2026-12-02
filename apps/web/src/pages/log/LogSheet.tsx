import { type BuiltInNutrientKey, type LocalDate, NUTRIENTS } from "@fitnessflare/schema";
import { ChevronDown, Star } from "lucide-react";
import { type FormEvent, useState } from "react";
import { strings } from "../../strings";
import { Button } from "../../ui/Button";
import { FIELD, FieldProblem } from "../../ui/Field";
import { Notice } from "../../ui/Notice";
import { Select } from "../../ui/Select";
import { Sheet } from "../../ui/Sheet";
import { energyAmount, measureName, nutrientAmount } from "../today/format";
import { amountsOf, measureFromKey, measureKey, measuresFor } from "../today/reading";
import { MACROS, type TodayUnits } from "../today/types";
import { markName } from "./ChoiceRow";
import { firstAmount } from "./logging";
import type { FoodChoice, LogRequest, LogTarget, MealOption } from "./types";

const t = strings.log.sheet;

/** The largest amount an entry takes, in the food's basis (feature spec §1.6). */
const MOST = 100_000;

export type LogSheetStatus = "ready" | "logging" | "failed" | "saving";

const isProvider = (choice: FoodChoice) =>
  choice.mark === "openFoodFacts" || choice.mark === "usda";

/**
 * One sheet for every food, wherever it was found (feature spec §5), built
 * to be finished with one thumb: the food and its mark, the amount and its
 * unit, what it comes to, the meal and the day, a note, and Log. A
 * provider's food is saved by the one press that logs it.
 */
export function LogSheet({
  choice,
  meals,
  target,
  units,
  status,
  offline,
  onLog,
  onSave,
  onStar,
  onOtherSources,
  onClose,
}: {
  choice: FoodChoice;
  meals: MealOption[];
  target: LogTarget;
  units: TodayUnits;
  status: LogSheetStatus;
  offline: boolean;
  onLog: (request: LogRequest) => void;
  /** Saves a provider's food to the library without logging it. */
  onSave: () => void;
  onStar: () => void;
  /** After a scan: compare what every source says about the barcode. */
  onOtherSources?: () => void;
  onClose: () => void;
}) {
  const food = choice.food;
  const first = firstAmount(choice);
  const [quantity, setQuantity] = useState(String(first.quantity));
  const [measure, setMeasure] = useState(measureKey(first.measure));
  const [meal, setMeal] = useState(target.mealId);
  const [date, setDate] = useState<LocalDate>(target.date);
  const [note, setNote] = useState("");
  const [tried, setTried] = useState(false);

  const number = Number(quantity.replace(",", "."));
  const problem =
    quantity.trim() === "" || !(number > 0) ? t.tooSmall : number > MOST ? t.tooLarge : null;
  const shownProblem = tried || quantity !== String(first.quantity) ? problem : null;
  const chosen = measureFromKey(measure, food);
  const amounts = problem ? {} : amountsOf(food, number, chosen);
  const provider = isProvider(choice);
  const busy = status === "logging" || status === "saving";
  const stated = NUTRIENTS.filter((n) => n.key !== "energy" && amounts[n.key] !== undefined);
  const missing = provider && NUTRIENTS.some((n) => food.nutrients[n.key] === undefined);
  const unknown = (
    <>
      <span aria-hidden="true">{strings.today.unknown}</span>
      <span className="sr-only">{strings.today.unknownLabel}</span>
    </>
  );

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setTried(true);
    if (problem) return;
    onLog({ quantity: number, measure: chosen, mealId: meal, date, note: note.trim() || null });
  };

  return (
    <Sheet open onClose={onClose} title={food.name}>
      <form onSubmit={submit} noValidate className="flex flex-col gap-4 px-4">
        <div className="-mt-2 flex items-center gap-3">
          <p className="min-w-0 flex-1 text-subhead text-ink-secondary">
            {food.brand
              ? strings.log.rows.withBrand(food.brand, markName(choice.mark))
              : markName(choice.mark)}
          </p>
          <button
            type="button"
            onClick={onStar}
            disabled={offline || busy}
            aria-pressed={choice.favourite}
            aria-label={choice.favourite ? t.unstar(food.name) : t.star(food.name)}
            className="transition-ff grid min-h-touch min-w-touch flex-none place-items-center rounded-sm text-accent hover:bg-surface-sunk disabled:opacity-40"
          >
            <Star aria-hidden="true" size={24} className={choice.favourite ? "fill-accent" : ""} />
          </button>
        </div>

        {status === "failed" ? <Notice problem>{t.failed}</Notice> : null}

        <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-3">
          <div>
            <label htmlFor="log-amount" className="mb-1 block text-subhead font-semibold">
              {t.amount}
            </label>
            <input
              id="log-amount"
              inputMode="decimal"
              value={quantity}
              onChange={(event) => setQuantity(event.target.value)}
              aria-invalid={shownProblem ? true : undefined}
              aria-describedby={shownProblem ? "log-amount-problem" : undefined}
              className={FIELD}
            />
          </div>
          <Select
            label={t.unit}
            value={measure}
            onChange={setMeasure}
            options={measuresFor(food).map((m) => ({
              value: measureKey(m),
              label: measureName(food, m),
            }))}
          />
        </div>
        {shownProblem ? (
          <div className="-mt-2">
            <FieldProblem id="log-amount-problem">{shownProblem}</FieldProblem>
          </div>
        ) : null}

        <section aria-labelledby="log-comes-to">
          <h3 id="log-comes-to" className="text-subhead font-semibold">
            {t.comesTo}
          </h3>
          <dl
            className="mt-2 grid grid-cols-4 gap-2 rounded-md bg-surface-sunk p-3"
            aria-live="polite"
          >
            <div>
              <dt className="text-footnote text-ink-secondary">{strings.nutrients.energy}</dt>
              <dd className="text-subhead font-semibold">
                {amounts.energy === undefined
                  ? unknown
                  : energyAmount(amounts.energy, units.energy)}
              </dd>
            </div>
            {MACROS.map((key) => {
              const value = amounts[key];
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
          {missing ? (
            <p className="mt-2 text-footnote text-ink-secondary">{t.unknownNutrients}</p>
          ) : null}
          <details className="group mt-1">
            <summary className="transition-ff flex min-h-touch cursor-pointer list-none items-center gap-2 font-semibold text-accent [&::-webkit-details-marker]:hidden">
              {t.allNutrients}
              <ChevronDown
                aria-hidden="true"
                size={18}
                className="transition-ff group-open:rotate-180"
              />
            </summary>
            <ul className="rounded-md bg-surface-sunk [&>li+li]:border-t [&>li+li]:border-rule">
              {stated.map((n) => (
                <li key={n.key} className="flex justify-between gap-3 px-3 py-2 text-subhead">
                  <span>{strings.nutrients[n.key as BuiltInNutrientKey]}</span>
                  <span className="text-ink-secondary">
                    {nutrientAmount(amounts[n.key] ?? 0, n.unit, units.energy)}
                  </span>
                </li>
              ))}
            </ul>
          </details>
          {onOtherSources ? (
            <button
              type="button"
              onClick={onOtherSources}
              className="transition-ff inline-flex min-h-touch items-center font-semibold text-accent"
            >
              {t.otherSources}
            </button>
          ) : null}
        </section>

        <div className="grid grid-cols-2 gap-3">
          <Select
            label={t.meal}
            value={meal}
            onChange={setMeal}
            options={meals.map((m) => ({ value: m.id, label: m.name }))}
          />
          <div>
            <label htmlFor="log-day" className="mb-1 block text-subhead font-semibold">
              {t.day}
            </label>
            <input
              id="log-day"
              type="date"
              value={date}
              onChange={(event) => {
                if (event.target.value) setDate(event.target.value);
              }}
              className={FIELD}
            />
          </div>
        </div>

        {choice.note ? (
          <section aria-labelledby="log-food-note">
            <h3 id="log-food-note" className="text-subhead font-semibold">
              {t.foodNote}
            </h3>
            <p className="mt-1 rounded-sm border border-rule px-3 py-2 text-subhead whitespace-pre-line">
              {choice.note}
            </p>
          </section>
        ) : null}

        <div>
          <label htmlFor="log-note" className="mb-1 block text-subhead font-semibold">
            {t.note}
          </label>
          <textarea
            id="log-note"
            value={note}
            onChange={(event) => setNote(event.target.value)}
            rows={2}
            aria-describedby="log-note-hint"
            className={`${FIELD} py-2`}
          />
          <p id="log-note-hint" className="mt-1 text-footnote text-ink-secondary">
            {t.noteHint}
          </p>
        </div>

        {offline ? <p className="text-footnote text-ink-secondary">{t.needsConnection}</p> : null}
        <div className="flex flex-col gap-2">
          <Button
            type="submit"
            full
            busy={status === "logging" ? t.logging : false}
            disabled={offline || status === "saving"}
          >
            {t.log}
          </Button>
          {provider ? (
            <>
              <Button
                variant="secondary"
                full
                busy={status === "saving" ? t.saving : false}
                disabled={offline || status === "logging"}
                onClick={onSave}
              >
                {t.save}
              </Button>
              <p className="text-center text-footnote text-ink-secondary">{t.savedHint}</p>
            </>
          ) : null}
        </div>
      </form>
    </Sheet>
  );
}
